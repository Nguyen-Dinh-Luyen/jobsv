"""
app/routes/recommend.py — API gợi ý việc làm từ CV

Endpoints:
  GET  /recommend/{cv_id}            ← Gợi ý top K jobs cho CV
  POST /recommend/embed-jobs         ← Embed batch jobs chưa có vector (?force=true: embed lại toàn bộ)
  POST /recommend/embed-job/{id}     ← Embed 1 job cụ thể
  GET  /recommend/jobs/unembedded    ← Debug: liệt kê jobs chưa có vector

Các route dùng `def` để FastAPI chạy trong threadpool (model + psycopg2 đều đồng bộ).
"""
import logging

from fastapi import APIRouter, HTTPException, Query

from app.database import get_jobs_without_embeddings, is_valid_uuid, update_job_embedding
from app.models.embedding import embed_job
from app.services.recommender import get_recommendations, ensure_jobs_embedded

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/recommend", tags=["Recommend"])


@router.get("/{cv_id}")
def recommend_jobs(
    cv_id: str,
    top_k: int = Query(default=10, ge=1, le=50),
):
    """
    Gợi ý top_k việc làm phù hợp nhất với CV.

    Flow:
      1. Load CV từ DB, lấy embedding
      2. Nếu CV chưa có embedding → tạo mới
      3. Embed các job còn thiếu vector
      4. Tìm kiếm bằng pgvector cosine distance
      5. Trả về danh sách jobs kèm similarity score
    """
    try:
        result = get_recommendations(cv_id, top_k=top_k)
        return {"success": True, **result}
    except ValueError as e:
        raise HTTPException(404, str(e))
    except Exception as e:
        logger.error(f"Lỗi recommend cho CV {cv_id}: {e}", exc_info=True)
        raise HTTPException(500, f"Lỗi hệ thống: {e}")


@router.post("/embed-jobs")
def embed_all_jobs(
    force: bool = Query(default=False, description="true = embed lại cả job đã có vector (sau khi đổi model)"),
):
    """
    Admin endpoint: Tạo embedding cho jobs đang active.
    Mặc định chỉ embed job chưa có vector; dùng ?force=true sau khi đổi model.
    """
    try:
        count = ensure_jobs_embedded(force=force)
        return {
            "success": True,
            "embedded_count": count,
            "force": force,
            "message": f"Đã embed {count} jobs" + (" (embed lại toàn bộ)" if force else " mới"),
        }
    except Exception as e:
        logger.error(f"Lỗi embed jobs: {e}", exc_info=True)
        raise HTTPException(500, str(e))


@router.post("/embed-job/{job_id}")
def embed_single_job(job_id: str, job_data: dict):
    """
    Embed 1 job cụ thể. Node.js gọi sau khi tạo job mới.

    Body: { title, description, requirements, tags, company_name, industry }
    """
    if not is_valid_uuid(job_id):
        raise HTTPException(404, f"Không tìm thấy job: {job_id}")
    try:
        embedding = embed_job(job_data)
        update_job_embedding(job_id, embedding)
    except ValueError as e:
        raise HTTPException(404, str(e))
    except Exception as e:
        logger.error(f"Lỗi embed job {job_id}: {e}")
        raise HTTPException(500, str(e))

    return {
        "success": True,
        "job_id": job_id,
        "embedding_dim": len(embedding),
    }


@router.get("/jobs/unembedded")
def list_unembedded_jobs():
    """Liệt kê các jobs chưa có embedding (debug endpoint)."""
    jobs = get_jobs_without_embeddings()
    return {
        "count": len(jobs),
        "jobs": [{"id": str(j["id"]), "title": j["title"]} for j in jobs],
    }
