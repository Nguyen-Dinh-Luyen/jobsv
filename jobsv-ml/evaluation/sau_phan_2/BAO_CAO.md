# Đánh giá Matching Score của JobsV

Ngày chạy: 10/12/2026

## 1. Cách đánh giá

- Mô hình: `paraphrase-multilingual-mpnet-base-v2` (dùng sẵn, không huấn luyện thêm).
- Matching Score là độ tương đồng cosine giữa vector CV và vector tin tuyển dụng (cộng điểm trùng kỹ năng nếu bật), quy đổi sang thang 0–100%.
- Dữ liệu: 3 CV thật, 60 cặp CV – tin được AI (Claude) chấm, trên tập 602 tin còn mở.
- Mỗi CV chấm 10 tin đứng đầu, 5 tin ngẫu nhiên hạng 11–50 và 5 tin ngẫu nhiên phía sau.
- Thang chấm: 2 = rất phù hợp, 1 = phù hợp một phần, 0 = không phù hợp.

## 2. Điểm cao có đúng là phù hợp hơn không?

| Mức được chấm | Số cặp | Matching Score trung bình | Trung vị |
|---|---|---|---|
| Rất phù hợp | 3 | 66.2 | 74.5 |
| Phù hợp một phần | 17 | 70.1 | 73.0 |
| Không phù hợp | 40 | 39.6 | 41.8 |

## 3. Độ tin cậy theo từng mức hiển thị trên web

| Matching Score | Số cặp | Phù hợp (điểm 1 hoặc 2) | Rất phù hợp (điểm 2) |
|---|---|---|---|
| Từ 75% trở lên | 10 | 90.0% | 10.0% |
| 50% đến dưới 75% | 18 | 44.4% | 5.6% |
| Dưới 50% | 32 | 9.4% | 3.1% |

## 4. Chỉ số tổng hợp (trung bình theo CV)

| Chỉ số | Giá trị | Ý nghĩa |
|---|---|---|
| Precision@5 | 53.3% | Tỉ lệ tin phù hợp trong 5 gợi ý đầu |
| Precision@10 | 50.0% | Tỉ lệ tin phù hợp trong 10 gợi ý đầu |
| nDCG@10 | 0.70 | Tin phù hợp nhất có được xếp lên đầu không (1 là tốt nhất) |
| Spearman | 0.49 | Tương quan giữa Matching Score và điểm được chấm (-1 đến 1) |
| AUC | 0.89 | Khả năng tin phù hợp được điểm cao hơn tin không phù hợp (0.5 là đoán mò) |

## 5. Kết quả từng CV

| CV | Số cặp | Precision@5 | Precision@10 | nDCG@10 | Spearman | AUC |
|---|---|---|---|---|---|---|
| CV-01 | 20 | 40.0% | 40.0% | 0.49 | 0.43 | 0.81 |
| CV-02 | 20 | 80.0% | 90.0% | 0.62 | 0.53 | 0.86 |
| CV-03 | 20 | 40.0% | 20.0% | 1.00 | 0.52 | 1.00 |

## 6. Hạn chế

- Số CV còn ít (3), kết quả chỉ mang tính tham khảo.
- Nhãn do AI chấm, chưa được người kiểm tra. AI đã thấy điểm mô hình của các tin đứng đầu trước khi chấm, nên kết quả chỉ là ước lượng sơ bộ.
- Tin được lấy mẫu theo thứ hạng, không phải ngẫu nhiên hoàn toàn. Tỉ lệ ở mục 3 và nDCG chỉ đúng trong tập đã chấm.
- Mô hình chỉ đọc 128 token đầu tiên của mỗi văn bản. CV đã được chia đoạn để đọc hết, còn tin tuyển dụng thì chưa.
