from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import models  # noqa: F401  (registers tables on Base.metadata)
from .config import settings
from .database import Base, engine
from .routers import admin, ai, auth, bids, businesses, jobs, locations, notifications, payments, photos, pictures, quotes, technicians


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.validate_runtime()  # production refuses a weak SECRET_KEY
    if settings.auto_create_tables:  # throwaway dev databases only; use Alembic otherwise
        Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="FieldFlow AI API", version="0.21.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(auth.router)
app.include_router(businesses.router)
app.include_router(businesses.public)
app.include_router(jobs.router)
app.include_router(bids.router)
app.include_router(photos.router)
app.include_router(pictures.router)
app.include_router(technicians.router)
app.include_router(quotes.router)
app.include_router(payments.router)
app.include_router(notifications.router)
app.include_router(ai.router)
app.include_router(locations.router)
app.include_router(admin.router)


@app.get("/health")
def health():
    return {"status": "ok"}
