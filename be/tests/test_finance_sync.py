"""Accounting totals, workflow decisions and pagination use one source for both roles."""

from datetime import datetime

import pytest
from test_garage_care import staff_accounts
from test_workflow import api as api
from test_workflow import vehicle

from models import Expense, RepairTicket


@pytest.mark.asyncio
async def test_finance_overview_uses_vietnam_payment_month_and_shared_totals(
    api, monkeypatch
):
    client, auth, ids, factory, _ = api
    staff = await staff_accounts(client, auth)
    vid = await vehicle(client, auth, ids)
    monkeypatch.setattr(
        "services.finance_service.utcnow", lambda: datetime(2026, 11, 20)
    )
    async with factory() as db:
        db.add_all(
            [
                RepairTicket(
                    vehicleId=vid,
                    status="paid",
                    totalAmount=100,
                    paidAt=datetime(2026, 10, 31, 17),
                ),
                RepairTicket(
                    vehicleId=vid,
                    status="paid",
                    totalAmount=200,
                    paidAt=datetime(2026, 10, 31, 16, 59, 59),
                ),
                RepairTicket(
                    vehicleId=vid,
                    status="paid",
                    totalAmount=400,
                    paidAt=datetime(2026, 11, 30, 17),
                ),
                RepairTicket(vehicleId=vid, status="completed", totalAmount=250),
                Expense(
                    category="other",
                    payee="Supplier",
                    documentNumber="PAID-01",
                    amount=40,
                    note="Verified payment",
                    status="paid",
                    createdBy=ids["admin"],
                    approvedBy=ids["admin"],
                    paidBy=ids["admin"],
                    paidAt=datetime(2026, 11, 10),
                ),
                Expense(
                    category="other",
                    payee="Supplier",
                    documentNumber="APPROVED-01",
                    amount=999,
                    note="Not paid yet",
                    status="approved",
                    createdBy=ids["admin"],
                ),
            ]
        )
        await db.commit()
    admin = (await client.get("/api/finance/overview", headers=auth("admin"))).json()[
        "data"
    ]
    accountant = (
        await client.get("/api/finance/overview", headers=staff["accountant"])
    ).json()["data"]
    assert admin == accountant
    assert admin["receivedMonth"] == 100
    assert admin["spentMonth"] == 40
    assert admin["netMonth"] == 60
    assert admin["pendingCount"] == admin["readyCount"] == 1
    assert admin["outstanding"] == 250 and admin["paidCount"] == 3
    assert admin["approvedCount"] == 1 and admin["actionCount"] == 2
    for headers in [auth("customer"), auth("mechanic"), staff["advisor"]]:
        assert (
            await client.get("/api/finance/overview", headers=headers)
        ).status_code == 403
        assert (
            await client.get("/api/finance/ledger", headers=headers)
        ).status_code == 403


@pytest.mark.asyncio
async def test_expense_rejection_is_audited_and_cannot_be_paid_or_self_decided(api):
    client, auth, _, _, _ = api
    staff = await staff_accounts(client, auth)
    body = {
        "category": "parts",
        "payee": "Supplier",
        "documentNumber": "  inv-011  ",
        "amount": "1500.25",
        "note": "Invoice needs verification",
    }
    created = await client.post(
        "/api/finance/expenses", headers=staff["accountant"], json=body
    )
    assert created.status_code == 201, created.text
    data = created.json()["data"]
    eid = data["id"]
    assert data["documentNumber"] == "INV-011"
    assert (
        await client.post(
            "/api/finance/expenses",
            headers=staff["accountant"],
            json={**body, "documentNumber": "inv-011"},
        )
    ).status_code == 409
    assert (
        await client.post(
            "/api/finance/expenses",
            headers=staff["accountant"],
            json={**body, "documentNumber": "   "},
        )
    ).status_code == 422
    assert (
        await client.post(
            f"/api/finance/expenses/{eid}/reject",
            headers=staff["accountant"],
            json={"note": "Missing invoice"},
        )
    ).status_code == 403
    assert (
        await client.post(
            f"/api/finance/expenses/{eid}/reject",
            headers=auth("admin"),
            json={"note": "   "},
        )
    ).status_code == 422
    admin = (await client.get("/api/finance/overview", headers=auth("admin"))).json()[
        "data"
    ]
    accountant = (
        await client.get("/api/finance/overview", headers=staff["accountant"])
    ).json()["data"]
    assert admin["approvalCount"] == 1 and accountant["approvalCount"] == 0
    assert admin["submittedCount"] == accountant["submittedCount"] == 1
    rejection = await client.post(
        f"/api/finance/expenses/{eid}/reject",
        headers=auth("admin"),
        json={"note": "  Missing original invoice  "},
    )
    assert rejection.status_code == 200, rejection.text
    row = rejection.json()["data"]
    assert (
        row["status"] == "rejected"
        and row["decisionNote"] == "Missing original invoice"
    )
    assert row["decidedBy"] and row["decidedAt"] and not row["paidAt"]
    for action, payload in [
        ("pay", {"method": "cash"}),
        ("approve", {}),
        ("cancel", {}),
    ]:
        assert (
            await client.post(
                f"/api/finance/expenses/{eid}/{action}",
                headers=auth("admin"),
                json=payload,
            )
        ).status_code == 409
    result = await client.get(
        "/api/finance/ledger?kind=expenses&status=rejected&q=INV-011",
        headers=staff["accountant"],
    )
    ledger = result.json()["data"]
    assert ledger["total"] == 1 and len(ledger["items"]) == 1
    assert ledger["items"][0]["createdByName"] and ledger["items"][0]["decidedByName"]
    overview = (
        await client.get("/api/finance/overview", headers=auth("admin"))
    ).json()["data"]
    assert overview["submittedCount"] == 0 and overview["spentMonth"] == 0


