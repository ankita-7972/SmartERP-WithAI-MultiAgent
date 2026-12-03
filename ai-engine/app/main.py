from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.routes.health import router as health_router
from app.core.config import settings

app = FastAPI(
    title="SmartERP AI Multi-Agent Engine",
    version="1.0.0",
    description="Python + FastAPI + LangGraph + Gemini Multi-Agent Orchestration Service",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(health_router)


@app.get("/")
async def root():
    return {
        "service": "SmartERP AI Multi-Agent Engine",
        "phase": "Phase 1 Foundation",
        "environment": settings.ENVIRONMENT,
        "healthEndpoint": "/health",
    }
