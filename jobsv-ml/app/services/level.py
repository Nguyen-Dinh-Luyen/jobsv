"""
app/services/level.py — Xét cấp bậc để không gợi ý vị trí quản lý cho người mới đi làm

Đây là quy tắc đơn giản dựa trên từ khóa, không phải mô hình học máy.
"""
import re
import unicodedata

SENIOR_LEVELS = {"senior", "lead", "manager"}

_SENIOR_TITLE = re.compile(
    r"trưởng phòng|phó phòng|trưởng nhóm|trưởng bộ phận|trưởng khu vực|cửa hàng trưởng|giám đốc|chủ quản"
    r"|\bsenior\b|\bleader\b|\blead\b|\bmanager\b"
)
# Tin ghi rõ nhận cả người mới, hoặc là vị trí phụ tá của quản lý
_OPEN_TO_JUNIOR = re.compile(r"\bjunior\b|\bfresher\b|\bintern\b|thực tập|all level|trợ lý|thư ký")

_YEARS = re.compile(r"(\d{1,2})\s*\+?\s*(?:năm kinh nghiệm|years? (?:of )?experience)")

# Số năm kinh nghiệm CV ghi từ mức này trở lên thì không trừ điểm tin cấp cao
EXPERIENCED_YEARS = 3
# Chức danh quản lý chỉ xét ở phần đầu CV: phía sau thường là mục tiêu ("trở thành trưởng phòng")
HEADLINE_CHARS = 200


def _normalize(text: str) -> str:
    return unicodedata.normalize("NFC", text or "").lower()


def is_experienced_cv(cv_text: str) -> bool:
    """CV ghi từ 3 năm kinh nghiệm trở lên, hoặc tự giới thiệu bằng chức danh cấp cao."""
    text = _normalize(cv_text)
    if any(int(n) >= EXPERIENCED_YEARS for n in _YEARS.findall(text)):
        return True
    return bool(_SENIOR_TITLE.search(text[:HEADLINE_CHARS]))


def is_senior_job(title: str, experience_level: str | None) -> bool:
    """Tin tuyển cấp cao hoặc quản lý."""
    title = _normalize(title)
    if _OPEN_TO_JUNIOR.search(title):
        return False
    return experience_level in SENIOR_LEVELS or bool(_SENIOR_TITLE.search(title))
