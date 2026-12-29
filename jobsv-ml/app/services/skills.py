"""
app/services/skills.py — Trích xuất kỹ năng từ văn bản (CV, tin tuyển dụng)

Dùng từ điển kỹ năng có bí danh, so khớp theo ranh giới từ. Cả CV và tin tuyển dụng
đều đi qua cùng một từ điển, nên "ReactJS", "React.js" và "react" luôn ra cùng một kỹ năng "React".
Không dùng tag của tin để suy ra kỹ năng, vì tag phần lớn là tên ngành ("Kinh doanh", "Kế toán").
"""
import re
import unicodedata

# Tên hiển thị -> các cách viết khác (không phân biệt hoa thường)
SKILL_ALIASES: dict[str, list[str]] = {
    # Ngôn ngữ lập trình
    "Java": ["java"],
    "JavaScript": ["javascript", "java script", "js", "es6", "ecmascript"],
    "TypeScript": ["typescript", "ts"],
    "Python": ["python"],
    "C#": ["c#", "c sharp"],
    "C++": ["c++"],
    "PHP": ["php"],
    "Go": ["golang"],
    "Kotlin": ["kotlin"],
    "Swift": ["swift"],
    "Ruby": ["ruby", "ruby on rails"],
    "Dart": ["dart"],
    "SQL": ["sql"],
    # Frontend
    "Front-end": ["front-end", "frontend", "front end"],
    "Back-end": ["back-end", "backend", "back end"],
    "HTML/CSS": ["html", "css", "html5", "css3"],
    "React": ["react", "reactjs", "react.js"],
    "React Native": ["react native"],
    "Vue": ["vue", "vuejs", "vue.js"],
    "Angular": ["angular", "angularjs"],
    "Next.js": ["next.js", "nextjs"],
    "Tailwind CSS": ["tailwind", "tailwindcss"],
    "Bootstrap": ["bootstrap"],
    "jQuery": ["jquery"],
    # Backend / framework
    "Node.js": ["node.js", "nodejs", "node js", "node", "express.js", "expressjs", "nestjs"],
    "Spring Boot": ["spring boot", "springboot", "spring framework", "spring mvc"],
    ".NET": [".net", "dotnet", "asp.net", "net core", ".net core"],
    "Django": ["django"],
    "FastAPI": ["fastapi"],
    "Flask": ["flask"],
    "Laravel": ["laravel"],
    "Flutter": ["flutter"],
    "REST API": ["rest api", "restful", "web api"],
    "GraphQL": ["graphql"],
    "Microservices": ["microservices", "microservice"],
    # CSDN, hạ tầng
    "PostgreSQL": ["postgresql", "postgres"],
    "MySQL": ["mysql", "mariadb"],
    "MongoDB": ["mongodb", "mongo"],
    "Oracle": ["oracle", "pl/sql"],
    "SQL Server": ["sql server", "mssql", "ms sql", "t-sql"],
    "Redis": ["redis"],
    "Elasticsearch": ["elasticsearch"],
    "Kafka": ["kafka"],
    "RabbitMQ": ["rabbitmq"],
    "Docker": ["docker"],
    "Kubernetes": ["kubernetes", "k8s"],
    "AWS": ["aws", "amazon web services"],
    "Azure": ["azure"],
    "Google Cloud": ["gcp", "google cloud"],
    "Linux": ["linux", "ubuntu"],
    "CI/CD": ["ci/cd", "jenkins", "gitlab ci", "github actions"],
    "Git": ["git", "github", "gitlab", "bitbucket"],
    # Dữ liệu, AI
    "Machine Learning": ["machine learning", "học máy"],
    "Deep Learning": ["deep learning", "học sâu"],
    "Data Analysis": ["data analysis", "phân tích dữ liệu", "data analyst"],
    "Power BI": ["power bi", "powerbi"],
    "Tableau": ["tableau"],
    "Pandas": ["pandas"],
    "TensorFlow": ["tensorflow"],
    "PyTorch": ["pytorch"],
    # Kiểm thử, quản lý dự án
    "Kiểm thử phần mềm": ["testing", "kiểm thử", "manual test", "automation test", "selenium", "test case"],
    "Agile/Scrum": ["agile", "scrum", "kanban"],
    "Jira": ["jira"],
    "Quản lý dự án": ["quản lý dự án", "project management", "project manager"],
    # Thiết kế
    "Thiết kế đồ họa": ["thiết kế đồ họa", "thiết kế đồ hoạ", "graphic design", "graphic designer", "thiết kế 2d", "2d artist"],
    "Figma": ["figma"],
    "Photoshop": ["photoshop"],
    "Illustrator": ["illustrator"],
    "UI/UX": ["ui/ux", "ux/ui", "ux design", "ui design", "thiết kế ui"],
    "AutoCAD": ["autocad", "cad"],
    "SketchUp": ["sketchup"],
    "Premiere": ["premiere", "after effects", "dựng video"],
    "Canva": ["canva"],
    # Văn phòng, kế toán, tài chính
    "Excel": ["excel", "ms excel", "google sheets"],
    "Word": ["ms word", "microsoft word"],
    "PowerPoint": ["powerpoint", "power point"],
    "Tin học văn phòng": ["tin học văn phòng", "ms office", "microsoft office"],
    "MISA": ["misa"],
    "SAP": ["sap"],
    "Kế toán tổng hợp": ["kế toán tổng hợp"],
    "Báo cáo tài chính": ["báo cáo tài chính"],
    "Kê khai thuế": ["kê khai thuế", "quyết toán thuế", "báo cáo thuế"],
    "Công nợ": ["công nợ"],
    "Kiểm toán": ["kiểm toán"],
    "Phân tích tài chính": ["phân tích tài chính"],
    # Kinh doanh, marketing, dịch vụ
    "Bán hàng": ["bán hàng", "sales", "tư vấn bán hàng"],
    "Telesale": ["telesale", "telesales", "bán hàng qua điện thoại"],
    "Chăm sóc khách hàng": ["chăm sóc khách hàng", "customer service", "customer care", "cskh"],
    "Đàm phán": ["đàm phán", "thương lượng", "negotiation"],
    "Phát triển thị trường": ["phát triển thị trường", "tìm kiếm khách hàng", "khai thác khách hàng"],
    "B2B": ["b2b"],
    "CRM": ["crm", "salesforce"],
    "Marketing": ["marketing", "marketer"],
    "SEO": ["seo"],
    "Google Ads": ["google ads", "adwords"],
    "Facebook Ads": ["facebook ads", "meta ads", "fb ads"],
    "Digital Marketing": ["digital marketing", "marketing online"],
    "Content": ["content", "viết nội dung", "copywriting", "copywriter", "viết bài"],
    "Email Marketing": ["email marketing"],
    "Social Media": ["social media", "mạng xã hội", "fanpage", "tiktok"],
    "Phân tích thị trường": ["nghiên cứu thị trường", "phân tích thị trường"],
    "Xuất nhập khẩu": ["xuất nhập khẩu", "logistics", "hải quan", "chứng từ xuất nhập khẩu"],
    "Quản lý kho": ["quản lý kho", "thủ kho"],
    "Nhân sự": ["tuyển dụng", "nhân sự", "recruitment", "c&b", "lương thưởng"],
    # Ngoại ngữ
    "Tiếng Anh": ["tiếng anh", "english", "ielts", "toeic", "toefl"],
    "Tiếng Nhật": ["tiếng nhật", "japanese", "jlpt"],
    "Tiếng Hàn": ["tiếng hàn", "korean", "topik"],
    "Tiếng Trung": ["tiếng trung", "chinese", "hsk"],
    # Kỹ năng mềm
    "Giao tiếp": ["giao tiếp", "communication"],
    "Làm việc nhóm": ["làm việc nhóm", "teamwork", "làm việc theo nhóm"],
    "Quản lý đội nhóm": ["quản lý đội nhóm", "quản lý nhóm", "team lead", "leadership", "lãnh đạo"],
    "Thuyết trình": ["thuyết trình", "presentation"],
    "Giải quyết vấn đề": ["giải quyết vấn đề", "problem solving"],
    "Tư duy logic": ["tư duy logic", "tư duy phân tích"],
}


