"""
app/routes/health.py — Health check endpoint
"""
import platform
import sys
from fastapi import APIRouter

from app.config import settings
from app.database import test_connection

router = APIRouter()


@router.get("/health")
def health():  # sync: test_connection() dùng psycopg2 đồng bộ
    db_ok = test_connection()
    return {
        "status": "healthy" if db_ok else "degraded",
        "service": "jobsv-ml",
        "version": "0.1.0",
        "python": sys.version,
        "platform": platform.system(),
        "db_connected": db_ok,
        "embedding_model": settings.embedding_model,
        "embedding_dim": settings.embedding_dim,
    }

