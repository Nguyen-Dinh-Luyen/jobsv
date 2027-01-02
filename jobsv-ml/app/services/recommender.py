"""
app/services/recommender.py — Gợi ý việc làm từ CV

Flow:
  1. Nhận cv_id
  2. Load CV text từ DB
  3. Tạo embedding từ CV text
  4. Tìm top_k jobs gần nhất bằng pgvector cosine distance
  5. Trả về danh sách jobs kèm điểm similarity & giải thích

Nếu job chưa có embedding → tự động embed batch trước
"""
import logging
import threading
from datetime import datetime

from app.config import settings
from app.database import (
    find_similar_jobs,
    get_cv_by_id,
    get_jobs_for_embedding,
    get_user_preferences,
    update_cv_embedding,
    update_job_embedding,
)
from app.models.embedding import embed_cv, embed_job
from app.services.cv_parser import build_profile
from app.services.level import is_experienced_cv, is_senior_job
from app.services.preferences import blend, resolve_preferences
from app.services.skills import (
    expand_skills,
    extract_skills,
    search_pattern,
    skill_overlap,
    specialized_skills,
)

logger = logging.getLogger(__name__)

# Lấy rộng theo cosine rồi mới xếp lại theo kỹ năng, để tin trùng kỹ năng ở hạng thấp vẫn có cơ hội lên
CANDIDATE_POOL = 150

_embed_jobs_lock = threading.Lock()


def to_match_percent(cosine: float) -> float:
    """Đổi cosine thô sang % phù hợp (0–100) theo thang trong config, làm tròn 1 chữ số."""
    lo, hi = settings.score_floor, settings.score_ceiling
    scaled = (cosine - lo) / (hi - lo)
    return round(min(1.0, max(0.0, scaled)) * 100, 1)


def ensure_jobs_embedded(force: bool = False) -> int:
    """
    Đảm bảo tất cả jobs đang active đều có embedding.
    force=True: embed lại cả job đã có vector (dùng sau khi đổi model).
    Ghi đè từng job một, không xóa trước, nên nếu bị gián đoạn thì job cũ vẫn còn vector.
    Trả về số jobs đã embed.

    Có lock: nhiều request /recommend đồng thời không cùng embed một loạt job.
    Request đến sau sẽ chờ, rồi thấy không còn job nào thiếu vector.
    """
    with _embed_jobs_lock:
        return _embed_jobs(force)


def _embed_jobs(force: bool) -> int:
    jobs = get_jobs_for_embedding(include_embedded=force)
    if not jobs:
        return 0

    label = "jobs (embed lại toàn bộ)" if force else "jobs chưa có vector"
    logger.info(f"⏳ Đang embed {len(jobs)} {label}...")
    count = 0
    for job in jobs:
        try:
            embedding = embed_job(job)
            update_job_embedding(str(job["id"]), embedding)
            count += 1
            logger.debug(f"  ✅ Embedded job: {job['title']}")
        except Exception as e:
            logger.error(f"  ❌ Lỗi embed job {job['id']}: {e}")

    logger.info(f"✅ Embedded xong {count}/{len(jobs)} jobs")
    return count


def format_salary(salary_min, salary_max, currency="VND") -> str:
    """Format mức lương thành chuỗi dễ đọc."""
    if not salary_min and not salary_max:
        return "Thỏa thuận"

    def fmt(n):
        if n >= 1_000_000:
            return f"{n // 1_000_000} triệu"
        return f"{n:,}"

    if salary_min and salary_max:
        return f"{fmt(salary_min)} - {fmt(salary_max)}/tháng"
    if salary_min:
        return f"Từ {fmt(salary_min)}/tháng"
    return f"Lên đến {fmt(salary_max)}/tháng"


def normalize_tags(raw_tags) -> list[str]:
    """Chuyển PostgreSQL array hoặc string thành list."""
    if isinstance(raw_tags, list):
        return raw_tags
    if isinstance(raw_tags, str):
        cleaned = raw_tags.strip("{}")
        return [t.strip().strip('"') for t in cleaned.split(",") if t.strip()]
    return []


