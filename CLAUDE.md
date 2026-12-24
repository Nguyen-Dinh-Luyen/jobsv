# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Tổng quan

JobsV là trang tuyển dụng tiếng Việt, gợi ý việc làm từ CV người dùng tải lên bằng độ tương đồng embedding. `d:\projects` không phải git repo. Thư mục này chứa ba dự án độc lập, mỗi dự án có dependency và `.env` riêng:

| Thư mục | Stack | Port |
|---------|-------|------|
| `jobsv/` | React 19 + Vite + TypeScript + Tailwind 3, react-router v7 | 5173 |
| `jobsv-backend/` | Fastify 5 + `pg` + JWT (CommonJS, TypeScript chạy qua `tsx`) | 3001 |
| `jobsv-ml/` | FastAPI + sentence-transformers + psycopg2/pgvector | 8000 |

Backend và ML service **dùng chung một database PostgreSQL có extension pgvector**. Phần lớn chữ trên giao diện, comment và log đều bằng tiếng Việt, hãy giữ nguyên phong cách này.

## Quy tắc của người dùng (từ `jobsv/claude.md`)

- Luôn lập trình frontend bằng React.
- Code xong thì đọc lại các file vừa sửa và kiểm tra lỗi.
- Khi người dùng nêu một vấn đề cần giải đáp, hỏi lại họ 3 câu hỏi trước.

## Lệnh

Chưa có bộ test nào trong cả ba dự án.

**Frontend (`jobsv/`)**
```bash
npm run dev          # Vite dev server
npm run build        # tsc -b && vite build (đây cũng là bước kiểm tra kiểu)
npm run lint         # oxlint (.oxlintrc.json)
npm run test:neon    # kiểm tra end-to-end Neon Postgres, AI Gateway và Realtime, dùng .env
node --env-file=.env scripts/migrate-neon.mjs   # tạo schema trên Neon
```

**Backend (`jobsv-backend/`)**
```bash
# DB local: docker run --name jobsv-postgres -e POSTGRES_PASSWORD=password -e POSTGRES_DB=jobsv_db -p 5432:5432 -d ankane/pgvector
npm run migrate      # chạy src/db/migrate.ts
npm run seed         # tài khoản mẫu: test@example.com / Password123!, admin@jobsv.com / Admin@123
npm run dev          # tsx watch src/server.ts
npm run build        # tsc -> dist/
```

**ML service (`jobsv-ml/`)**: dùng venv trong `.venv/` (Windows).
```bash
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000    # Swagger tại /docs
```

## Kiến trúc

### Luồng CV → gợi ý việc làm (đi qua cả ba service)
1. Frontend gửi `POST /cv/upload` tới backend (multipart, cần JWT). Backend lưu file vào `UPLOAD_DIR`, tạo một dòng trong bảng `cvs` với `status='uploaded'`, rồi **gọi ML service mà không chờ kết quả** (`mlClient.parseAndEmbed` → `POST :8000/cv/parse-and-embed`, gửi kèm file và `cv_id`).
2. ML service trích xuất text (PyMuPDF / python-docx), tạo embedding, rồi ghi `raw_text`, `embedding` và `status='parsed'` **thẳng vào bảng `cvs` dùng chung**. ML service không gọi ngược lại backend.
3. `GET /cv/:id/recommendations` trên backend thử lần lượt ba nguồn:
   1. ML `GET /recommend/{cv_id}`: embed các job còn thiếu `embedding`, rồi tìm kiếm cosine bằng pgvector
   2. kết quả đã cache trong bảng `recommendations`
   3. so khớp từ khóa giữa `parsed_data.skills` và `jobs.tags`, hoặc trả về việc làm nổi bật nếu chưa có kỹ năng

   `meta.model` và `meta.engine` trong response cho biết nguồn nào đã trả lời. Nhánh ML trả về job dạng camelCase với `salary` đã định dạng sẵn. Các nhánh dự phòng trả về dòng DB thô dạng snake_case.

### Số chiều embedding phải khớp
Schema dùng `vector(768)` cho cả `jobs.embedding` và `cvs.embedding`, kèm index ivfflat cosine. `jobsv-ml/app/config.py` mặc định dùng MiniLM, cho ra **384** chiều. File `.env` thật ghi đè bằng `paraphrase-multilingual-mpnet-base-v2` và `EMBEDDING_DIM=768`. Nếu đổi model, phải đổi luôn kiểu cột, rồi embed lại bằng `POST /recommend/embed-jobs` và `POST /cv/{id}/embed`. Chuỗi `model` mà `recommender.py` trả về đang hardcode, không lấy theo config. Model HuggingFace được cache trong `jobsv-ml/models_cache/` và chỉ được load ở request đầu tiên, nên request đó sẽ chậm.

### Hai schema, hai database
Schema của backend nằm trong `jobsv-backend/src/db/migrate.ts`: các chuỗi SQL được đánh số và theo dõi qua bảng `_migrations`, nên **chỉ thêm migration mới vào cuối, không sửa migration cũ**. Frontend có thiết lập Neon riêng: `jobsv/scripts/migrate-neon.mjs` và `neon.ts`. Hai schema này phải tự đồng bộ bằng tay.

### Truy cập dữ liệu ở frontend
- Mọi lời gọi backend đều đi qua `src/services/api.ts`. Base URL là `VITE_API_URL` (mặc định `http://localhost:3001`). JWT được lưu trong localStorage với key `jobsv_token`. Thông báo lỗi lấy từ `body.error`, nếu không có thì lấy `body.message`.
- `jobService.ts` chuyển dòng dữ liệu từ backend (snake_case, `salary_min`/`salary_max`, `tags` dạng chuỗi mảng Postgres) sang kiểu `Job`/`Company` định nghĩa trong `src/data/`. Frontend không truy vấn database trực tiếp.
- `vite.config.ts` có middleware chỉ chạy khi dev tại `/api/neon/health` (component `NeonServiceStatus` dùng endpoint này), và proxy `/api/*` (trừ `/api/neon`) sang :3001. Chỉ biến `VITE_*` được đưa vào bundle phía client; **không thêm `NEON_` hay `DATABASE_` vào `envPrefix`** vì sẽ làm lộ mật khẩu database.
- Trạng thái đăng nhập nằm trong `src/context/AuthContext.tsx`. Trang `/profile` được bảo vệ bằng `ProtectedRoute`.

### Quy ước ở backend
- Mọi response đều có dạng `{ success, data?, error?, meta? }`. Lỗi được định dạng bởi error handler chung trong `server.ts`.
- Bảo vệ route bằng `{ preHandler: [authenticate] }` (`src/middleware/auth.ts`), thêm `requireRole(...)` khi cần kiểm tra quyền. `request.user` chứa `{ userId, role, ... }`.
- Truy cập DB qua các hàm `query` / `queryOne` trong `src/db/pool.ts` với SQL có tham số. Không dùng ORM.
- Cấu hình tập trung ở `src/config/env.ts`. Khi dev, CORS chỉ cho phép `localhost:5173` và `localhost:3000`.

### Tài liệu đã cũ
`jobsv-ml/README.md` liệt kê `models/siamese.py` và `services/embedder.py`, nhưng hai file này chưa tồn tại. Phần embedding nằm trong `app/models/embedding.py`. `jobsv/README.md` chỉ là template mặc định của Vite.
