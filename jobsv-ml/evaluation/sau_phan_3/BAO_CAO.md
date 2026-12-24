# Đánh giá Matching Score của JobsV

Ngày chạy: 10/12/2026

## 1. Cách đánh giá

- Mô hình: `paraphrase-multilingual-mpnet-base-v2` (dùng sẵn, không huấn luyện thêm).
- Matching Score là độ tương đồng cosine giữa vector CV và vector tin tuyển dụng (cộng điểm trùng kỹ năng, trừ điểm tin cấp cao với người mới, nếu bật), quy đổi sang thang 0–100%.
- Dữ liệu: 3 CV thật, 60 cặp CV – tin được AI (Claude) chấm, trên tập 602 tin còn mở.
- Mỗi CV chấm 10 tin đứng đầu, 5 tin ngẫu nhiên hạng 11–50 và 5 tin ngẫu nhiên phía sau.
- Thang chấm: 2 = rất phù hợp, 1 = phù hợp một phần, 0 = không phù hợp.

## 2. Điểm cao có đúng là phù hợp hơn không?

| Mức được chấm | Số cặp | Matching Score trung bình | Trung vị |
|---|---|---|---|
| Rất phù hợp | 2 | 62.0 | 62.0 |
| Phù hợp một phần | 20 | 69.2 | 73.0 |
| Không phù hợp | 38 | 35.0 | 35.9 |

## 3. Độ tin cậy theo từng mức hiển thị trên web

| Matching Score | Số cặp | Phù hợp (điểm 1 hoặc 2) | Rất phù hợp (điểm 2) |
|---|---|---|---|
| Từ 75% trở lên | 10 | 100.0% | 10.0% |
| 50% đến dưới 75% | 13 | 61.5% | 0.0% |
| Dưới 50% | 37 | 10.8% | 2.7% |

## 4. Chỉ số tổng hợp (trung bình theo CV)

| Chỉ số | Giá trị | Ý nghĩa |
|---|---|---|
| Precision@5 | 66.7% | Tỉ lệ tin phù hợp trong 5 gợi ý đầu |
| Precision@10 | 56.7% | Tỉ lệ tin phù hợp trong 10 gợi ý đầu |
| nDCG@10 | 0.78 | Tin phù hợp nhất có được xếp lên đầu không (1 là tốt nhất) |
| Spearman | 0.59 | Tương quan giữa Matching Score và điểm được chấm (-1 đến 1) |
| AUC | 0.92 | Khả năng tin phù hợp được điểm cao hơn tin không phù hợp (0.5 là đoán mò) |

## 5. Kết quả từng CV

| CV | Số cặp | Precision@5 | Precision@10 | nDCG@10 | Spearman | AUC |
|---|---|---|---|---|---|---|
| CV-01 | 20 | 60.0% | 40.0% | 0.60 | 0.54 | 0.89 |
| CV-02 | 20 | 100.0% | 100.0% | 0.83 | 0.76 | 1.00 |
| CV-03 | 20 | 40.0% | 30.0% | 0.91 | 0.47 | 0.88 |

## 6. Hạn chế

- Số CV còn ít (3), kết quả chỉ mang tính tham khảo.
- Nhãn do AI chấm, chưa được người kiểm tra. AI đã thấy điểm mô hình của các tin đứng đầu trước khi chấm, nên kết quả chỉ là ước lượng sơ bộ.
- Tin được lấy mẫu theo thứ hạng, không phải ngẫu nhiên hoàn toàn. Tỉ lệ ở mục 3 và nDCG chỉ đúng trong tập đã chấm.
- Mô hình chỉ đọc 128 token đầu tiên của mỗi văn bản. CV đã được chia đoạn để đọc hết, còn tin tuyển dụng thì chưa.