def job_skills_of(job: dict) -> list[str]:
    """Kỹ năng tin yêu cầu: từ tiêu đề, tag và phần yêu cầu (nếu tin không có phần yêu cầu thì dùng mô tả)."""
    return extract_skills(
        job.get("title", ""),
        " ".join(normalize_tags(job.get("tags"))),
        job.get("requirements") or job.get("description") or "",
    )


def rank_jobs(cv_skills: list[str], jobs: list[dict], experienced: bool, prefs: dict | None = None) -> list[dict]:
    """
    Điểm nội dung = cosine + skill_weight * mức trùng kỹ năng,
    trừ level_penalty nếu là tin cấp cao mà CV chưa có nhiều kinh nghiệm.
    Nếu có prefs (địa điểm/lương/ngành), trộn thêm các tiêu chí đó theo trọng số người dùng.
    Trả về bản sao các tin đã xếp, thêm "job_skills", "final_score" (điểm nội dung),
    "match_percent" (0–100, sau khi trộn) và "criteria" (điểm từng tiêu chí 0–1).
    """
    ranked = []
    cv_specialized = specialized_skills(cv_skills)
    for job in jobs:
        job_skills = job_skills_of(job)
        overlap = skill_overlap(cv_skills, job_skills)
        final = float(job["similarity_score"]) + settings.skill_weight * overlap
        # CV không nhận diện được kỹ năng chuyên môn nào thì không đủ căn cứ để cộng hay trừ
        if cv_specialized:
            if cv_specialized & set(extract_skills(job.get("title", ""))):
                final += settings.title_skill_bonus
            elif overlap == 0 and specialized_skills(job_skills):
                final -= settings.skill_mismatch_penalty
        if not experienced and is_senior_job(job.get("title", ""), job.get("experience_level")):
            final -= settings.level_penalty

        content = to_match_percent(final) / 100
        if prefs:
            blended, criteria = blend(content, job, prefs)
        else:
            blended, criteria = content, {"content": content}
        # Không có tiêu chí phụ nào bật thì xếp theo điểm nội dung chưa cắt ngưỡng, như trước đây
        sort_key = (blended, final) if len(criteria) > 1 else (final, 0.0)
        ranked.append({
            **job,
            "job_skills": job_skills,
            "final_score": final,
            "match_percent": round(blended * 100, 1),
            "criteria": criteria,
            "_sort": sort_key,
        })
    ranked.sort(key=lambda j: j["_sort"], reverse=True)
    return ranked


def find_candidates(cv_embedding: list[float], cv_skills: list[str], size: int) -> list[dict]:
    """
    Gộp hai nguồn: tin gần CV nhất về ngữ nghĩa, và tin nhắc đến kỹ năng chuyên môn của CV.
    Thiếu nguồn thứ hai thì CV viết chung chung sẽ bỏ lỡ tin đúng nghề vì cosine xếp chúng quá thấp.
    """
    jobs = find_similar_jobs(cv_embedding, top_k=size)
    pattern = search_pattern(cv_skills)
    if pattern:
        seen = {j["id"] for j in jobs}
        jobs += [j for j in find_similar_jobs(cv_embedding, top_k=size, pattern=pattern) if j["id"] not in seen]
    return jobs


