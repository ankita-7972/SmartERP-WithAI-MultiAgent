from pydantic import BaseModel


class AgentMetadata(BaseModel):
    key: str
    name: str
    domain: str
    role: str
    phase: str
    status: str


class PingResponse(BaseModel):
    service: str
    status: str
    environment: str
    geminiConfigured: bool
    langgraphReady: bool
    agentCount: int
    traceId: str | None = None
