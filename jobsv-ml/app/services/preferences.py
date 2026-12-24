"""
app/services/preferences.py — Cá nhân hóa gợi ý theo địa điểm, lương, ngành nghề

Mỗi tiêu chí cho một điểm 0–1, rồi trộn với điểm nội dung (embedding + kỹ năng) theo trọng số
người dùng đặt:

    điểm = Σ(w_i * s_i) / Σ(w_i)      chỉ tính các tiêu chí đang bật

Tiêu chí nào người dùng chưa đặt giá trị (không chọn địa điểm, không nhập lương, không chọn ngành)
thì bị tắt, trọng số của nó không tham gia. Nếu tất cả đều tắt thì điểm nội dung giữ nguyên như cũ.
Địa điểm và ngành, nếu người dùng chưa chọn, được suy ra từ CV (giá trị mặc định, đánh dấu nguồn "cv").
"""
import re
import unicodedata
from collections import Counter

DEFAULT_WEIGHTS = {"content": 60, "location": 15, "salary": 15, "industry": 10}

# Khớp với CITY_ALIASES ở frontend (src/utils/location.ts) và backend
CITY_ALIASES: dict[str, list[str]] = {
    "Hồ Chí Minh": ["hồ chí minh", "ho chi minh", "tp. hcm", "tp.hcm", "tphcm", "hcm", "sài gòn", "saigon"],
    "Hà Nội": ["hà nội", "ha noi", "hanoi"],
    "Đà Nẵng": ["đà nẵng", "da nang", "danang"],
}

# Khớp với INDUSTRY_ALIASES trong jobsv-backend/src/routes/jobs.ts
INDUSTRY_ALIASES: dict[str, list[str]] = {
    "Công nghệ thông tin": ["công nghệ thông tin", "technology", "information technology", "it", "cntt", "software", "phần mềm"],
    "Thương mại điện tử": ["thương mại điện tử", "e-commerce", "ecommerce", "e commerce"],
    "Fintech": ["fintech", "tài chính công nghệ"],
}

# Điểm trung tính khi tin không ghi lương: không thưởng cũng không phạt nặng
NEUTRAL_SALARY = 0.5


def _plain(text: str) -> str:
    text = unicodedata.normalize("NFD", (text or "").lower().replace("đ", "d"))
    return "".join(c for c in text if unicodedata.category(c) != "Mn").strip()


def _word_in(needle: str, haystack: str) -> bool:
    """needle xuất hiện như một từ riêng trong haystack (tránh 'it' khớp trong 'city')."""
    return re.search(rf"(?<!\w){re.escape(needle)}(?!\w)", haystack) is not None


def canonical_city(text: str) -> str | None:
    """Tên thành phố chuẩn trong text, hoặc None nếu không nhận ra."""
    plain = _plain(text)
    for city, aliases in CITY_ALIASES.items():
        if any(_word_in(_plain(a), plain) for a in aliases):
            return city
    return None


def canonical_industry(text: str) -> str:
    plain = _plain(text)
    for name, aliases in INDUSTRY_ALIASES.items():
        if plain in {_plain(a) for a in aliases}:
            return name
    return (text or "").strip()


def infer_city_from_cv(cv_text: str) -> str | None:
    """Thành phố xuất hiện nhiều nhất trong CV (thường là địa chỉ), None nếu không có."""
    plain = _plain(cv_text)
    counts = Counter()
    for city, aliases in CITY_ALIASES.items():
        counts[city] = sum(len(re.findall(rf"(?<!\w){re.escape(_plain(a))}(?!\w)", plain)) for a in aliases)
    city, n = counts.most_common(1)[0]
    return city if n > 0 else None


def infer_industry_from_jobs(jobs: list[dict], sample: int = 10) -> str | None:
    """Ngành phổ biến nhất trong các tin sát CV nhất (đã xếp theo cosine), None nếu không có."""
    names = [canonical_industry(j["industry"]) for j in jobs[:sample] if (j.get("industry") or "").strip()]
    return Counter(names).most_common(1)[0][0] if names else None


def resolve_preferences(stored: dict | None, cv_text: str, candidates: list[dict]) -> dict:
    """
    Gộp sở thích đã lưu với giá trị suy ra từ CV. Kết quả:
      { locations, industries, salary_min, weights{content,location,salary,industry},
        sources{location,industry,salary}: 'user' | 'cv' | None }
    """
    stored = stored or {}
    weights = {
        "content": stored.get("w_content", DEFAULT_WEIGHTS["content"]),
        "location": stored.get("w_location", DEFAULT_WEIGHTS["location"]),
        "salary": stored.get("w_salary", DEFAULT_WEIGHTS["salary"]),
        "industry": stored.get("w_industry", DEFAULT_WEIGHTS["industry"]),
    }
    sources: dict[str, str | None] = {"location": None, "industry": None, "salary": None}

    locations = list(stored.get("locations") or [])
    if locations:
        sources["location"] = "user"
    else:
        city = infer_city_from_cv(cv_text)
        if city:
            locations, sources["location"] = [city], "cv"

    industries = list(stored.get("industries") or [])
    if industries:
        sources["industry"] = "user"
    else:
        industry = infer_industry_from_jobs(candidates)
        if industry:
            industries, sources["industry"] = [industry], "cv"

    salary_min = stored.get("salary_min")
    if salary_min:
        sources["salary"] = "user"

    return {
        "locations": locations,
        "industries": industries,
        "salary_min": salary_min or None,
        "weights": weights,
        "sources": sources,
    }


def location_score(job_location: str, locations: list[str]) -> float:
    text = _plain(job_location)
    for loc in locations:
        aliases = CITY_ALIASES.get(loc, [loc])
        if any(_word_in(_plain(a), text) for a in aliases):
            return 1.0
    return 0.0


def industry_score(job_industry: str | None, industries: list[str]) -> float:
    if not (job_industry or "").strip():
        return 0.0
    job_name = _plain(canonical_industry(job_industry))
    return 1.0 if any(_plain(canonical_industry(i)) == job_name for i in industries) else 0.0


def salary_score(job: dict, salary_min: int) -> float:
    """1 nếu mức lương cao nhất của tin đạt mong muốn; thấp hơn thì giảm tỉ lệ. Không ghi lương → trung tính."""
    if (job.get("salary_currency") or "VND") != "VND":
        return NEUTRAL_SALARY
    top = job.get("salary_max") or job.get("salary_min")
    if not top:
        return NEUTRAL_SALARY
    return min(1.0, top / salary_min)


def blend(content: float, job: dict, prefs: dict) -> tuple[float, dict]:
    """
    Trộn điểm nội dung (0–1) với các tiêu chí đang bật.
    Trả về (điểm 0–1, chi tiết từng tiêu chí để hiển thị).
    """
    w = prefs["weights"]
    parts = {"content": content}
    if prefs["locations"]:
        parts["location"] = location_score(job.get("location") or "", prefs["locations"])
    if prefs["salary_min"]:
        parts["salary"] = salary_score(job, prefs["salary_min"])
    if prefs["industries"]:
        parts["industry"] = industry_score(job.get("industry"), prefs["industries"])

    total_w = sum(w[k] for k in parts)
    if total_w <= 0:
        return content, parts
    return sum(w[k] * s for k, s in parts.items()) / total_w, parts
