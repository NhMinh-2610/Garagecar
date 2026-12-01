"""
core/security.py — Password hashing + JWT helpers
--------------------------------------------------
Password hashing:  Argon2id via argon2-cffi  (memory-hard, GPU-resistant)
JWT signing:       HS256 via python-jose

Backward-compat migration:
  Existing bcrypt hashes are verified with bcrypt and auto-upgraded to
  Argon2id on the next successful login.
"""

from __future__ import annotations

import asyncio
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from bcrypt import checkpw
from jose import jwt

from config.settings import settings

# Tham số Argon2id hiện dùng; thay đổi sẽ được needs_rehash phát hiện khi đăng nhập.
_ph = PasswordHasher(
    time_cost=3,  # iterations
    memory_cost=65536,  # 64 MB — makes GPU/ASIC brute-force very expensive
    parallelism=4,
    hash_len=32,
    salt_len=16,
)

_BCRYPT_PREFIX = re.compile(r"^\$2[aby]\$")  # detect legacy bcrypt hashes
_password_workers = ThreadPoolExecutor(max_workers=2, thread_name_prefix="password")


def hash_password(plain: str) -> str:
    """Hash a plain-text password with Argon2id."""
    return _ph.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    """
    Verify password against stored hash.
    Supports both Argon2id (new) and bcrypt (legacy) hashes transparently.
    Sai mật khẩu hoặc hash không hợp lệ trả False; lỗi hạ tầng khác không bị che.
    """
    if _BCRYPT_PREFIX.match(hashed):
        # Legacy bcrypt path — kept for backward compatibility
        try:
            # Legacy bcrypt truncated passwords to 72 bytes before hashing.
            return checkpw(plain.encode("utf-8")[:72], hashed.encode("ascii"))
        except (ValueError, UnicodeError):
            return False

    try:
        return _ph.verify(hashed, plain)
    except (VerifyMismatchError, InvalidHashError):
        return False


async def hash_password_async(plain: str) -> str:
    return await asyncio.get_running_loop().run_in_executor(
        _password_workers, hash_password, plain
    )


async def verify_password_async(plain: str, hashed: str) -> bool:
    return await asyncio.get_running_loop().run_in_executor(
        _password_workers, verify_password, plain, hashed
    )


def needs_rehash(hashed: str) -> bool:
    """
    Returns True if the stored hash should be upgraded (bcrypt → Argon2id,
    or Argon2id params changed). Call this after a successful verify_password
    and re-hash + save if True.
    """
    if _BCRYPT_PREFIX.match(hashed):
        return True  # always upgrade bcrypt to Argon2id
    try:
        return _ph.check_needs_rehash(hashed)
    except Exception:
        return False


# JWT helpers
def create_access_token(
    data: dict[str, Any], expires_delta: Optional[timedelta] = None
) -> str:
    """
    Create a signed JWT access token.
    Default expiry: JWT_EXPIRE_HOURS from settings (typically 24h).
    """
    payload = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(hours=settings.jwt_expire_hours)
    )
    payload["exp"] = expire
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def decode_token(token: str) -> dict[str, Any]:
    """
    Decode and validate a JWT token.
    Raises jose.JWTError if token is invalid or expired.
    """
    return jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
