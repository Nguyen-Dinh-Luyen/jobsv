"""
app/routes/cv.py — CV upload, parse, embed endpoints

Endpoints:
  POST /cv/parse-and-embed   ← Nhận file trực tiếp, parse + embed (Node.js gọi sau upload)
  POST /cv/{cv_id}/embed     ← Embed lại CV đã có raw_text trong DB (dùng sau khi đổi model)
  GET  /cv/{cv_id}/status    ← Kiểm tra trạng thái embedding

Các route khai báo bằng `def` (không phải `async def`) vì parse file, encode model
và psycopg2 đều là thao tác đồng bộ, nặng CPU. FastAPI sẽ chạy chúng trong threadpool,
không chặn event loop.
"""
import logging
import uuid
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.config import settings
from app.database import get_cv_by_id, update_cv_embedding, update_cv_status
from app.models.embedding import embed_cv
from app.services.cv_parser import build_profile, parse_cv

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/cv", tags=["CV"])

ALLOWED_MIME = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}

ALLOWED_EXT = {".pdf", ".docx"}

MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB


def _require_cv(cv_id: str) -> dict:
    cv = get_cv_by_id(cv_id)
    if not cv:
        raise HTTPException(404, f"Không tìm thấy CV: {cv_id}")
    return cv


@router.post("/parse-and-embed")
def parse_and_embed(
    file: UploadFile = File(...),
    cv_id: str = Form(...),  # UUID của CV đã được tạo trong Node.js DB
):
    """
    Nhận file CV từ Node.js backend:
    1. Kiểm tra CV tồn tại, đặt status = 'parsing'
    2. Lưu file tạm, parse text
    3. Tạo embedding
    4. Cập nhật DB (status = 'parsed')

    Nếu bất kỳ bước nào lỗi → status = 'error' để frontend biết CV xử lý thất bại.
    """
    _require_cv(cv_id)

    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_EXT:
        update_cv_status(cv_id, "error")
        raise HTTPException(400, f"Chỉ hỗ trợ PDF và DOCX. File của bạn: {suffix or '(không có đuôi)'}")

    if file.content_type and file.content_type not in ALLOWED_MIME:
        logger.warning(f"MIME không khớp: {file.content_type} (vẫn tiếp tục parse theo đuôi file)")

    update_cv_status(cv_id, "parsing")

    temp_path = settings.upload_dir / f"{uuid.uuid4()}{suffix}"
    try:
        content = file.file.read()
        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(400, "File quá lớn. Tối đa 10 MB.")

        temp_path.write_bytes(content)
        logger.info(f"Đã lưu file tạm: {temp_path} ({len(content):,} bytes)")

        try:
            raw_text = parse_cv(temp_path)
        except ValueError as e:
            raise HTTPException(422, str(e))
        except Exception as e:
            logger.error(f"Lỗi parse CV {cv_id}: {e}")
            raise HTTPException(500, f"Không thể đọc file CV: {e}")

        try:
            embedding = embed_cv(raw_text)
        except Exception as e:
            logger.error(f"Lỗi embed CV {cv_id}: {e}")
            raise HTTPException(500, f"Lỗi tạo embedding: {e}")

        update_cv_embedding(cv_id, embedding, raw_text, build_profile(raw_text))

        return {
            "success": True,
            "cv_id": cv_id,
            "text_length": len(raw_text),
            "embedding_dim": len(embedding),
            "preview": raw_text[:300] + "..." if len(raw_text) > 300 else raw_text,
        }

    except Exception:
        update_cv_status(cv_id, "error")
        raise

    finally:
        if temp_path.exists():
            temp_path.unlink()


@router.post("/{cv_id}/embed")
def embed_existing_cv(cv_id: str):
    """
    Tạo lại embedding cho CV đã có raw_text trong DB.
    Dùng khi cần re-embed sau khi đổi model.
    """
    cv = _require_cv(cv_id)

    raw_text = cv.get("raw_text") or ""
    if not raw_text:
        raise HTTPException(422, "CV chưa có text. Cần parse trước.")

    try:
        embedding = embed_cv(raw_text)
    except Exception as e:
        logger.error(f"Lỗi embed CV {cv_id}: {e}")
        raise HTTPException(500, f"Lỗi tạo embedding: {e}")

    update_cv_embedding(cv_id, embedding, raw_text, build_profile(raw_text))

    return {
        "success": True,
        "cv_id": cv_id,
        "embedding_dim": len(embedding),
    }


@router.get("/{cv_id}/status")
def cv_status(cv_id: str):
    """Kiểm tra CV đã được parse và embed chưa."""
    cv = _require_cv(cv_id)

    raw_text = cv.get("raw_text") or ""
    has_embedding = cv.get("embedding") is not None

    return {
        "cv_id": cv_id,
        "status": cv.get("status"),
        "has_text": bool(raw_text),
        "has_embedding": has_embedding,
        "text_length": len(raw_text),
        "ready_for_recommendation": has_embedding,
    }
