"""Recorded receipts and controlled expenses, separate from workshop data."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from core.response import success_response
from core.serialization import serialize_columns
from core.time import utcnow
from database.session import get_db
from middleware.auth import require_permission
from models import Expense, PaymentReceipt
from schemas.professional import ExpenseDecisionInput, ExpenseInput, PaymentInput
from services.finance_service import ledger, overview

router = APIRouter(prefix="/api/finance", tags=["Accounting operations"])


@router.get("/overview")
async def finance_overview(
    db: AsyncSession = Depends(get_db), user=Depends(require_permission("finance"))
):
    return success_response(await overview(db, user))


@router.get("/ledger")
async def finance_ledger(
    kind: Literal["expenses", "receipts"] = "expenses",
    status: Literal[
        "all", "submitted", "approved", "paid", "rejected", "cancelled"
    ] = "all",
    q: str = Query(default="", max_length=200),
    page: int = Query(default=1, ge=1, le=1000000),
    pageSize: int = Query(default=10, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    user=Depends(require_permission("finance")),
):
    return success_response(await ledger(db, kind, status, q.strip(), page, pageSize))


async def _lock_expense(db, expense_id):
    expense = await db.scalar(
        select(Expense).where(Expense.id == expense_id).with_for_update()
    )
    if expense is None:
        raise HTTPException(404, "Không tìm thấy đề nghị")
    return expense


@router.get("/receipts")
async def receipts(
    db: AsyncSession = Depends(get_db), user=Depends(require_permission("finance"))
):
    rows = (
        await db.scalars(
            select(PaymentReceipt).order_by(PaymentReceipt.id.desc()).limit(1000)
        )
    ).all()
    return success_response([serialize_columns(r) for r in rows])


@router.get("/expenses")
async def expenses(
    db: AsyncSession = Depends(get_db), user=Depends(require_permission("finance"))
):
    return success_response(
        [
            serialize_columns(r)
            for r in (
                await db.scalars(
                    select(Expense).order_by(Expense.id.desc()).limit(1000)
                )
            ).all()
        ]
    )


@router.post("/expenses")
async def create_expense(
    body: ExpenseInput,
    db: AsyncSession = Depends(get_db),
    user=Depends(require_permission("finance")),
):
    if await db.scalar(
        select(Expense.id).where(
            func.upper(
                func.regexp_replace(func.trim(Expense.documentNumber), r"\s+", " ", "g")
            )
            == body.documentNumber
        )
    ):
        raise HTTPException(409, "Số chứng từ đã tồn tại")
    expense = Expense(**body.model_dump(), createdBy=user["id"])
    db.add(expense)
    await db.commit()
    await db.refresh(expense)
    return success_response(serialize_columns(expense), "Đã gửi đề nghị chi", 201)


@router.post("/expenses/{expense_id}/approve")
async def approve(
    expense_id: int,
    body: ExpenseDecisionInput | None = None,
    db: AsyncSession = Depends(get_db),
    user=Depends(require_permission("finance")),
):
    if user["role"] != "admin":
        raise HTTPException(403, "Đề nghị chi cần quản trị duyệt")
    expense = await _lock_expense(db, expense_id)
    if expense.createdBy == user["id"]:
        raise HTTPException(409, "Người lập không được tự duyệt đề nghị chi")
    if expense.status != "submitted":
        raise HTTPException(409, "Đề nghị không còn chờ duyệt")
    expense.status, expense.approvedBy, expense.approvedAt = (
        "approved",
        user["id"],
        utcnow(),
    )
    expense.decidedBy, expense.decidedAt = user["id"], expense.approvedAt
    expense.decisionNote = body.note if body else ""
    await db.commit()
    return success_response(serialize_columns(expense), "Đã duyệt chi")


@router.post("/expenses/{expense_id}/reject")
async def reject(
    expense_id: int,
    body: ExpenseDecisionInput,
    db: AsyncSession = Depends(get_db),
    user=Depends(require_permission("finance")),
):
    if user["role"] != "admin":
        raise HTTPException(403, "Chỉ quản trị được từ chối đề nghị chi")
    if len(body.note) < 3:
        raise HTTPException(422, "Cần ghi rõ lý do từ chối, ít nhất 3 ký tự")
    expense = await _lock_expense(db, expense_id)
    if expense.status != "submitted" or expense.createdBy == user["id"]:
        raise HTTPException(409, "Chỉ từ chối đề nghị đang chờ duyệt của người khác")
    expense.status = "rejected"
    expense.decidedBy, expense.decidedAt, expense.decisionNote = (
        user["id"],
        utcnow(),
        body.note,
    )
    await db.commit()
    return success_response(serialize_columns(expense), "Đã từ chối đề nghị chi")


@router.post("/expenses/{expense_id}/pay")
async def pay(
    expense_id: int,
    body: PaymentInput,
    db: AsyncSession = Depends(get_db),
    user=Depends(require_permission("finance")),
):
    expense = await _lock_expense(db, expense_id)
    if expense.status != "approved":
        raise HTTPException(
            409, "Chỉ chi tiền sau khi được duyệt; không được chi lần hai"
        )
    expense.status, expense.paidBy, expense.paidAt = "paid", user["id"], utcnow()
    expense.method, expense.reference = body.method, body.reference
    await db.commit()
    return success_response(serialize_columns(expense), "Đã ghi chi tiền")


@router.post("/expenses/{expense_id}/cancel")
async def cancel(
    expense_id: int,
    body: ExpenseDecisionInput | None = None,
    db: AsyncSession = Depends(get_db),
    user=Depends(require_permission("finance")),
):
    expense = await _lock_expense(db, expense_id)
    if expense.status != "submitted" or (
        expense.createdBy != user["id"] and user["role"] != "admin"
    ):
        raise HTTPException(
            409, "Chỉ hủy đề nghị chưa duyệt của mình hoặc bởi quản trị"
        )
    expense.status = "cancelled"
    expense.decidedBy, expense.decidedAt = user["id"], utcnow()
    expense.decisionNote = body.note if body else ""
    await db.commit()
    return success_response(None, "Đã hủy đề nghị")
