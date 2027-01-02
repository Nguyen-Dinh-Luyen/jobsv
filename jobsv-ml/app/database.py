"""
app/database.py — Kết nối PostgreSQL + pgvector

Dùng chung database với jobsv-backend. Các hàm ở đây đều đồng bộ (psycopg2),
nên route gọi chúng phải khai báo bằng `def` để FastAPI chạy trong threadpool.

Dùng ThreadedConnectionPool: mở kết nối mới tới Neon tốn ~2s (TLS + auth),
nên tái sử dụng kết nối là bắt buộc để /recommend trả lời kịp timeout 10s của backend.
"""
import json
import logging
import threading
import uuid

import psycopg2
import psycopg2.extras
import psycopg2.pool
from pgvector.psycopg2 import register_vector

from app.config import settings

logger = logging.getLogger(__name__)

# Trạng thái hợp lệ của cvs.status (khớp CHECK constraint trong jobsv-backend/src/db/migrate.ts)
CV_STATUSES = {"uploaded", "parsing", "parsed", "error"}

POOL_MIN_CONN = 1
POOL_MAX_CONN = 10

_pool: psycopg2.pool.ThreadedConnectionPool | None = None
_pool_lock = threading.Lock()
_vector_registered = False

# Lỗi cho thấy kết nối đã chết (Neon đóng kết nối idle, mạng rớt...) → bỏ kết nối, thử lại 1 lần
_CONNECTION_ERRORS = (psycopg2.OperationalError, psycopg2.InterfaceError)


def _get_pool() -> psycopg2.pool.ThreadedConnectionPool:
    global _pool
    if _pool is None:
        with _pool_lock:
            if _pool is None:
                _pool = psycopg2.pool.ThreadedConnectionPool(
                    POOL_MIN_CONN,
                    POOL_MAX_CONN,
                    settings.database_url,
                    cursor_factory=psycopg2.extras.RealDictCursor,
                )
    return _pool


def _checkout():
    """Lấy một kết nối từ pool; đăng ký kiểu vector (globally) ở lần đầu."""
    global _vector_registered
    pool = _get_pool()
    conn = pool.getconn()
    if conn.closed:
        pool.putconn(conn, close=True)
        conn = pool.getconn()
    if not _vector_registered:
        register_vector(conn, globally=True)
        _vector_registered = True
    return conn


def _run(fn):
    """
    Chạy fn(cursor) trong một transaction với kết nối từ pool.
    Commit nếu thành công, rollback nếu lỗi. Nếu kết nối đã chết thì thử lại 1 lần.
    """
    pool = _get_pool()
    for attempt in (1, 2):
        conn = _checkout()
        broken = False
        try:
            with conn.cursor() as cur:
                result = fn(cur)
            conn.commit()
            return result
        except _CONNECTION_ERRORS as e:
            broken = True
            if attempt == 2:
                raise
            logger.warning(f"Kết nối DB bị đóng, thử lại với kết nối mới: {e}")
        except Exception:
            if not conn.closed:
                conn.rollback()
            raise
        finally:
            pool.putconn(conn, close=broken or bool(conn.closed))


def close_pool() -> None:
    """Đóng toàn bộ kết nối (gọi khi shutdown)."""
    global _pool
    if _pool is not None:
        _pool.closeall()
        _pool = None


def test_connection() -> bool:
    """Kiểm tra kết nối database."""
    try:
        _run(lambda cur: cur.execute("SELECT 1"))
        logger.info("✅ Database kết nối thành công")
        return True
    except Exception as e:
        logger.error(f"❌ Database lỗi kết nối: {e}")
        return False


def is_valid_uuid(value: str) -> bool:
    try:
        uuid.UUID(str(value))
        return True
    except ValueError:
        return False


def update_job_embedding(job_id: str, embedding: list[float]) -> None:
    """Cập nhật vector embedding cho job."""
    def q(cur):
        cur.execute("UPDATE jobs SET embedding = %s WHERE id = %s", (embedding, job_id))
        if cur.rowcount == 0:
            raise ValueError(f"Không tìm thấy job: {job_id}")
    _run(q)


def update_cv_embedding(cv_id: str, embedding: list[float], raw_text: str, parsed_data: dict) -> None:
    """Cập nhật vector embedding, raw_text và thông tin trích xuất cho CV, đồng thời đặt status = 'parsed'."""
    def q(cur):
        cur.execute(
            "UPDATE cvs SET embedding = %s, raw_text = %s, parsed_data = %s, status = 'parsed' WHERE id = %s",
            (embedding, raw_text, json.dumps(parsed_data, ensure_ascii=False), cv_id),
        )
        if cur.rowcount == 0:
            raise ValueError(f"Không tìm thấy CV: {cv_id}")
    _run(q)