def get_recommendations(cv_id: str, top_k: int = 10) -> dict:
    """
    Hàm chính: lấy gợi ý việc làm cho CV.

    Returns:
        {
            "cv_id": str,
            "total": int,
            "jobs": [ { job fields... , "similarity_score": float, "match_reason": str } ]
        }
    """
    # 1. Load CV
    cv = get_cv_by_id(cv_id)
    if not cv:
        raise ValueError(f"Không tìm thấy CV với id={cv_id}")

    # 2. Lấy embedding của CV (hoặc tạo mới nếu chưa có)
    cv_embedding = cv.get("embedding")
    cv_text = cv.get("raw_text") or ""

    if cv_embedding is None:
        if not cv_text:
            raise ValueError("CV chưa được parse. Vui lòng upload lại CV.")
        logger.info(f"CV {cv_id} chưa có embedding, đang tạo...")
        cv_embedding = embed_cv(cv_text)
        update_cv_embedding(cv_id, cv_embedding, cv_text, build_profile(cv_text))
    else:
        # pgvector trả về dưới dạng list hoặc numpy array
        if hasattr(cv_embedding, "tolist"):
            cv_embedding = cv_embedding.tolist()

    # 3. Đảm bảo jobs đã được embed
    ensure_jobs_embedded()

    # 4. Kỹ năng của CV (trích từ toàn văn CV, vì parsed_data.skills thường rỗng)
    cv_skills = extract_skills(cv_text)
    cv_skill_set = expand_skills(cv_skills)

    # 5. Tìm jobs tương tự qua pgvector, rồi xếp lại có tính kỹ năng và cấp bậc
    candidates = find_candidates(cv_embedding, cv_skills, max(top_k, CANDIDATE_POOL))
    # Sở thích người dùng (địa điểm, lương, ngành + trọng số); chỗ chưa đặt thì suy ra từ CV
    prefs = resolve_preferences(get_user_preferences(cv.get("user_id")), cv_text, candidates)
    similar_jobs = rank_jobs(cv_skills, candidates, is_experienced_cv(cv_text), prefs)[:top_k]

    # 6. Format kết quả
    results = []
    for job in similar_jobs:
        score = float(job.get("similarity_score", 0))
        tags = normalize_tags(job.get("tags"))
        job_skills = job["job_skills"]

        # Giải thích match dựa trên score
        # Ngưỡng khớp với các mức trên giao diện (≥75% / 50–74% / <50%), tính theo % đã hiệu chỉnh
        percent = job["match_percent"]
        if percent >= 75:
            reason = "🎯 Rất phù hợp — kỹ năng và kinh nghiệm khớp cao"
        elif percent >= 50:
            reason = "✅ Phù hợp — có nhiều điểm tương đồng với CV"
        else:
            reason = "🔍 Có thể phù hợp — lĩnh vực liên quan"

        results.append({
            "id": str(job["id"]),
            "title": job["title"],
            "company": job.get("company_name", ""),
            "companyId": str(job.get("company_id", "")),
            "location": job.get("location", ""),
            "type": job.get("type", ""),
            "salary": format_salary(
                job.get("salary_min"),
                job.get("salary_max"),
                job.get("salary_currency", "VND"),
            ),
            "tags": tags,
            "isHot": bool(job.get("is_hot")),
            "isNew": bool(job.get("is_new")),
            # Chỉ tin do nhà tuyển dụng đăng ('employer') mới nhận ứng tuyển; dataset và crawl là tin tham khảo
            "isReference": job.get("source") != "employer",
            "sourceSite": job.get("source_site"),
            "deadline": str(job["deadline"]) if job.get("deadline") else None,
            "postedAt": job["created_at"].isoformat() if isinstance(job.get("created_at"), datetime) else str(job.get("created_at", "")),
            "similarity_score": round(score, 4),
            "match_percent": percent,
            "match_reason": reason,
            # Điểm từng tiêu chí 0–100 (content luôn có; location/salary/industry chỉ có khi tiêu chí đó đang bật)
            "criteria": {k: round(v * 100) for k, v in job["criteria"].items()},
            # Chỉ có khi CV đã có text để phân tích; frontend dùng cờ này để biết có nên tin kết quả không
            "skillAnalysis": {
                "analyzed": bool(cv_text.strip()),
                "cvSkillCount": len(cv_skills),
                "jobSkills": job_skills,
                "matched": [s for s in job_skills if s in cv_skill_set],
                "missing": [s for s in job_skills if s not in cv_skill_set],
            },
        })

    return {
        "cv_id": cv_id,
        "total": len(results),
        "model": settings.embedding_model.split("/")[-1],
        "cv_skills": cv_skills,
        "preferences": prefs,
        "jobs": results,
    }


