"""Shared accounting totals and paginated ledgers for both finance roles."""

from datetime import datetime, timedelta

from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.orm import aliased

from core.serialization import serialize_columns
from core.time import utcnow
from models import Expense, PaymentReceipt, RepairTicket, ServiceVisit, User, Vehicle


async def overview(db, user):
    local = utcnow() + timedelta(hours=7)
    start = datetime(local.year, local.month, 1) - timedelta(hours=7)
    end = datetime(
        local.year + (local.month == 12), 1 if local.month == 12 else local.month + 1, 1
    ) - timedelta(hours=7)
    completed = RepairTicket.status == "completed"
    paid = RepairTicket.status == "paid"
    ready = and_(
        completed,
        or_(RepairTicket.serviceVisitId.is_(None), ServiceVisit.qcAt.is_not(None)),
    )
    row = (
        await db.execute(
            select(
                func.count().filter(completed),
                func.coalesce(
                    func.sum(case((completed, RepairTicket.totalAmount), else_=0)), 0
                ),
                func.count().filter(ready),
                func.count().filter(paid),
                func.coalesce(
                    func.sum(
                        case(
                            (
                                and_(
                                    paid,
                                    RepairTicket.paidAt >= start,
                                    RepairTicket.paidAt < end,
                                ),
                                RepairTicket.totalAmount,
                            ),
                            else_=0,
                        )
                    ),
                    0,
                ),
            )
            .select_from(RepairTicket)
            .outerjoin(ServiceVisit, RepairTicket.serviceVisitId == ServiceVisit.id)
        )
    ).one()
    totals = dict(
        zip(
            ["pendingCount", "outstanding", "readyCount", "paidCount", "receivedMonth"],
            row,
        )
    )
    costs = (
        await db.execute(
            select(
                func.count().filter(Expense.status == "submitted"),
                func.count().filter(Expense.status == "approved"),
                func.count().filter(
                    and_(Expense.status == "submitted", Expense.createdBy != user["id"])
                ),
                func.coalesce(
                    func.sum(
                        case(
                            (
                                and_(
                                    Expense.status == "paid",
                                    Expense.paidAt >= start,
                                    Expense.paidAt < end,
                                ),
                                Expense.amount,
                            ),
                            else_=0,
                        )
                    ),
                    0,
                ),
            )
        )
    ).one()
    totals.update(
        zip(["submittedCount", "approvedCount", "approvalCount", "spentMonth"], costs)
    )
    if user["role"] != "admin":
        totals["approvalCount"] = 0
    totals.update(
        month=f"{local.year:04}-{local.month:02}",
        awaitingQc=totals["pendingCount"] - totals["readyCount"],
        netMonth=totals["receivedMonth"] - totals["spentMonth"],
    )
    totals["actionCount"] = (
        totals["readyCount"] + totals["approvalCount"] + totals["approvedCount"]
    )
    return totals


async def ledger(db, kind, status, query, page, page_size):
    if kind == "expenses":
        creator, approver, payer, decider = [aliased(User) for _ in range(4)]
        base = (
            select(
                Expense,
                creator.fullName,
                approver.fullName,
                payer.fullName,
                decider.fullName,
            )
            .select_from(Expense)
            .outerjoin(creator, Expense.createdBy == creator.id)
            .outerjoin(approver, Expense.approvedBy == approver.id)
            .outerjoin(payer, Expense.paidBy == payer.id)
            .outerjoin(decider, Expense.decidedBy == decider.id)
        )
        if status != "all":
            base = base.where(Expense.status == status)
        if query:
            base = base.where(
                or_(
                    *(
                        column.icontains(query, autoescape=True)
                        for column in [
                            Expense.documentNumber,
                            Expense.payee,
                            Expense.note,
                            creator.fullName,
                        ]
                    )
                )
            )
        order = [Expense.createdAt.desc(), Expense.id.desc()]
    else:
        base = (
            select(
                PaymentReceipt,
                User.fullName,
                Vehicle.licensePlate,
                Vehicle.customerName,
            )
            .select_from(PaymentReceipt)
            .join(User, PaymentReceipt.receivedBy == User.id)
            .join(RepairTicket, PaymentReceipt.ticketId == RepairTicket.id)
            .join(Vehicle, RepairTicket.vehicleId == Vehicle.id)
        )
        if query:
            base = base.where(
                or_(
                    *(
                        column.icontains(query, autoescape=True)
                        for column in [
                            PaymentReceipt.reference,
                            Vehicle.licensePlate,
                            Vehicle.customerName,
                            User.fullName,
                        ]
                    )
                )
            )
        order = [PaymentReceipt.createdAt.desc(), PaymentReceipt.id.desc()]
    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    rows = (
        await db.execute(
            base.order_by(*order).offset((page - 1) * page_size).limit(page_size)
        )
    ).all()
    keys = (
        ["createdByName", "approvedByName", "paidByName", "decidedByName"]
        if kind == "expenses"
        else ["receivedByName", "licensePlate", "customerName"]
    )
    items = [{**serialize_columns(row[0]), **dict(zip(keys, row[1:]))} for row in rows]
    return {
        "items": items,
        "total": total,
        "page": page,
        "pageSize": page_size,
        "hasMore": page * page_size < total,
    }
