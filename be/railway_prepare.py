"""Railway pre-deploy: migrate, then optionally create the demo dataset once."""

import asyncio
import os
import subprocess
import sys
from pathlib import Path


def seed_password(environment):
    enabled = environment.get("SEED_DEMO", "false").lower()
    if enabled not in {"true", "false", "1", "0"}:
        raise ValueError("SEED_DEMO must be true or false")
    if enabled in {"false", "0"}:
        return None
    password = environment.get("DEMO_PASSWORD", "")
    if len(password) < 12 or len(password.encode("utf-8")) > 72 or not password.strip():
        raise ValueError(
            "DEMO_PASSWORD needs at least 12 characters and at most 72 UTF-8 bytes"
        )
    if password == "Demo123456!":
        raise ValueError(
            "Use a private DEMO_PASSWORD on Railway, not the public local password"
        )
    return password


async def initialize_demo(password):
    from database.engine import engine
    from database.session import AsyncSessionLocal
    from services.demo_seed import seed_demo

    try:
        async with AsyncSessionLocal() as db:
            manifest = await seed_demo(db, password=password)
            await db.commit()
        print(
            "Railway demo: created five roles."
            if manifest["created"]
            else "Railway demo already exists; accounts and records kept unchanged."
        )
    finally:
        await engine.dispose()


def main():
    if not os.environ.get("DATABASE_URL", "").strip():
        raise ValueError(
            "Set DATABASE_URL to the Railway PostgreSQL reference variable"
        )
    password = seed_password(os.environ)
    root = Path(__file__).resolve().parent
    subprocess.run(
        [
            sys.executable,
            "-m",
            "alembic",
            "-c",
            str(root / "alembic.ini"),
            "upgrade",
            "head",
        ],
        cwd=root,
        check=True,
    )
    if password is not None:
        asyncio.run(initialize_demo(password))


if __name__ == "__main__":
    main()