@pytest.mark.asyncio
async def test_finance_ledger_paginates_filters_and_escapes_search_wildcards(api):
    client, auth, ids, factory, _ = api
    async with factory() as db:
        for i in range(12):
            db.add(
                Expense(
                    category="other",
                    payee="Supplier",
                    documentNumber=f"DOC-{i:03}",
                    amount=10,
                    note="Verified invoice",
                    status="submitted",
                    createdBy=ids["admin"],
                )
            )
        await db.commit()
    first = (
        await client.get(
            "/api/finance/ledger?page=1&pageSize=10", headers=auth("admin")
        )
    ).json()["data"]
    second = (
        await client.get(
            "/api/finance/ledger?page=2&pageSize=10", headers=auth("admin")
        )
    ).json()["data"]
    assert first["total"] == second["total"] == 12
    assert first["hasMore"] and not second["hasMore"]
    assert len(first["items"]) == 10 and len(second["items"]) == 2
    assert not {x["id"] for x in first["items"]} & {x["id"] for x in second["items"]}
    literal = (
        await client.get("/api/finance/ledger?q=%25", headers=auth("admin"))
    ).json()["data"]
    assert literal["total"] == 0
    assert (
        await client.get("/api/finance/ledger?pageSize=101", headers=auth("admin"))
    ).status_code == 422
    own = first["items"][0]
    assert (
        await client.post(
            f"/api/finance/expenses/{own['id']}/reject",
            headers=auth("admin"),
            json={"note": "Self rejection"},
        )
    ).status_code == 409
    cancel = await client.post(
        f"/api/finance/expenses/{own['id']}/cancel",
        headers=auth("admin"),
        json={"note": "Duplicate document"},
    )
    assert cancel.status_code == 200
    rows = (
        await client.get("/api/finance/ledger?status=cancelled", headers=auth("admin"))
    ).json()["data"]["items"]
    assert rows[0]["decisionNote"] == "Duplicate document" and rows[0]["decidedBy"]


@pytest.mark.asyncio
async def test_finance_migration_preserves_existing_documents(api):
    import importlib.util
    from pathlib import Path

    from alembic.migration import MigrationContext
    from alembic.operations import Operations
    from sqlalchemy import text

    client, auth, _, _, engine = api
    row = await client.post(
        "/api/finance/expenses",
        headers=auth("admin"),
        json={
            "category": "other",
            "payee": "Supplier",
            "documentNumber": "OLD-009",
            "amount": "100.25",
            "note": "Existing document",
        },
    )
    assert row.status_code == 201
    spec = importlib.util.spec_from_file_location(
        "finance_migration",
        Path(__file__).parents[1] / "migrations/versions/009_finance_decisions.py",
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    def upgrade_existing(connection):
        with Operations.context(MigrationContext.configure(connection)):
            module.downgrade()
            before = connection.execute(
                text('SELECT "documentNumber", amount, status FROM expenses')
            ).all()
            module.upgrade()
            after = connection.execute(
                text('SELECT "documentNumber", amount, status FROM expenses')
            ).all()
            assert before == after
            assert connection.scalar(text('SELECT "decidedBy" FROM expenses')) is None

    async with engine.begin() as connection:
        await connection.run_sync(upgrade_existing)
