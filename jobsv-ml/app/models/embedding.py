"""
app/models/embedding.py — Wrapper cho SentenceTransformer

Model được chọn qua cấu hình (EMBEDDING_MODEL, EMBEDDING_DIM), nạp bằng SentenceTransformer
và dùng nguyên bản đã huấn luyện sẵn, không tinh chỉnh thêm.
  - Đang dùng: "sentence-transformers/paraphrase-multilingual-mpnet-base-v2" (dim=768)
  - Phương án nhẹ hơn: "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2" (dim=384)
Đổi model thì phải đổi kiểu cột vector(N) trong DB rồi embed lại toàn bộ tin và CV.
"""
import logging
import os
import threading

import numpy as np

from app.config import settings

logger = logging.getLogger(__name__)

# Singleton model — chỉ load 1 lần. Route chạy trong threadpool nên cần lock
# để 2 request đầu tiên không cùng load model.
_model = None
_model_lock = threading.Lock()


def _get_model():
    """Lazy load và cache SentenceTransformer model."""
    global _model
    if _model is not None:
        return _model
    with _model_lock:
        if _model is not None:
            return _model
        logger.info(f"⏳ Đang tải embedding model: {settings.embedding_model}")
        logger.info("   (Lần đầu có thể mất vài phút để download model vào models_cache/)")

        try:
            from sentence_transformers import SentenceTransformer

            os.environ["SENTENCE_TRANSFORMERS_HOME"] = str(settings.model_cache_dir)
            _model = SentenceTransformer(
                settings.embedding_model,
                cache_folder=str(settings.model_cache_dir),
            )
            logger.info(f"✅ Model tải xong: {settings.embedding_model}")
        except ImportError:
            logger.error("sentence-transformers chưa cài. Chạy: pip install sentence-transformers")
            raise
        except Exception as e:
            logger.error(f"❌ Không tải được model: {e}")
            raise

    return _model


def embed_text(text: str) -> list[float]:
    """
    Chuyển đổi đoạn text thành vector embedding.

    Args:
        text: Văn bản cần encode (CV text hoặc job description)

    Returns:
        List float với kích thước = embedding_dim (384 hoặc 768)
    """
    model = _get_model()

    # Giới hạn độ dài — SentenceTransformer xử lý tự động nhưng
    # cắt ngắn để tăng tốc
    if len(text) > 5000:
        text = text[:5000]

    embedding = model.encode(text, convert_to_numpy=True, normalize_embeddings=True)
    _check_dim(embedding)

    return embedding.tolist()


def _check_dim(embedding: np.ndarray) -> None:
    # Cột jobs.embedding / cvs.embedding có kiểu vector(N) cố định — báo lỗi rõ ràng
    # thay vì để pgvector ném "expected N dimensions" khó hiểu khi ghi DB.
    if embedding.shape[0] != settings.embedding_dim:
        # RuntimeError (không phải ValueError) vì đây là lỗi cấu hình → route trả 500, không phải 404
        raise RuntimeError(
            f"Model {settings.embedding_model} trả về {embedding.shape[0]} chiều, "
            f"nhưng EMBEDDING_DIM={settings.embedding_dim}. "
            "Hãy sửa .env cho khớp với kiểu cột vector trong DB."
        )


# Model chỉ đọc 128 token đầu của mỗi văn bản. 70 từ tiếng Việt thường nằm trong giới hạn này.
CHUNK_WORDS = 70
# Chặn file quá dài (CV bình thường chỉ vài nghìn ký tự)
MAX_CV_CHARS = 20_000


def split_chunks(text: str, size: int = CHUNK_WORDS) -> list[str]:
    """Cắt văn bản thành các đoạn liên tiếp, mỗi đoạn tối đa `size` từ."""
    words = text.split()
    return [" ".join(words[i:i + size]) for i in range(0, len(words), size)]


def embed_job(job: dict) -> list[float]:
    """
    Tạo embedding cho một job dựa trên các trường quan trọng.
    Concat title + description + requirements + tags để tạo "job profile".
    """
    parts = []

    if job.get("title"):
        # Title quan trọng nhất — lặp 2 lần để tăng weight
        parts.append(job["title"])
        parts.append(job["title"])

    if job.get("description"):
        parts.append(job["description"])

    if job.get("requirements"):
        req = job["requirements"]
        if isinstance(req, list):
            parts.append(" ".join(req))
        else:
            parts.append(str(req))

    if job.get("tags"):
        tags = job["tags"]
        if isinstance(tags, list):
            parts.append(" ".join(tags))
        elif isinstance(tags, str):
            # PostgreSQL array format: {tag1,tag2}
            tags_clean = tags.strip("{}").replace('"', '')
            parts.append(tags_clean.replace(",", " "))

    if job.get("company_name"):
        parts.append(job["company_name"])

    if job.get("industry"):
        parts.append(job["industry"])

    combined = " ".join(p for p in parts if p)
    if not combined.strip():
        combined = job.get("title", "unknown job")

    return embed_text(combined)


def embed_cv(cv_text: str) -> list[float]:
    """
    Tạo embedding cho CV text: chia thành nhiều đoạn, embed từng đoạn rồi lấy trung bình,
    để phần kỹ năng và kinh nghiệm ở cuối CV cũng được tính (không chỉ 128 token đầu).
    Có thể nâng cấp sau bằng cách weight các phần khác nhau (skills, exp, edu).
    """
    chunks = split_chunks(cv_text[:MAX_CV_CHARS])
    if len(chunks) <= 1:
        return embed_text(cv_text)

    vectors = _get_model().encode(chunks, convert_to_numpy=True, normalize_embeddings=True)
    embedding = vectors.mean(axis=0)
    _check_dim(embedding)
    # Trung bình của các vector đơn vị không còn độ dài 1 nên chuẩn hóa lại
    return (embedding / np.linalg.norm(embedding)).tolist()


def cosine_similarity(v1: list[float], v2: list[float]) -> float:
    """Tính cosine similarity giữa 2 vector (đã normalize thì = dot product)."""
    a = np.array(v1)
    b = np.array(v2)
    norm_a = np.linalg.norm(a)
    norm_b = np.linalg.norm(b)
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return float(np.dot(a, b) / (norm_a * norm_b))

