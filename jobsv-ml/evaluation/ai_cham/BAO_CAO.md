# Đánh giá Matching Score của JobsV

Ngày chạy: 10/12/2026

## 1. Cách đánh giá

- Mô hình: `paraphrase-multilingual-mpnet-base-v2` (dùng sẵn, không huấn luyện thêm).
- Matching Score là độ tương đồng cosine giữa vector CV và vector tin tuyển dụng, quy đổi sang thang 0–100%.
- Dữ liệu: 3 CV thật, 60 cặp CV – tin được AI (Claude) chấm, trên tập 602 tin còn mở.
- Mỗi CV chấm 10 tin đứng đầu, 5 tin ngẫu nhiên hạng 11–50 và 5 tin ngẫu nhiên phía sau.
- Thang chấm: 2 = rất phù hợp, 1 = phù hợp một phần, 0 = không phù hợp.

## 2. Điểm cao có đúng là phù hợp hơn không?

| Mức được chấm | Số cặp | Matching Score trung bình | Trung vị |
|---|---|---|---|
| Rất phù hợp | 1 | 29.2 | 29.2 |
| Phù hợp một phần | 20 | 47.7 | 51.5 |
| Không phù hợp | 39 | 29.9 | 35.9 |

## 3. Độ tin cậy theo từng mức hiển thị trên web

| Matching Score | Số cặp | Phù hợp (điểm 1 hoặc 2) | Rất phù hợp (điểm 2) |
|---|---|---|---|
| Từ 75% trở lên | 1 | 100.0% | 0.0% |
| 50% đến dưới 75% | 12 | 75.0% | 0.0% |
| Dưới 50% | 47 | 23.4% | 2.1% |

## 4. Chỉ số tổng hợp (trung bình theo CV)

| Chỉ số | Giá trị | Ý nghĩa |
|---|---|---|
| Precision@5 | 40.0% | Tỉ lệ tin phù hợp trong 5 gợi ý đầu |
| Precision@10 | 36.7% | Tỉ lệ tin phù hợp trong 10 gợi ý đầu |
| nDCG@10 | 0.51 | Tin phù hợp nhất có được xếp lên đầu không (1 là tốt nhất) |
| Spearman | 0.15 | Tương quan giữa Matching Score và điểm chấm tay (-1 đến 1) |
| AUC | 0.62 | Khả năng tin phù hợp được điểm cao hơn tin không phù hợp (0.5 là đoán mò) |

## 5. Kết quả từng CV

| CV | Số cặp | Precision@5 | Precision@10 | nDCG@10 | Spearman | AUC |
|---|---|---|---|---|---|---|
| CV-01 | 20 | 0.0% | 0.0% | 0.00 | -0.28 | 0.27 |
| CV-02 | 20 | 100.0% | 90.0% | 0.94 | 0.37 | 0.77 |
| CV-03 | 20 | 20.0% | 20.0% | 0.59 | 0.35 | 0.83 |

## 6. Hạn chế

- Số CV còn ít (3), kết quả chỉ mang tính tham khảo.
- Nhãn do AI chấm, chưa được người kiểm tra. AI đã thấy điểm mô hình của các tin đứng đầu trước khi chấm, nên kết quả chỉ là ước lượng sơ bộ.
- Tin được lấy mẫu theo thứ hạng, không phải ngẫu nhiên hoàn toàn. Tỉ lệ ở mục 3 và nDCG chỉ đúng trong tập đã chấm.
- Mô hình chỉ đọc 128 token đầu tiên của mỗi văn bản, nên phần sau của CV và tin tuyển dụng không ảnh hưởng đến điểm.
