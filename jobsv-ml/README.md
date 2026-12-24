# jobsv-ml — ML Service cho JobsV

Service FastAPI phân tích CV (PDF/DOCX), tạo vector embedding và gợi ý việc làm bằng tìm kiếm cosine trên pgvector.

Service này **dùng chung database PostgreSQL với `jobsv-backend`**. Nó ghi trực tiếp vào bảng `cvs` / `jobs` và không gọi ngược lại backend.

## Luồng xử lý

```text
Frontend ──POST /cv/upload──▶ jobsv-backend (:3001)
                                 │  lưu file, tạo dòng cvs (status='uploaded')
                                 │  gọi ML (không chờ kết quả)
                                 ▼
                         jobsv-ml (:8000)  POST /cv/parse-and-embed
                                 │  status='parsing' → parse text → embedding
                                 │  ghi raw_text + embedding, status='parsed'
                                 │  (lỗi → status='error')
                                 ▼
                         PostgreSQL + pgvector (dùng chung)

Frontend ──GET /cv/:id/recommendations──▶ jobsv-backend ──▶ jobsv-ml GET /recommend/{cv_id}
                                          (nếu ML lỗi: dùng cache bảng recommendations
                                           hoặc so khớp từ khóa)
```

## Cấu trúc thư mục

```text
jobsv-ml/
├── app/
│   ├── main.py              ← FastAPI entry point, CORS, lifespan
│   ├── config.py            ← Settings đọc từ .env (pydantic-settings)
│   ├── database.py          ← Kết nối PostgreSQL + pgvector, các câu truy vấn
│   ├── models/
│   │   └── embedding.py     ← Wrapper SentenceTransformer: embed_text / embed_cv / embed_job
│   ├── services/
│   │   ├── cv_parser.py     ← Trích xuất text từ PDF (PyMuPDF) và DOCX (python-docx)
│   │   └── recommender.py   ← Ghép CV với jobs bằng cosine similarity
│   └── routes/
│       ├── health.py        ← GET /health
│       ├── cv.py            ← /cv/*
│       └── recommend.py     ← /recommend/*
├── uploads/                 ← File CV tạm (xóa ngay sau khi parse)
├── models_cache/            ← Cache model HuggingFace
├── requirements.txt
└── .env
```

## Cài đặt

Yêu cầu: Python 3.10 trở lên và PostgreSQL có extension pgvector. Schema do `jobsv-backend` tạo (`npm run migrate`).

