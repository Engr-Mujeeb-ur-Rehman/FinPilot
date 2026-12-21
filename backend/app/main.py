from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.admin import router as admin_router
from app.api.auth import router as auth_router
from app.api.routes import router
from app.db.database import initialize_database


@asynccontextmanager
async def lifespan(_app: FastAPI):
    initialize_database()
    yield


app = FastAPI(title="FinPilot API", version="1.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)
app.include_router(auth_router)
app.include_router(admin_router)


@app.get("/")
def root_status() -> dict[str, str]:
    return {
        "status": "ok",
        "service": "FinPilot API",
        "api_version": "v1",
        "api_base": "/api/v1",
        "health": "/api/v1/health",
        "docs": "/docs",
    }


@app.get("/health")
def root_health() -> dict[str, str]:
    return {"status": "ok", "api_version": "v1", "mode": "local-demo"}
