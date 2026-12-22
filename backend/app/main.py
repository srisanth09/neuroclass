

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.auth import router as auth_router
from app.api.admin import router as admin_router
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