```bash
cd jobsv-ml
python -m venv .venv
.venv\Scripts\activate          # Windows  (Linux/macOS: source .venv/bin/activate)
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Swagger UI ở http://localhost:8000/docs.

Request đầu tiên cần đến model sẽ tải model về `models_cache/` (khoảng 280 MB với mpnet), nên có thể mất vài phút. Muốn tải model ngay khi khởi động thì bỏ comment `_get_model()` trong `app/main.py`.

## Biến môi trường (`.env`)

| Biến | Mặc định | Ghi chú |
|------|----------|---------|
| `DATABASE_URL` | *(trống)* | Cùng database với `jobsv-backend` |
| `PORT` | `8000` | Chỉ để hiển thị trong log; port thật do `uvicorn --port` quyết định |
| `DEBUG` | `true` | `true` thì log ở mức DEBUG |
| `EMBEDDING_MODEL` | `sentence-transformers/paraphrase-multilingual-mpnet-base-v2` | |
| `EMBEDDING_DIM` | `768` | **Phải khớp với kiểu cột `vector(N)` trong DB** |
| `PRELOAD_MODEL` | `true` | Tải model ở thread nền ngay khi khởi động |
| `UPLOAD_DIR` | `uploads` | |
| `MODEL_CACHE_DIR` | `models_cache` | |
| `CORS_ORIGINS` | `["http://localhost:5173","http://localhost:3001"]` | Viết dạng JSON |

### Đổi model embedding

Schema hiện tại dùng `vector(768)` cho cả `jobs.embedding` và `cvs.embedding`. Nếu model và `EMBEDDING_DIM` lệch nhau, service sẽ báo lỗi rõ ràng ngay khi embed.

| Model | Số chiều | Dung lượng |
|-------|----------|-----------|
| `paraphrase-multilingual-MiniLM-L12-v2` | 384 | ~118 MB |
| `paraphrase-multilingual-mpnet-base-v2` *(đang dùng)* | 768 | ~278 MB |
| `vinai/phobert-base` | 768 | ~500 MB (cần pooling riêng, xem Roadmap) |

Các bước đổi model:
1. Sửa `EMBEDDING_MODEL` và `EMBEDDING_DIM` trong `.env`.
2. Nếu số chiều thay đổi, thêm một migration **mới** ở cuối `jobsv-backend/src/db/migrate.ts` để đổi kiểu cột và tạo lại index ivfflat.
3. Embed lại job: `POST /recommend/embed-jobs?force=true`
4. Embed lại từng CV: `POST /cv/{cv_id}/embed`

## API

| Method | Path | Mô tả |
|--------|------|-------|
| GET | `/` | Thông tin service |
| GET | `/health` | Trạng thái DB và model đang cấu hình |
| POST | `/cv/parse-and-embed` | multipart: `file` (PDF/DOCX, tối đa 10 MB) + `cv_id`. Parse, embed rồi cập nhật `cvs` |
| POST | `/cv/{cv_id}/embed` | Embed lại CV từ `raw_text` đã lưu |
| GET | `/cv/{cv_id}/status` | `status`, `has_text`, `has_embedding`, `ready_for_recommendation` |
| GET | `/recommend/{cv_id}?top_k=10` | Top K job phù hợp (1 ≤ top_k ≤ 50). Trước khi tìm, tự embed các job còn thiếu vector |
| POST | `/recommend/embed-jobs?force=false` | Embed các job chưa có vector. Dùng `force=true` để embed lại toàn bộ |
| POST | `/recommend/embed-job/{job_id}` | Embed một job. Body: `{ title, description, requirements, tags, company_name, industry }` |
| GET | `/recommend/jobs/unembedded` | Debug: liệt kê job chưa có vector |

### Trạng thái `cvs.status`

`uploaded` (backend tạo) → `parsing` (ML đang xử lý) → `parsed` (có text và embedding) hoặc `error` (file sai định dạng, quá lớn, là ảnh scan, hoặc lỗi model).

### Response của `/recommend/{cv_id}`

```json
{
  "success": true,
  "cv_id": "…",
  "total": 10,
  "model": "paraphrase-multilingual-mpnet-base-v2",
  "jobs": [
    {
      "id": "…", "title": "…", "company": "…", "companyId": "…",
      "location": "…", "type": "full-time", "salary": "20 triệu - 30 triệu/tháng",
      "tags": ["React"], "isHot": false, "isNew": true,
      "deadline": null, "postedAt": "2026-11-01T00:00:00",
      "similarity_score": 0.7812, "match_percent": 78.1,
      "match_reason": "✅ Phù hợp tốt — nhiều điểm tương đồng"
    }
  ]
}
```

Các trường dùng camelCase và `salary` đã được định dạng sẵn. Kiểu `MLRecommendResponse` trong `jobsv-backend/src/services/mlClient.ts` phải khớp với response này.

## Giới hạn hiện tại

- Chưa hỗ trợ file `.doc` (Word 97-2003). Frontend và backend từ chối ngay lúc upload. Nếu file vẫn tới được ML thì ML đặt `status='error'`.
- Chưa có OCR, nên CV dạng ảnh scan sẽ báo lỗi "không trích xuất được text".
- `parsed_data` (kỹ năng, kinh nghiệm…) chưa được điền. `cv_parser.extract_cv_sections` đã có nhưng chưa được gọi.
- Backend chỉ chờ `/recommend` tối đa 10 giây. Model được tải sẵn ở thread nền khi khởi động (`PRELOAD_MODEL=true`) và DB dùng connection pool. Với Neon, mỗi lần gọi mất khoảng 3 giây. Nếu gọi ngay sau khi khởi động, lúc model chưa tải xong, hoặc khi phải embed nhiều job mới, request vẫn có thể quá thời gian, khi đó backend dùng kết quả dự phòng.
- Sau khi upload, frontend (`cvService.waitUntilProcessed`) chờ CV chuyển sang `parsed` rồi mới gọi gợi ý. Thời gian parse và embed khoảng 5 giây khi model đã tải.

## Roadmap

- **Phase 3a (hiện tại):** SentenceTransformer đa ngôn ngữ, cosine similarity trên pgvector.
- **Phase 3b:** PhoBERT (`vinai/phobert-base`). Cần tách từ tiếng Việt (VnCoreNLP / underthesea) và mean pooling, vì PhoBERT không phải model sentence-transformers.
- **Phase 3c:** Siamese network fine-tune trên các cặp CV và job tiếng Việt.
