"""
app/config.py — Cấu hình tập trung từ .env
"""
import os
from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Server
    port: int = 8000
    debug: bool = True

    # Database
    database_url: str = ""

    # Embedding model
    # Nhẹ nhất  : "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2" (118 triệu tham số, tệp ~449 MB, dim=384)
    # Đang dùng : "sentence-transformers/paraphrase-multilingual-mpnet-base-v2"  (278 triệu tham số, tệp ~1.061 MB, dim=768)
    # Chỉ tham khảo, không có mã nạp: "vinai/phobert-base" (tệp ~518 MB, dim=768)
    # EMBEDDING_DIM phải khớp kiểu cột vector(N) trong DB (hiện tại vector(768)).
    embedding_model: str = "sentence-transformers/paraphrase-multilingual-mpnet-base-v2"
    embedding_dim: int = 768
    # Tải model ở thread nền ngay khi khởi động (tắt bằng PRELOAD_MODEL=false)
    preload_model: bool = True

    # Thang điểm hiển thị: cosine thô của mpnet đa ngôn ngữ dồn trong khoảng hẹp
    # (tin không liên quan ~0.2–0.3, tin đúng ngành ~0.5–0.7, rất sát ≥0.75).
    # Cosine <= score_floor hiển thị 0%, >= score_ceiling hiển thị 100%, ở giữa tuyến tính.
    # Đổi model embedding thì phải đo lại hai ngưỡng này.
    score_floor: float = 0.25
    score_ceiling: float = 1.0  # đã tính cả điểm cộng kỹ năng (tối đa skill_weight + title_skill_bonus)

    # Điểm cộng tối đa (vào cosine) cho tin trùng kỹ năng chuyên môn với CV. Đặt 0 để tắt.
    skill_weight: float = 0.15
    # Cộng thêm khi tiêu đề tin nhắc đúng kỹ năng chuyên môn của CV (tiêu đề nói rõ vị trí tuyển)
    title_skill_bonus: float = 0.10
    # Trừ khi tin đòi kỹ năng chuyên môn mà CV không có cái nào
    skill_mismatch_penalty: float = 0.08

    # Điểm trừ cho tin cấp cao/quản lý khi CV chưa có nhiều kinh nghiệm. Đặt 0 để tắt.
    level_penalty: float = 0.10

    # Paths
    upload_dir: Path = Path("uploads")
    model_cache_dir: Path = Path("models_cache")

    # Node.js backend
    backend_url: str = "http://localhost:3001"

    # CORS — ML service thường chỉ được backend gọi (server-to-server, không cần CORS).
    # Đặt qua .env dạng JSON: CORS_ORIGINS=["http://localhost:5173"]
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:3001"]

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()

# Đảm bảo thư mục tồn tại
settings.upload_dir.mkdir(exist_ok=True)
settings.model_cache_dir.mkdir(exist_ok=True)

# Set HuggingFace cache vào folder local
os.environ["TRANSFORMERS_CACHE"] = str(settings.model_cache_dir)
os.environ["HF_HOME"] = str(settings.model_cache_dir)

