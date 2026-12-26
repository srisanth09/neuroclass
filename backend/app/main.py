"""NeuroClass FastAPI application entry point and middleware setup."""

import logging
import os

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.admin import router as admin_router
from app.api.audit import router as audit_router
from app.api.auth import router as auth_router
from app.api.datasets import router as datasets_router
from app.api.models import router as models_router
from app.api.predictions import router as predictions_router
from app.api.users import router as users_router

logger = logging.getLogger(__name__)

# Allow overriding frontend origins via comma-separated CORS_ORIGINS env var.
_default_origins = "http://localhost:5173,http://127.0.0.1:5173"
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", _default_origins).split(",")
    if origin.strip()
]

app = FastAPI(
    title="NeuroClass API",
    description="EEG-Based ADHD Classification Research Platform",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "X-Requested-With"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    """Attach standard HTTP security headers to every API response."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"

    # Prevent browsers/proxies from caching sensitive API payloads and auth responses.
    if request.url.path not in ("/docs", "/redoc", "/openapi.json"):
        response.headers["Cache-Control"] = "no-store"

    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Prevent raw stack traces or internal paths from leaking to clients."""
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected internal server error occurred."},
    )


@app.get("/")
def root():
    """Return basic service metadata."""
    return {
        "message": "Welcome to NeuroClass",
        "status": "running",
    }


@app.get("/health")
def health():
    """Lightweight liveness probe used by the frontend and monitors."""
    return {"status": "healthy"}


app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(users_router)
app.include_router(datasets_router)
app.include_router(models_router)
app.include_router(predictions_router)
app.include_router(audit_router)
