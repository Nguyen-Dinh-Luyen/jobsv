"""
app/services/cv_parser.py — Trích xuất text từ PDF và DOCX
"""
import logging
import re
import unicodedata
from pathlib import Path

from app.services.ocr import ocr_image_text
from app.services.skills import extract_skills

logger = logging.getLogger(__name__)


def clean_text(text: str) -> str:
    """Làm sạch text: xóa ký tự thừa, chuẩn hóa khoảng trắng."""
    # Xóa ký tự đặc biệt không cần thiết
    text = re.sub(r"\x00", "", text)
    # Chuẩn hóa dấu xuống dòng
    text = re.sub(r"\r\n|\r", "\n", text)
    # Xóa các dòng chỉ có khoảng trắng
    lines = [line.strip() for line in text.split("\n")]
    lines = [l for l in lines if l]
    # Ghép lại
    text = "\n".join(lines)
    # Xóa khoảng trắng thừa
    text = re.sub(r" {2,}", " ", text)
    return text.strip()


def parse_pdf(file_path: Path) -> str:
    """Trích xuất text từ file PDF bằng PyMuPDF."""
    try:
        import fitz  # PyMuPDF

        doc = fitz.open(str(file_path))
        pages_text = []

        for page_num in range(len(doc)):
            page = doc.load_page(page_num)
            text = page.get_text("text")
            # Một số mẫu CV để bảng kỹ năng dưới dạng ảnh, lớp chữ không có
            image_text = ocr_image_text(page)
            if image_text:
                text = f"{text}\n{image_text}"
            if text.strip():
                pages_text.append(text)

        doc.close()
        raw = "\n".join(pages_text)
        return clean_text(raw)

    except ImportError:
        logger.error("PyMuPDF chưa được cài. Chạy: pip install pymupdf")
        raise
    except Exception as e:
        logger.error(f"Lỗi parse PDF {file_path}: {e}")
        raise


def parse_docx(file_path: Path) -> str:
    """Trích xuất text từ file DOCX bằng python-docx."""
    try:
        from docx import Document

        doc = Document(str(file_path))
        paragraphs = []

        for para in doc.paragraphs:
            text = para.text.strip()
            if text:
                paragraphs.append(text)

        # Trích cả nội dung trong bảng
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    text = cell.text.strip()
                    if text:
                        paragraphs.append(text)

        raw = "\n".join(paragraphs)
        return clean_text(raw)

    except ImportError:
        logger.error("python-docx chưa được cài. Chạy: pip install python-docx")
        raise
    except Exception as e:
        logger.error(f"Lỗi parse DOCX {file_path}: {e}")
        raise


def parse_cv(file_path: Path) -> str:
    """
    Tự động nhận diện loại file và parse.
    Hỗ trợ: .pdf, .docx
    (.doc định dạng Word 97-2003 là file nhị phân, python-docx không đọc được.)
    """
    suffix = file_path.suffix.lower()

    if suffix == ".pdf":
        text = parse_pdf(file_path)
    elif suffix == ".docx":
        text = parse_docx(file_path)
    elif suffix == ".doc":
        raise ValueError("File .doc (Word 97-2003) chưa được hỗ trợ. Vui lòng lưu lại dưới dạng .docx hoặc PDF.")
    else:
        raise ValueError(f"Định dạng không hỗ trợ: {suffix}. Chỉ hỗ trợ PDF và DOCX.")

    if not text or len(text.strip()) < 50:
        raise ValueError(
            f"Không trích xuất được text từ file (chỉ có {len(text.strip())} ký tự). "
            "File có thể là ảnh scan hoặc bị bảo vệ."
        )

    logger.info(f"✅ Parse CV thành công: {file_path.name} → {len(text)} ký tự")
    return text


# Tiêu đề mục trong CV. Chỉ nhận khi cả dòng đúng là tiêu đề, để câu văn có chữ "dự án" không bị tính.
_HEADINGS: dict[str, set[str]] = {
    "education": {"học vấn", "trình độ học vấn", "quá trình học tập", "bằng cấp", "education"},
    "experience": {
        "kinh nghiệm", "kinh nghiệm làm việc", "quá trình làm việc", "lịch sử làm việc",
        "dự án", "dự án cá nhân", "dự án tham gia", "dự án đã thực hiện",
        "experience", "work experience", "employment history", "projects", "personal projects",
    },
    # Các mục khác: không lấy nội dung, chỉ dùng để biết mục phía trên đã kết thúc
    "other": {
        "kỹ năng", "kỹ năng chuyên môn", "skills", "technical skills", "mục tiêu", "mục tiêu nghề nghiệp",
        "objective", "career objective", "summary", "profile", "about me", "giới thiệu", "giới thiệu bản thân",
        "chứng chỉ", "certificates", "certifications", "giải thưởng", "danh hiệu và giải thưởng", "awards",
        "hoạt động", "hoạt động ngoại khóa", "activities", "sở thích", "interests", "hobbies",
        "thông tin cá nhân", "liên hệ", "thông tin liên hệ", "contact", "ngoại ngữ", "languages",
        "người tham chiếu", "người giới thiệu", "references", "thông tin thêm",
    },
}

MAX_SECTION_LINES = 12


def extract_cv_sections(text: str) -> dict[str, list[str]]:
    """
    Lấy các dòng thuộc mục Học vấn và Kinh nghiệm/Dự án, dựa vào dòng tiêu đề.
    CV không có tiêu đề rõ ràng thì trả về danh sách rỗng.
    """
    sections: dict[str, list[str]] = {"education": [], "experience": []}
    current = None

    for line in unicodedata.normalize("NFC", text or "").split("\n"):
        heading = line.strip(" :•-–|").lower()
        found = next((key for key, names in _HEADINGS.items() if heading in names), None)
        if found:
            current = found
        elif current in sections and len(sections[current]) < MAX_SECTION_LINES and line.strip():
            sections[current].append(line.strip())

    return sections


def build_profile(text: str) -> dict:
    """Thông tin hồ sơ lưu vào cvs.parsed_data: trang Hồ sơ và trang Gợi ý đọc từ đây."""
    return {"skills": extract_skills(text), **extract_cv_sections(text)}

