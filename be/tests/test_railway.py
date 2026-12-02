"""Deployment inputs remain compatible with Railway and the local Docker stack."""

import importlib.util
from pathlib import Path

import pytest
from pydantic import ValidationError
from railway_prepare import seed_password
from sqlalchemy.engine import make_url
from test_workflow import api as api

from config.settings import Settings


@pytest.mark.parametrize("scheme", ["postgres", "postgresql", "postgresql+asyncpg"])
def test_railway_database_url_uses_async_driver_without_losing_credentials(scheme):
    value = f"{scheme}://user:p%40ss%2Fword@postgres.railway.internal:5432/railway?application_name=garagecar"
    settings = Settings(
        _env_file=None, jwt_secret="private-test-secret", database_url=value
    )
    normalized = make_url(settings.database_url)
    assert normalized.drivername == "postgresql+asyncpg"
    assert normalized.password == "p@ss/word"
    assert normalized.host == "postgres.railway.internal"
    assert normalized.query["application_name"] == "garagecar"


def test_railway_ssl_query_and_invalid_driver():
    settings = Settings(
        _env_file=None,
        jwt_secret="private-test-secret",
        database_url="postgresql://user:private@host/db?sslmode=require",
    )
    assert make_url(settings.database_url).query == {"ssl": "require"}
    with pytest.raises(ValidationError) as error:
        Settings(
            _env_file=None,
            jwt_secret="private-test-secret",
            database_url="sqlite:///private-database",
        )
    assert "private-database" not in str(error.value)


def test_railway_demo_requires_an_explicit_private_password():
    assert seed_password({}) is None
    for value in ["", "short", " " * 12, "ệ" * 25]:
        with pytest.raises(ValueError):
            seed_password({"SEED_DEMO": "true", "DEMO_PASSWORD": value})
    assert (
        seed_password(
            {"SEED_DEMO": "true", "DEMO_PASSWORD": "Private-demo-password-123"}
        )
        == "Private-demo-password-123"
    )
    with pytest.raises(ValueError):
        seed_password({"SEED_DEMO": "perhaps"})


def test_nginx_deployment_is_dynamic_and_trusts_only_loopback_for_api():
    path = Path(__file__).parents[2] / "deploy/railway/start.py"
    spec = importlib.util.spec_from_file_location("railway_start", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    local = module.nginx_config(9100, 8000, "/tmp/garage-test", False)
    railway = module.nginx_config(9100, 8000, "/tmp/garage-test", True)
    assert "listen 9100;" in local and "listen [::]:9100;" in local
    assert "http://127.0.0.1:8000/api/" in local
    assert "map $remote_addr $garage_client_ip" in local
    assert "map $http_x_real_ip $garage_client_ip" in railway
    assert "$http_x_forwarded_for" not in railway.lower()
    assert "proxy_set_header X-Forwarded-For $garage_client_ip;" in railway


@pytest.mark.asyncio
async def test_private_demo_password_applies_to_all_roles_and_is_not_reset(api):
    from sqlalchemy import select

    from core.security import verify_password
    from models import User
    from services.demo_seed import DEMO_PASSWORD, seed_demo

    _, _, _, factory, _ = api
    password = "PrivateRailwayDemo2026!"
    async with factory() as db:
        manifest = await seed_demo(db, password=password)
        await db.commit()
    async with factory() as db:
        repeated = await seed_demo(db, password="AnotherPrivatePassword2026!")
        await db.commit()
        assert not repeated["created"]
        for account in manifest["accounts"]:
            user = await db.scalar(select(User).where(User.id == account["id"]))
            assert verify_password(password, user.password)
            assert not verify_password(DEMO_PASSWORD, user.password)
