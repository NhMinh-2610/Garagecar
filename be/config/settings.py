from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        hide_input_in_errors=True,
    )

    port: int = 8000
    jwt_secret: str
    jwt_expire_hours: int = 24

    @field_validator("jwt_secret")
    @classmethod
    def reject_sample_secret(cls, value):
        if not value.strip() or value.strip() in {
            "change_this_in_production_garagecar_2026",
            "your_jwt_secret_here_change_in_production",
            "replace-with-a-long-random-secret",
        }:
            raise ValueError("JWT_SECRET must be a private secret, not a sample value")
        return value

    # PostgreSQL connection URL (primary)
    # Format: postgresql+asyncpg://user:password@host:port/dbname
    database_url: str = (
        "postgresql+asyncpg://garagecar:garagecar@localhost:5432/garagecar"
    )

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_postgres_url(cls, value):
        url = make_url(value)
        if url.drivername not in {"postgres", "postgresql", "postgresql+asyncpg"}:
            raise ValueError("DATABASE_URL must use PostgreSQL")
        url = url.set(drivername="postgresql+asyncpg")
        if "sslmode" in url.query:
            query = dict(url.query)
            query["ssl"] = query.pop("sslmode")
            url = url.set(query=query)
        return url.render_as_string(hide_password=False)

    cors_origin: str = "*"
    log_level: str = "INFO"


settings = Settings()
