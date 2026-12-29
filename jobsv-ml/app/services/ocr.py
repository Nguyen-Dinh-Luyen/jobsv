"""
app/services/ocr.py — Đọc chữ nằm trong ảnh của file PDF

Nhiều mẫu CV xuất một phần chữ (hay gặp nhất là bảng kỹ năng) thành ảnh, nên lớp chữ
của PDF thiếu đúng phần quan trọng. Ở đây render trang, tô trắng những chỗ đã đọc được
từ lớp chữ, rồi OCR phần còn lại để không bị lặp nội dung.

Mô hình đi kèm thư viện đọc tốt chữ Latin không dấu (tên công nghệ), còn dấu tiếng Việt
thì kém. Thiếu thư viện thì bỏ qua bước này.
"""
import logging
import threading

logger = logging.getLogger(__name__)

DPI = 200
# CV dài hơn thế này hiếm gặp, chặn để một file nhiều trang ảnh không treo dịch vụ
MAX_PAGES = 4
MIN_CONFIDENCE = 0.6

_engine = None
_engine_lock = threading.Lock()


def _get_engine():
    global _engine
    with _engine_lock:
        if _engine is None:
            from rapidocr_onnxruntime import RapidOCR

            _engine = RapidOCR()
    return _engine


def ocr_image_text(page) -> str:
    """Trả về chữ chỉ có trong ảnh của một trang PDF (pymupdf Page). Lỗi thì trả chuỗi rỗng."""
    if page.number >= MAX_PAGES or not page.get_images():
        return ""
    try:
        import numpy as np
        import pymupdf

        engine = _get_engine()
        scale = DPI / 72
        pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), colorspace=pymupdf.csRGB, alpha=False)
        image = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3).copy()

        # Tô trắng các từ đã có trong lớp chữ
        for word in page.get_text("words"):
            x0, y0, x1, y1 = (int(v * scale) for v in word[:4])
            image[max(y0 - 2, 0) : y1 + 2, max(x0 - 2, 0) : x1 + 2] = 255

        result, _ = engine(image)
        lines = [text for _box, text, score in (result or []) if float(score) >= MIN_CONFIDENCE]
        return "\n".join(lines)
    except ImportError:
        logger.warning("Chưa cài rapidocr-onnxruntime, bỏ qua phần chữ nằm trong ảnh.")
        return ""
    except Exception as e:
        logger.error(f"Lỗi OCR trang {page.number + 1}: {e}")
        return ""
