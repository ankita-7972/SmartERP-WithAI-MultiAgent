import importlib.util
from fastapi import APIRouter, Depends, Header, HTTPException
from redis.asyncio import Redis
from app.agents.registry import SPECIALIZED_AGENTS
from app.core.config import settings
from app.core.security import verify_internal_signature
from app.schemas.health import PingResponse
from app.services.backend_client import verify_core_backend_connection

router = APIRouter()


def _is_langgraph_installed() -> bool:
    return importlib.util.find_spec("langgraph") is not None


async def _check_redis() -> dict:
    client = Redis(
        host=settings.REDIS_HOST,
        port=settings.REDIS_PORT,
        password=settings.REDIS_PASSWORD or None,
        socket_connect_timeout=2,
    )
    try:
        pong = await client.ping()
        return {"status": "UP" if pong else "DEGRADED"}
    except Exception as exc:
        return {"status": "DOWN", "error": str(exc)}
    finally:
        await client.aclose()


@router.get("/health")
async def public_health():
    redis_status = await _check_redis()
    return {
        "service": "smarterp-ai-engine",
        "status": "HEALTHY" if redis_status["status"] == "UP" else "DEGRADED",
        "environment": settings.ENVIRONMENT,
        "geminiConfigured": bool(settings.GEMINI_API_KEY.strip()),
        "langgraphReady": _is_langgraph_installed(),
        "registeredAgents": len(SPECIALIZED_AGENTS),
        "dependencies": {
            "redis": redis_status,
        },
    }


@router.get("/internal/v1/ping", response_model=PingResponse, dependencies=[Depends(verify_internal_signature)])
async def internal_ping(x_trace_id: str | None = Header(default=None)):
    return PingResponse(
        service="smarterp-ai-engine",
        status="UP",
        environment=settings.ENVIRONMENT,
        geminiConfigured=bool(settings.GEMINI_API_KEY.strip()),
        langgraphReady=_is_langgraph_installed(),
        agentCount=len(SPECIALIZED_AGENTS),
        traceId=x_trace_id,
    )


@router.get("/internal/v1/agents", dependencies=[Depends(verify_internal_signature)])
async def list_agents():
    return {
        "count": len(SPECIALIZED_AGENTS),
        "agents": [agent.model_dump() for agent in SPECIALIZED_AGENTS],
    }


@router.get("/internal/v1/verify-backend")
async def verify_backend(x_trace_id: str | None = Header(default=None)):
    try:
        result = await verify_core_backend_connection(trace_id=x_trace_id)
        return {"status": "CONNECTED", "backendResponse": result}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to connect to Core ERP Backend: {exc}") from exc