# Có kỹ năng bên trái thì coi như đã có kỹ năng bên phải (kỹ năng cụ thể bao hàm kỹ năng chung)
IMPLIES: dict[str, list[str]] = {
    "Telesale": ["Bán hàng"],
    "React Native": ["React", "JavaScript"],
    "React": ["JavaScript", "Front-end"],
    "Next.js": ["React", "JavaScript", "Front-end"],
    "Vue": ["JavaScript", "Front-end"],
    "Angular": ["JavaScript", "TypeScript", "Front-end"],
    "Node.js": ["JavaScript"],
    "TypeScript": ["JavaScript"],
    "Spring Boot": ["Java"],
    "Django": ["Python"],
    "FastAPI": ["Python"],
    "Flask": ["Python"],
    "Laravel": ["PHP"],
    ".NET": ["C#"],
    "Kế toán tổng hợp": ["Kế toán"],
    "Digital Marketing": ["Social Media", "Marketing"],
}

# Kỹ năng gần như CV nào cũng ghi, không giúp phân biệt ngành nên không được cộng điểm xếp hạng
GENERIC_SKILLS = {
    "Giao tiếp", "Làm việc nhóm", "Quản lý đội nhóm", "Thuyết trình", "Giải quyết vấn đề", "Tư duy logic",
    "Tiếng Anh", "Excel", "Word", "PowerPoint", "Tin học văn phòng",
}


