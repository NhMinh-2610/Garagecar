"""Keep existing HS256 sessions valid while updating the JWT implementation."""

import base64
import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone

import pytest
from jwt import InvalidTokenError

from config.settings import settings
from core.security import create_access_token, decode_token


def legacy_token(payload, algorithm="HS256", secret=None):
    def encode(value):
        raw = json.dumps(value, separators=(",", ":")).encode()
        return base64.urlsafe_b64encode(raw).rstrip(b"=")

    message = encode({"alg": algorithm, "typ": "JWT"}) + b"." + encode(payload)
    signature = hmac.new(
        (secret or settings.jwt_secret).encode(), message, hashlib.sha256
    ).digest()
    return (message + b"." + base64.urlsafe_b64encode(signature).rstrip(b"=")).decode()


def test_existing_hs256_session_claims_remain_compatible():
    claims = {
        "id": 42,
        "version": 3,
        "exp": int((datetime.now(timezone.utc) + timedelta(hours=1)).timestamp()),
    }
    assert decode_token(legacy_token(claims)) == claims
    assert decode_token(create_access_token({"id": 42, "version": 3}))["version"] == 3


@pytest.mark.parametrize(
    "case", ["expired", "wrong-secret", "wrong-algorithm", "malformed"]
)
def test_invalid_sessions_are_rejected(case):
    claims = {
        "id": 42,
        "exp": int((datetime.now(timezone.utc) + timedelta(hours=1)).timestamp()),
    }
    if case == "expired":
        claims["exp"] = 1
    token = legacy_token(
        claims,
        algorithm="HS512" if case == "wrong-algorithm" else "HS256",
        secret="another-private-signing-secret" if case == "wrong-secret" else None,
    )
    if case == "malformed":
        token = "invalid.token"
    with pytest.raises(InvalidTokenError):
        decode_token(token)
