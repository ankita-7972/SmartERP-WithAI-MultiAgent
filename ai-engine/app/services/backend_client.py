import httpx
from app.core.config import settings
from app.core.security import sign_internal_request


async def verify_core_backend_connection(trace_id: str | None = None) -> dict:
    path = "/api/v1/system/internal-echo"
    headers = sign_internal_request("GET", path)
    if trace_id:
        headers["X-Trace-Id"] = trace_id

    async with httpx.AsyncClient(timeout=3.0) as client:
        response = await client.get(f"{settings.CORE_API_URL}{path}", headers=headers)
        response.raise_for_status()
        return response.json()
