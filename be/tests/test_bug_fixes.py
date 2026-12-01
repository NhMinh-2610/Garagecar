"""Regression coverage for verified defects without changing business flows."""

import asyncio
import threading
from datetime import date

import bcrypt
import pytest
from pydantic import ValidationError
from test_workflow import api as api
from test_workflow import repair_body, vehicle

from config.settings import Settings
from core import security
from models import Inventory, User, VehicleCare
from routers import maintenance


def test_settings_reject_missing_empty_and_sample_secrets(monkeypatch):
    monkeypatch.delenv("JWT_SECRET", raising=False)
    with pytest.raises(ValidationError):
        Settings(_env_file=None)
    for value in (
        "",
        "   ",
        "change_this_in_production_garagecar_2026",
        "your_jwt_secret_here_change_in_production",
    ):
        with pytest.raises(ValidationError):
            Settings(_env_file=None, jwt_secret=value)
    assert (
        Settings(_env_file=None, jwt_secret="private-test-secret").jwt_secret
        == "private-test-secret"
    )


def test_legacy_bcrypt_passwords_remain_verifiable_and_upgradeable():
    value = "legacy-password"
    hashed = bcrypt.hashpw(value.encode(), bcrypt.gensalt(rounds=4)).decode()
    for prefix in ("$2b$", "$2y$", "$2a$"):
        legacy = prefix + hashed[4:]
        assert security.verify_password(value, legacy)
        assert not security.verify_password("wrong-password", legacy)
        assert security.needs_rehash(legacy)
    assert not security.verify_password(value, "$2b$invalid")


@pytest.mark.asyncio
async def test_password_hashing_does_not_block_the_event_loop(monkeypatch):
    entered, release = threading.Event(), threading.Event()
    worker_ids = []

    def slow_hash(value):
        worker_ids.append(threading.get_ident())
        entered.set()
        assert release.wait(3)
        return value

    monkeypatch.setattr(security, "hash_password", slow_hash)
    task = asyncio.create_task(security.hash_password_async("example"))
    try:
        assert await asyncio.to_thread(entered.wait, 2)
        await asyncio.sleep(0)
        assert not task.done()
        assert worker_ids[0] != threading.get_ident()
    finally:
        release.set()
    assert await task == "example"


@pytest.mark.asyncio
async def test_blocked_workshop_mechanic_cannot_receive_stock_reserving_job(api):
    client, auth, ids, factory, _ = api
    vid = await vehicle(client, auth, ids)
    async with factory() as db:
        worker = await db.get(User, ids["mechanic"])
        worker.disabledPermissions = ["workshop"]
        await db.commit()
    response = await client.post(
        "/api/repairs", headers=auth("admin"), json=repair_body(vid, ids)
    )
    assert response.status_code == 409
    async with factory() as db:
        assert (await db.get(Inventory, ids["inventory_id"])).quantity == 5
    eligible = await client.get(
        "/api/mechanics?eligible_only=true", headers=auth("admin")
    )
    profiles = await client.get("/api/mechanics", headers=auth("admin"))
    assert eligible.json()["data"] == []
    assert len(profiles.json()["data"]) == 1


@pytest.mark.asyncio
async def test_concurrent_maintenance_records_only_scan_their_own_vehicle(
    api, monkeypatch
):
    client, auth, ids, factory, _ = api
    vids = [
        await vehicle(client, auth, ids, plate) for plate in ("30A11111", "30A22222")
    ]
    async with factory() as db:
        for vid in vids:
            db.add(
                VehicleCare(
                    vehicleId=vid,
                    modelYear=2024,
                    engine="Test",
                    gearbox="Test",
                    firstUseDate=date(2024, 1, 1),
                    observedOn=date.today(),
                    odometer=1000,
                    updatedBy=ids["admin"],
                )
            )
        await db.commit()
    original = maintenance.scan_reminders
    scanned, ready = [], asyncio.Event()

    async def synchronize(db, vehicle_ids=None):
        scanned.append(vehicle_ids)
        if len(scanned) == 2:
            ready.set()
        await asyncio.wait_for(ready.wait(), 5)
        return await original(db, vehicle_ids)

    monkeypatch.setattr(maintenance, "scan_reminders", synchronize)
    responses = await asyncio.wait_for(
        asyncio.gather(
            *(
                client.post(
                    f"/api/maintenance/vehicles/{vid}/records",
                    headers=auth("admin"),
                    json={
                        "component": "engine_oil",
                        "action": "replace",
                        "performedOn": str(date.today()),
                        "odometer": 100,
                        "note": "Concurrent maintenance regression",
                    },
                )
                for vid in vids
            )
        ),
        12,
    )
    assert [r.status_code for r in responses] == [201, 201]
    assert sorted(scanned) == [[vid] for vid in sorted(vids)]
