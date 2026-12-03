import hashlib
import hmac
import time
from fastapi import Header, HTTPException, Request, status
from app.core.config import settings


def sign_internal_request(method: str, path: str) -> dict[str, str]:
    timestamp = str(int(time.time()))
    payload = f"{method.upper()}:{path}:{timestamp}".encode("utf-8")
    signature = hmac.new(
        settings.INTERNAL_SERVICE_SECRET.encode("utf-8"),
        payload,
        hashlib.sha256,
    ).hexdigest()
    return {
        "X-Service-Timestamp": timestamp,
        "X-Service-Signature": signature,
    }


async def verify_internal_signature(
    request: Request,
    x_service_timestamp: str | None = Header(default=None),
    x_service_signature: str | None = Header(default=None),
) -> None:
    if not x_service_timestamp or not x_service_signature:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing internal service authentication headers.",
        )

    try:
        ts = int(x_service_timestamp)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid service timestamp.",
        ) from exc

    if abs(int(time.time()) - ts) > 30:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Internal service timestamp expired.",
        )

    payload = f"{request.method.upper()}:{request.url.path}:{x_service_timestamp}".encode("utf-8")
    expected = hmac.new(
        settings.INTERNAL_SERVICE_SECRET.encode("utf-8"),
        payload,
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(x_service_signature, expected):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid internal service signature.",
        )
