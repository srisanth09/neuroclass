

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
#Connect the route to FastAPI
from app.api.auth import router as auth_router
from app.api.admin import router as admin_router
from app.api.users import router as users_router
from app.api.datasets import router as datasets_router
from app.api.models import router as models_router
from app.api.predictions import router as predictions_router
from app.api.audit import router as audit_router
app = FastAPI(
    title="NeuroClass API",
    description="EEG-Based ADHD Classification Platform",
    version="1.0.0"
)
app.include_router(auth_router)
# Allow React frontend to communicate with FastAPI
app.include_router(admin_router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def root():
    return {
        "message": "Welcome to NeuroClass",
        "status": "running"
    }

@app.get("/health")
def health():
    return {"status": "healthy"}

app.include_router(users_router)
app.include_router(datasets_router)
app.include_router(models_router)
app.include_router(predictions_router)
app.include_router(audit_router)