def skill_overlap(cv_skills: list[str], job_skills: list[str]) -> float:
    """
    Mức trùng kỹ năng chuyên môn giữa CV và tin, từ 0 đến 1.
    Chia cho tối thiểu 3 để tin chỉ ghi một kỹ năng không được điểm tối đa quá dễ.
    """
    wanted = expand_skills(job_skills) - GENERIC_SKILLS
    if not wanted:
        return 0.0
    return len(wanted & expand_skills(cv_skills)) / max(3, len(wanted))


def specialized_skills(skills: list[str]) -> set[str]:
    """Kỹ năng chuyên môn (đã mở rộng), bỏ các kỹ năng CV nào cũng ghi."""
    return expand_skills(skills) - GENERIC_SKILLS


def search_pattern(skills: list[str]) -> str | None:
    """Regex PostgreSQL (dùng với ~*) khớp mọi cách viết của các kỹ năng chuyên môn; None nếu không có."""
    aliases = sorted({a for name in specialized_skills(skills) for a in SKILL_ALIASES.get(name, [])})
    if not aliases:
        return None
    body = "|".join(re.sub(r"([.+*?()\[\]{}^$|\\])", r"\\\1", a) for a in aliases)
    return f"(^|[^[:alnum:]#+])({body})($|[^[:alnum:]#+])"


def expand_skills(skills: list[str]) -> set[str]:
    """Thêm các kỹ năng được bao hàm (Spring Boot → Java, Telesale → Bán hàng...)."""
    result = set(skills)
    for s in skills:
        result.update(IMPLIES.get(s, []))
    return result


def _normalize(text: str) -> str:
    """Chuẩn hóa Unicode (NFC) và chữ thường; chữ có dấu dựng sẵn/tổ hợp khác nhau vẫn khớp nhau."""
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", text or "")).lower()


def _build_patterns() -> list[tuple[str, re.Pattern]]:
    patterns = []
    for name, aliases in SKILL_ALIASES.items():
        alts = sorted({_normalize(a) for a in aliases}, key=len, reverse=True)
        body = "|".join(re.escape(a) for a in alts)
        # Không dính vào chữ/số/#/+ ở hai phía: "java" không khớp trong "javascript"; "React/Node" vẫn tách được
        patterns.append((name, re.compile(rf"(?<![\w#+])(?:{body})(?![\w#+])")))
    return patterns


_PATTERNS = _build_patterns()


def extract_skills(*texts: str) -> list[str]:
    """Trả về danh sách kỹ năng (tên hiển thị) tìm thấy trong các đoạn văn bản, giữ thứ tự từ điển."""
    haystack = "\n".join(_normalize(t) for t in texts if t)
    if not haystack.strip():
        return []
    return [name for name, pat in _PATTERNS if pat.search(haystack)]