def update_cv_status(cv_id: str, status: str) -> None:
    """
    Cập nhật trạng thái CV. Không ném lỗi nếu DB hỏng, vì hàm này thường được
    gọi trong nhánh xử lý lỗi và không được che mất lỗi gốc.
    """
    if status not in CV_STATUSES:
        raise ValueError(f"Trạng thái CV không hợp lệ: {status}")
    try:
        _run(lambda cur: cur.execute("UPDATE cvs SET status = %s WHERE id = %s", (status, cv_id)))
    except Exception as e:
        logger.error(f"Không cập nhật được status '{status}' cho CV {cv_id}: {e}")


def get_jobs_for_embedding(include_embedded: bool = False) -> list[dict]:
    """
    Lấy danh sách jobs đang active cần embed.
    include_embedded=True: lấy cả job đã có vector (dùng khi đổi model, embed lại toàn bộ).
    """
    where = "j.is_active = TRUE"
    if not include_embedded:
        where += " AND j.embedding IS NULL"

    def q(cur):
        cur.execute(
            f"""
            SELECT j.id, j.title, j.description, j.requirements, j.tags,
                   c.name as company_name, c.industry
            FROM jobs j
            JOIN companies c ON j.company_id = c.id
            WHERE {where}
            """
        )
        return [dict(row) for row in cur.fetchall()]
    return _run(q)


def get_jobs_without_embeddings() -> list[dict]:
    """Lấy danh sách jobs chưa có embedding."""
    return get_jobs_for_embedding(include_embedded=False)


def find_similar_jobs(cv_embedding: list[float], top_k: int = 10, pattern: str | None = None) -> list[dict]:
    """
    Tìm top_k jobs gần nhất bằng cosine similarity với pgvector.
    Trả về list jobs kèm điểm similarity.
    pattern: regex PostgreSQL; nếu có thì chỉ lấy tin có tiêu đề, tag hoặc yêu cầu khớp.
    """
    def q(cur):
        # Index ivfflat mặc định chỉ quét 1 trong 100 danh sách (probes=1) nên với vài trăm tin
        # chỉ trả về một ít kết quả. Quét hết các danh sách để luôn đủ top_k (vẫn nhanh ở quy mô này).
        cur.execute("SET LOCAL ivfflat.probes = 100")
        cur.execute(
            """
            SELECT
                j.id, j.title, j.location, j.type, j.experience_level,
                j.salary_min, j.salary_max, j.salary_currency,
                j.tags, j.is_hot, j.is_new, j.deadline, j.created_at, j.source, j.source_site,
                j.description, j.requirements,
                c.id as company_id, c.name as company_name,
                c.industry, c.location as company_location,
                1 -(j.embedding <=> %s::vector) AS similarity_score
            FROM jobs j
            JOIN companies c ON j.company_id = c.id
            WHERE j.embedding IS NOT NULL AND j.is_active = TRUE
              -- Bỏ tin quá hạn nộp (giữ khớp với openJobSql bên backend)
              AND (j.deadline IS NULL OR j.deadline >= (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)
              AND (%s::text IS NULL
                   OR concat_ws(' ', j.title, array_to_string(j.tags, ' '), j.requirements) ~* %s::text)
            ORDER BY j.embedding <=> %s::vector
            LIMIT %s
            """,
            (cv_embedding, pattern, pattern, cv_embedding, top_k),
        )
        return [dict(row) for row in cur.fetchall()]
    return _run(q)


def get_user_preferences(user_id) -> dict | None:
    """
    Sở thích tìm việc + trọng số do người dùng đặt (bảng user_preferences, backend ghi).
    Trả về None nếu chưa lưu, hoặc nếu bảng chưa tồn tại (chưa chạy migration 013).
    """
    if not user_id:
        return None

    def q(cur):
        cur.execute("SELECT to_regclass('user_preferences') AS t")
        if cur.fetchone()["t"] is None:
            return None
        cur.execute(
            """
            SELECT locations, industries, salary_min,
                   w_content, w_location, w_salary, w_industry
            FROM user_preferences WHERE user_id = %s
            """,
            (str(user_id),),
        )
        row = cur.fetchone()
        return dict(row) if row else None
    return _run(q)


def get_cv_by_id(cv_id: str) -> dict | None:
    """Lấy thông tin CV từ database. Trả về None nếu id không phải UUID hoặc không tồn tại."""
    if not is_valid_uuid(cv_id):
        return None

    def q(cur):
        cur.execute(
            """
            SELECT id, user_id, file_name, file_url, file_type,
                   raw_text, parsed_data, embedding, status
            FROM cvs WHERE id = %s
            """,
            (cv_id,),
        )
        row = cur.fetchone()
        return dict(row) if row else None
    return _run(q)
