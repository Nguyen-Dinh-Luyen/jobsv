# JobsV Backend — README

## Setup

```bash
# 1. Database với Docker
docker run --name jobsv-postgres -e POSTGRES_PASSWORD=password \
  -e POSTGRES_DB=jobsv_db -p 5432:5432 -d ankane/pgvector

# 2. Cấu hình .env
cp .env.example .env
# Sửa DATABASE_URL và JWT_SECRET trong .env

# 3. Run migrations
npm run migrate

# 4. Seed data mẫu  
npm run seed
# → test@example.com / Password123!
# → admin@jobsv.com / Admin@123

# 5. Dev server
npm run dev
# → http://localhost:3001
```

## API Endpoints

| Method | Path | Auth | Mô tả |
|--------|------|------|-------|
| GET | /health | - | Health check |
| POST | /auth/register | - | Đăng ký |
| POST | /auth/login | - | Đăng nhập |
| GET | /auth/me | ✅ | Thông tin user |
| GET | /jobs | - | Danh sách việc làm |
| GET | /jobs/featured | - | Việc làm nổi bật |
| GET | /jobs/:id | - | Chi tiết việc làm |
| POST | /cv/upload | ✅ | Upload CV (PDF/DOCX) |
| GET | /cv | ✅ | Danh sách CV của user |
| GET | /cv/:id/recommendations | ✅ | Gợi ý việc làm từ CV |
| GET | /users/profile | ✅ | Hồ sơ người dùng |
| PUT | /users/profile | ✅ | Cập nhật hồ sơ |
| GET | /users/saved-jobs | ✅ | Việc làm đã lưu |
| POST | /users/saved-jobs/:jobId | ✅ | Lưu việc làm |
| POST | /users/apply/:jobId | ✅ | Ứng tuyển |
| GET | /companies | - | Danh sách công ty |
| GET | /companies/:id | - | Chi tiết công ty |
