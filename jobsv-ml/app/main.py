"""
app/main.py — FastAPI entry point cho jobsv-ml service

Khởi động:
  uvicorn app.main:app --reload --port 8000
"""
import logging
import sys
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import close_pool, test_connection
from app.routes.health import router as health_router
from app.routes.cv import router as cv_router
from app.routes.recommend import router as recommend_router

# ─── Logger setup ─────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.DEBUG if settings.debug else logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger(__name__)


def _preload_model() -> None:
    try:
        from app.models.embedding import _get_model
        _get_model()
    except Exception as e:
        logger.error(f"❌ Không tải trước được model (sẽ thử lại ở request đầu tiên): {e}")


# ─── Lifespan (startup / shutdown) ───────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Chạy khi server khởi động và shutdown."""
    logger.info("=" * 60)
    logger.info("🚀 jobsv-ml ML Service đang khởi động...")
    logger.info(f"   Model: {settings.embedding_model}")
    logger.info(f"   Dim  : {settings.embedding_dim}")
    logger.info(f"   Port : {settings.port}")
    logger.info("=" * 60)

    # Kiểm tra DB
    if not test_connection():
        logger.warning("⚠️  Database không kết nối được — một số tính năng sẽ bị hạn chế")
    
    # Tải model ở thread nền: server nhận request ngay, còn request /recommend đầu tiên
    # không phải chờ load model (backend chỉ chờ ML tối đa 10s rồi chuyển sang fallback).
    # Lần chạy đầu tiên thread này cũng là lúc download model vào models_cache/.
    if settings.preload_model:
        threading.Thread(target=_preload_model, name="preload-model", daemon=True).start()

    logger.info("✅ ML Service sẵn sàng")
    logger.info(f"📚 Docs: http://localhost:{settings.port}/docs")

    yield

    # Cleanup khi shutdown
    logger.info("🛑 ML Service đang tắt...")
    close_pool()


# ─── FastAPI app ───────────────────────────────────────────────────────────────
app = FastAPI(
    title="JobsV ML Service",
    description=(
        "API phân tích CV và gợi ý việc làm bằng deep learning.\n\n"
        "**Features:**\n"
        "- Parse CV từ PDF/DOCX\n"
        "- Tạo vector embedding bằng SentenceTransformer (model dùng sẵn, không tinh chỉnh)\n"
        "- Tìm kiếm similarity bằng pgvector\n"
        "- Hỗ trợ tiếng Việt tốt"
    ),
    version="0.1.0",
    lifespan=lifespan,
)

# ─── CORS ─────────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Routers ──────────────────────────────────────────────────────────────────
app.include_router(health_router)
app.include_router(cv_router)
app.include_router(recommend_router)


@app.get("/")
async def root():
    return {
        "service": "jobsv-ml",
        "version": "0.1.0",
        "docs": "/docs",
        "health": "/health",
        "endpoints": {
            "parse_cv": "POST /cv/parse-and-embed",
            "embed_cv": "POST /cv/{cv_id}/embed",
            "recommend": "GET /recommend/{cv_id}",
            "embed_jobs": "POST /recommend/embed-jobs",
        },
    }

