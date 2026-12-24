# Báo cáo kiểm thử

Cập nhật lần cuối: 2026-12-01

## 1. Tóm tắt

| Hạng mục | Công cụ | Kết quả |
|---|---|---|
| Kiểm thử tự động backend | Vitest 5 + `fastify.inject` | **70/70 đạt**, 5 file, khoảng 1–6 giây |
| Kiểm tra kiểu backend | `npx tsc --noEmit` | Không có lỗi |
| Build và kiểm tra kiểu frontend | `npm run build` (`tsc -b && vite build`) | Thành công |
| Lint frontend | `npm run lint` (oxlint) | Không có lỗi, chỉ có cảnh báo `set-state-in-effect` (cũng có ở các trang cũ) |

Chạy lại kiểm thử backend:

```bash
cd jobsv-backend
npm test            # chạy một lần
npm run test:watch  # chạy lại khi sửa code
```

## 2. Cách kiểm thử

- Mỗi test dựng một ứng dụng Fastify thu nhỏ (`tests/helpers/app.ts`) với JWT thật, các route thật và error handler giống `server.ts`, rồi gọi API bằng `app.inject()`.
- Tầng cơ sở dữ liệu (`src/db/pool`) và ML client (`src/services/mlClient`) được **mock**, nên test **không cần PostgreSQL hay ML service** và chạy nhanh.
- Hệ quả: test kiểm tra logic route (phân quyền, validation, thứ tự gọi DB, tham số truyền vào SQL), **không** kiểm tra câu SQL có chạy đúng trên PostgreSQL thật.

## 3. Chi tiết theo file

### `tests/ownership.test.ts` (6 test): quyền sở hữu
- Admin luôn được phép và không truy vấn DB.
- Employer là chủ công ty thì được phép, không phải chủ thì bị từ chối.
- `checkJobAccess` trả đúng `not_found`, `forbidden`, `ok`.

### `tests/auth.test.ts` (17 test): xác thực
- **Đăng ký:** mặc định vai trò `jobseeker`, email chuyển về chữ thường; cho phép `employer`; từ chối tự đăng ký `admin`; trùng email trả 409; mật khẩu dưới 8 ký tự, email sai định dạng, tên quá ngắn trả 400.
- **Đăng nhập:** đúng thì trả token và không lộ `password_hash`; sai mật khẩu và email không tồn tại cùng trả 401 với cùng một thông báo.
- **Đổi mật khẩu:** mật khẩu mới dưới 8 ký tự trả 400 và không chạm DB; thiếu mật khẩu hiện tại trả 400; sai mật khẩu hiện tại trả 400; đổi thành công thì lưu hash bcrypt chứ không lưu mật khẩu thô.
- **`/auth/me`:** thiếu token và token giả trả 401; token hợp lệ trả thông tin người dùng.

### `tests/jobs.test.ts` (22 test): việc làm
- **Danh sách:** trả đúng `total`, `page`, `totalPages`; giới hạn `limit` tối đa 50; từ khóa tìm kiếm truyền dưới dạng tham số (chuỗi `'; DROP TABLE jobs;--` không xuất hiện trong câu SQL); chỉ lấy tin `is_active`; `sortBy` không hợp lệ thì dùng thứ tự mới nhất.
- **Chi tiết:** tin không tồn tại trả 404.
- **Đăng tin:** không đăng nhập 401; ứng viên 403; employer đăng cho công ty khác 403; chủ công ty 201; admin 201; dữ liệu sai (type, cấp bậc, tiêu đề ngắn, lương âm) trả 400.
- **Embed ML:** tin mới và tin vừa sửa được gửi sang ML service; đăng tin vẫn thành công khi ML lỗi; bị từ chối quyền thì không gọi ML.
- **Sửa và gỡ tin:** không phải chủ tin trả 403 và không ghi DB; chủ tin sửa và gỡ (soft delete) được; tin không tồn tại trả 404.

### `tests/employer.test.ts` (17 test): nhà tuyển dụng
- Phân quyền `/employer/*`: chưa đăng nhập 401, ứng viên 403.
- **Công ty:** `GET` trả `null` khi chưa có; `PUT` lần đầu tạo công ty gắn `owner_id` là người dùng hiện tại (201); `PUT` khi đã có thì cập nhật đúng công ty đó; thiếu tên, tên ngắn, năm thành lập không hợp lệ trả 400.
- **Danh sách ứng viên:** id không phải UUID trả 400; tin của công ty khác trả 403 và không đọc ứng viên; chủ tin nhận được danh sách.
- **Đổi trạng thái đơn:** trạng thái lạ hoặc `withdrawn` trả 400; đơn không tồn tại 404; đơn của công ty khác 403; đơn ứng viên đã rút không đổi được; chủ tin đổi thành công.

### `tests/users.test.ts` (8 test): ứng viên
- **Ứng tuyển:** cần đăng nhập; tin không tồn tại 404; tin tham khảo (`dataset`) bị chặn 400; ứng tuyển trùng 409; thành công 201 và dùng user lấy từ JWT, không lấy từ body.
- **Tin đã lưu:** cần đăng nhập, chỉ truy vấn theo user trong JWT.
- **`/users/all`:** ứng viên và employer đều 403, chỉ admin xem được.

## 4. Lỗi phát hiện trong quá trình viết test

| Vấn đề | Trạng thái |
|---|---|
| `PUT /auth/change-password` không kiểm tra độ dài mật khẩu mới | Đã sửa, có test |
| `PUT` và `DELETE /jobs/:id` cho phép employer bất kỳ sửa hoặc xóa tin của công ty khác | Đã sửa, có test |
| `POST /companies` cho phép employer tạo công ty không giới hạn | Đã sửa (chỉ admin), nhà tuyển dụng dùng `PUT /employer/company` |

## 5. Chưa kiểm thử

- Upload CV, parse CV và gợi ý việc làm (`routes/cv.ts`, `mlClient`): cần giả lập multipart và ML service.
- ML service (Python): parse CV, embedding, recommender.
- Frontend: chưa có test tự động. Các trang mới mới được build và lint, **chưa chạy thủ công trên trình duyệt cùng backend thật**.
- Migration 011 (`companies.owner_id`) và seed tài khoản employer chưa được chạy lên cơ sở dữ liệu thật trong phiên làm việc này.
- Câu SQL chưa được kiểm tra trên PostgreSQL thật (xem mục 2).
