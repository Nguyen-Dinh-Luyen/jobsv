# Đánh giá Matching Score

Kiểm tra xem % phù hợp mà JobsV hiển thị có khớp với đánh giá của con người không.

## Các bước

1. Chép CV thật (PDF hoặc DOCX) vào `evaluation/cvs/`. Nên có từ 10 CV, thuộc nhiều ngành khác nhau.
2. Tạo phiếu chấm (chạy từ thư mục `jobsv-ml`):

   ```
   .venv\Scripts\python.exe evaluation\evaluate.py prepare
   ```

3. Mở `evaluation/phieu_cham.csv` bằng Excel, điền cột `cham_diem` cho từng dòng:

   | Điểm | Nghĩa | Ví dụ với CV lập trình React |
   |---|---|---|
   | 2 | Rất phù hợp, nên ứng tuyển | Tuyển React Developer mới ra trường |
   | 1 | Phù hợp một phần | Tuyển Backend Java, có dùng chút JavaScript |
   | 0 | Không phù hợp | Tuyển kế toán |

   Lưu lại, giữ định dạng CSV UTF-8.

4. Tạo báo cáo:

   ```
   .venv\Scripts\python.exe evaluation\evaluate.py report
   ```

   Kết quả nằm trong `evaluation/BAO_CAO.md`.

## Lưu ý

- CV chứa thông tin cá nhân. Hãy xin phép chủ CV và không đưa `cvs/` hay `phieu_cham.csv` lên mạng.
- Script chỉ đọc database, không lưu CV vào đó.
- Không sửa `diem_mo_hinh.csv`, và đừng mở nó trước khi chấm xong để tránh bị ảnh hưởng bởi điểm của máy.
