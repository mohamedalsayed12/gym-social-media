import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

import app.models  # noqa: F401
from app.core.config import settings
from app.core.logging import request_context, setup_logging
from app.core.rate_limit import limiter
from app.routers import auth, communities, feed, users, workouts
from app.services.storage import LocalStorage, get_storage

API_PREFIX = "/api/v1"

setup_logging(settings.log_level)
logger = logging.getLogger(__name__)

app = FastAPI(title="Gym Social", openapi_url=f"{API_PREFIX}/openapi.json", docs_url=f"{API_PREFIX}/docs")
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.middleware("http")(request_context)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID"],
)
for router in (auth.router, users.router, workouts.router, feed.router, communities.router):
    app.include_router(router, prefix=API_PREFIX)


@app.get("/media/{filename}", include_in_schema=False)
def media_file(filename: str, exp: int | None = None, sig: str | None = None):
    storage = get_storage()
    if (
        not isinstance(storage, LocalStorage)
        or exp is None
        or not sig
        or not storage.valid_signature(filename, exp, sig)
    ):
        raise HTTPException(status_code=404)
    path = storage.path_for(filename)
    if path is None:
        raise HTTPException(status_code=404)
    return FileResponse(path, headers={"Cache-Control": "private, max-age=60"})


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request, exc: Exception):
    logger.exception("Unhandled error", exc_info=exc)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


FRONTEND_DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"


def _frontend_file(relative_path: str) -> Path | None:
    dist = FRONTEND_DIST.resolve()
    candidate = (dist / relative_path).resolve()
    if dist not in candidate.parents or not candidate.is_file():
        return None
    return candidate


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/", include_in_schema=False)
def frontend_index():
    index = FRONTEND_DIST / "index.html"
    if index.is_file():
        return FileResponse(index)
    return {"status": "ok", "docs": f"{API_PREFIX}/docs"}


@app.get("/{full_path:path}", include_in_schema=False)
def frontend_spa(full_path: str):
    if full_path == "health" or full_path.startswith(("api", "media")):
        raise HTTPException(status_code=404)
    asset = _frontend_file(full_path)
    if asset is not None:
        return FileResponse(asset)
    index = FRONTEND_DIST / "index.html"
    if index.is_file():
        return FileResponse(index)
    raise HTTPException(status_code=404)
