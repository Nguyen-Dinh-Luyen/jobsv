"""
evaluation/evaluate.py — Đánh giá Matching Score bằng CV thật được chấm tay

Chạy từ thư mục jobsv-ml:
  python evaluation/evaluate.py prepare   # đọc CV trong evaluation/cvs/, tạo phiếu chấm
  python evaluation/evaluate.py report    # đọc phiếu đã chấm, tính chỉ số, viết báo cáo

Chỉ ĐỌC database. CV được xử lý ngay trên máy, không ghi vào database.
"""
import argparse
import csv
import os
import random
import statistics
import sys
from datetime import date
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DIR = ML_ROOT / "evaluation"

# Mỗi CV lấy: 10 tin đứng đầu + 5 tin ngẫu nhiên hạng 11–50 + 5 tin ngẫu nhiên từ hạng 51 trở đi.
# Phải có cả tin điểm thấp thì mới biết điểm có phân biệt được tốt / xấu hay không.
TOP_N, MID_N, LOW_N, MID_END = 10, 5, 5, 50
SEED = 42

LABEL_COLUMNS = ["cv", "file_cv", "job_id", "cham_diem", "tieu_de", "cong_ty", "dia_diem", "ky_nang", "yeu_cau"]
SCORE_COLUMNS = ["cv", "job_id", "rank", "cosine", "matching_score", "model", "total_jobs"]


def write_csv(path: Path, columns: list[str], rows: list[dict]) -> None:
    # utf-8-sig để Excel hiển thị đúng tiếng Việt
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=columns)
        writer.writeheader()
        writer.writerows(rows)


def read_csv(path: Path) -> list[dict]:
    with open(path, newline="", encoding="utf-8-sig") as f:
        first_line = f.readline()
        f.seek(0)
        # Excel có thể lưu lại bằng dấu ';' tùy cài đặt vùng của máy
        delimiter = ";" if first_line.count(";") > first_line.count(",") else ","
        return list(csv.DictReader(f, delimiter=delimiter))


def excel_safe(text: str) -> str:
    """Ô bắt đầu bằng = + - @ bị Excel hiểu là công thức."""
    return "'" + text if text.startswith(("=", "+", "-", "@")) else text


# ── Bước 1: tạo phiếu chấm ───────────────────────────────────────────────────

def prepare(work_dir: Path, force: bool) -> None:
    labels_path = work_dir / "phieu_cham.csv"
    if labels_path.exists() and not force:
        sys.exit(f"Đã có {labels_path}. Thêm --force nếu muốn tạo lại (điểm đã chấm sẽ mất).")

    cv_dir = work_dir / "cvs"
    cv_dir.mkdir(parents=True, exist_ok=True)
    files = sorted(p for p in cv_dir.iterdir() if p.suffix.lower() in {".pdf", ".docx"})
    if not files:
        sys.exit(f"Chưa có CV nào. Hãy chép file PDF/DOCX vào: {cv_dir}")

    from app.config import settings
    from app.database import find_similar_jobs
    from app.models.embedding import embed_cv
    from app.services.cv_parser import parse_cv
    from app.services.recommender import CANDIDATE_POOL, normalize_tags, rank_jobs, to_match_percent
    from app.services.level import is_experienced_cv
    from app.services.skills import extract_skills

    rng = random.Random(SEED)
    labels, scores = [], []

    for path in files:
        try:
            text = parse_cv(path)
            if not text.strip():
                raise ValueError("không đọc được chữ (CV dạng ảnh scan?)")
        except Exception as e:
            print(f"  Bỏ qua {path.name}: {e}")
            continue

        # Xếp hạng toàn bộ tin còn mở, giống hệt cách trang web gợi ý
        by_cosine = find_similar_jobs(embed_cv(text), top_k=100_000)
        cv_skills = extract_skills(text)
        ranked = rank_jobs(cv_skills, by_cosine[:CANDIDATE_POOL], is_experienced_cv(text))
        # Tin ngoài nhóm ứng viên không được web xếp lại nên giữ nguyên thứ tự và điểm cosine
        ranked += [{**j, "final_score": float(j["similarity_score"])} for j in by_cosine[CANDIDATE_POOL:]]
        indexed = list(enumerate(ranked, start=1))
        top, mid, low = indexed[:TOP_N], indexed[TOP_N:MID_END], indexed[MID_END:]
        pool = top + rng.sample(mid, min(MID_N, len(mid))) + rng.sample(low, min(LOW_N, len(low)))
        # Xáo trộn và không ghi điểm vào phiếu để người chấm không bị ảnh hưởng
        rng.shuffle(pool)

        cv_id = f"CV-{len({r['cv'] for r in labels}) + 1:02d}"
        for rank, job in pool:
            cosine = float(job["similarity_score"])
            requirements = job.get("requirements") or job.get("description") or ""
            labels.append({
                "cv": cv_id,
                "file_cv": excel_safe(path.name),
                "job_id": str(job["id"]),
                "cham_diem": "",
                "tieu_de": excel_safe(job["title"]),
                "cong_ty": excel_safe(job.get("company_name") or ""),
                "dia_diem": excel_safe(job.get("location") or ""),
                "ky_nang": excel_safe(", ".join(normalize_tags(job.get("tags")))),
                "yeu_cau": excel_safe(" ".join(requirements.split())[:600]),
            })
            scores.append({
                "cv": cv_id,
                "job_id": str(job["id"]),
                "rank": rank,
                "cosine": round(cosine, 4),
                "matching_score": to_match_percent(job["final_score"]),
                "model": settings.embedding_model.split("/")[-1],
                "total_jobs": len(ranked),
            })
        print(f"  {cv_id} = {path.name}: {len(pool)} tin cần chấm")

    if not labels:
        sys.exit("Không đọc được CV nào.")

    write_csv(labels_path, LABEL_COLUMNS, labels)
    write_csv(work_dir / "diem_mo_hinh.csv", SCORE_COLUMNS, scores)
    print(f"\nĐã tạo phiếu chấm: {labels_path} ({len(labels)} dòng)")
    print("Điền cột cham_diem: 2 = rất phù hợp, 1 = phù hợp một phần, 0 = không phù hợp.")


# ── Bước 2: tính chỉ số và viết báo cáo ──────────────────────────────────────

def auc(positives: list[float], negatives: list[float]) -> float | None:
    """Xác suất một tin phù hợp được điểm cao hơn một tin không phù hợp."""
    if not positives or not negatives:
        return None
    wins = sum((p > n) + 0.5 * (p == n) for p in positives for n in negatives)
    return wins / (len(positives) * len(negatives))


def ndcg_at_k(rows: list[dict], k: int) -> float | None:
    from math import log2

    def dcg(labels):
        return sum((2 ** rel - 1) / log2(i + 2) for i, rel in enumerate(labels[:k]))

    ideal = dcg(sorted((r["label"] for r in rows), reverse=True))
    if ideal == 0:
        return None
    ordered = [r["label"] for r in sorted(rows, key=lambda r: r["rank"])]
    return dcg(ordered) / ideal


def precision_at_k(rows: list[dict], k: int, min_label: int) -> float | None:
    top = [r for r in rows if r["rank"] <= k]
    # Chỉ tính khi đã chấm đủ k tin đầu
    if len(top) < k:
        return None
    return sum(r["label"] >= min_label for r in top) / k


def mean(values) -> float | None:
    values = [v for v in values if v is not None]
    return statistics.fmean(values) if values else None


def pct(value: float | None) -> str:
    return "—" if value is None else f"{value * 100:.1f}%"


def num(value: float | None, digits: int = 2) -> str:
    return "—" if value is None else f"{value:.{digits}f}"


def load_rated(work_dir: Path) -> tuple[list[dict], int]:
    labels_path, scores_path = work_dir / "phieu_cham.csv", work_dir / "diem_mo_hinh.csv"
    if not labels_path.exists() or not scores_path.exists():
        sys.exit("Chưa có phiếu chấm. Chạy bước 'prepare' trước.")

    scores = {(r["cv"], r["job_id"]): r for r in read_csv(scores_path)}
    rated, skipped = [], 0
    for line, row in enumerate(read_csv(labels_path), start=2):
        value = (row.get("cham_diem") or "").strip()
        if not value:
            skipped += 1
            continue
        if value not in {"0", "1", "2"}:
            sys.exit(f"Dòng {line}: cham_diem phải là 0, 1 hoặc 2 (đang là '{value}').")
        s = scores[(row["cv"], row["job_id"])]
        rated.append({
            "cv": row["cv"],
            "label": int(value),
            "rank": int(s["rank"]),
            "score": float(s["matching_score"]),
            "model": s["model"],
            "total_jobs": int(s["total_jobs"]),
        })
    if not rated:
        sys.exit("Phiếu chấm chưa có điểm nào.")
    return rated, skipped


def report(work_dir: Path, ai_rated: bool = False) -> None:
    from scipy.stats import spearmanr

    rows, skipped = load_rated(work_dir)
    cvs = sorted({r["cv"] for r in rows})

    def spearman(group):
        if len({r["label"] for r in group}) < 2 or len({r["score"] for r in group}) < 2:
            return None
        return float(spearmanr([r["score"] for r in group], [r["label"] for r in group]).statistic)

    per_cv = []
    for cv in cvs:
        group = [r for r in rows if r["cv"] == cv]
        per_cv.append({
            "cv": cv,
            "n": len(group),
            "p5": precision_at_k(group, 5, 1),
            "p10": precision_at_k(group, 10, 1),
            "ndcg": ndcg_at_k(group, 10),
            "rho": spearman(group),
            "auc": auc([r["score"] for r in group if r["label"] >= 1],
                       [r["score"] for r in group if r["label"] == 0]),
        })

    out = [
        "# Đánh giá Matching Score của JobsV",
        "",
        f"Ngày chạy: {date.today():%d/%m/%Y}",
        "",
        "## 1. Cách đánh giá",
        "",
        f"- Mô hình: `{rows[0]['model']}` (dùng sẵn, không huấn luyện thêm).",
        "- Matching Score là độ tương đồng cosine giữa vector CV và vector tin tuyển dụng (cộng điểm trùng kỹ năng, trừ điểm tin cấp cao với người mới, nếu bật), quy đổi sang thang 0–100%.",
        f"- Dữ liệu: {len(cvs)} CV thật, {len(rows)} cặp CV – tin được {'AI (Claude) chấm' if ai_rated else 'chấm tay'}, trên tập {rows[0]['total_jobs']} tin còn mở.",
        f"- Mỗi CV chấm {TOP_N} tin đứng đầu, {MID_N} tin ngẫu nhiên hạng {TOP_N + 1}–{MID_END} và {LOW_N} tin ngẫu nhiên phía sau."
        + ("" if ai_rated else " Người chấm không thấy điểm của mô hình."),
        "- Thang chấm: 2 = rất phù hợp, 1 = phù hợp một phần, 0 = không phù hợp.",
    ]
    if skipped:
        out.append(f"- Còn {skipped} dòng chưa chấm, không tính vào kết quả.")

    out += ["", "## 2. Điểm cao có đúng là phù hợp hơn không?", "",
            "| Mức được chấm | Số cặp | Matching Score trung bình | Trung vị |", "|---|---|---|---|"]
    for label, name in [(2, "Rất phù hợp"), (1, "Phù hợp một phần"), (0, "Không phù hợp")]:
        values = [r["score"] for r in rows if r["label"] == label]
        median = statistics.median(values) if values else None
        out.append(f"| {name} | {len(values)} | {num(mean(values), 1)} | {num(median, 1)} |")

    out += ["", "## 3. Độ tin cậy theo từng mức hiển thị trên web", "",
            "| Matching Score | Số cặp | Phù hợp (điểm 1 hoặc 2) | Rất phù hợp (điểm 2) |", "|---|---|---|---|"]
    for name, low, high in [("Từ 75% trở lên", 75, 101), ("50% đến dưới 75%", 50, 75), ("Dưới 50%", 0, 50)]:
        band = [r for r in rows if low <= r["score"] < high]
        share = lambda m: pct(sum(r["label"] >= m for r in band) / len(band)) if band else "—"
        out.append(f"| {name} | {len(band)} | {share(1)} | {share(2)} |")

    out += ["", "## 4. Chỉ số tổng hợp (trung bình theo CV)", "",
            "| Chỉ số | Giá trị | Ý nghĩa |", "|---|---|---|",
            f"| Precision@5 | {pct(mean(c['p5'] for c in per_cv))} | Tỉ lệ tin phù hợp trong 5 gợi ý đầu |",
            f"| Precision@10 | {pct(mean(c['p10'] for c in per_cv))} | Tỉ lệ tin phù hợp trong 10 gợi ý đầu |",
            f"| nDCG@10 | {num(mean(c['ndcg'] for c in per_cv))} | Tin phù hợp nhất có được xếp lên đầu không (1 là tốt nhất) |",
            f"| Spearman | {num(mean(c['rho'] for c in per_cv))} | Tương quan giữa Matching Score và điểm được chấm (-1 đến 1) |",
            f"| AUC | {num(mean(c['auc'] for c in per_cv))} | Khả năng tin phù hợp được điểm cao hơn tin không phù hợp (0.5 là đoán mò) |",
            "", "## 5. Kết quả từng CV", "",
            "| CV | Số cặp | Precision@5 | Precision@10 | nDCG@10 | Spearman | AUC |", "|---|---|---|---|---|---|---|"]
    for c in per_cv:
        out.append(f"| {c['cv']} | {c['n']} | {pct(c['p5'])} | {pct(c['p10'])} | {num(c['ndcg'])} | {num(c['rho'])} | {num(c['auc'])} |")

    out += ["", "## 6. Hạn chế", "",
            f"- Số CV còn ít ({len(cvs)}), kết quả chỉ mang tính tham khảo.",
            "- Nhãn do AI chấm, chưa được người kiểm tra. AI đã thấy điểm mô hình của các tin đứng đầu trước khi chấm, nên kết quả chỉ là ước lượng sơ bộ."
            if ai_rated else "- Nhãn do người chấm tay nên có phần chủ quan.",
            "- Tin được lấy mẫu theo thứ hạng, không phải ngẫu nhiên hoàn toàn. Tỉ lệ ở mục 3 và nDCG chỉ đúng trong tập đã chấm.",
            "- Mô hình chỉ đọc 128 token đầu tiên của mỗi văn bản. CV đã được chia đoạn để đọc hết, còn tin tuyển dụng thì chưa.",
            ""]

    report_path = work_dir / "BAO_CAO.md"
    report_path.write_text("\n".join(out), encoding="utf-8")
    print(f"Đã viết báo cáo: {report_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Đánh giá Matching Score")
    parser.add_argument("step", choices=["prepare", "report"])
    parser.add_argument("--dir", type=Path, default=DEFAULT_DIR, help="thư mục chứa cvs/ và kết quả")
    parser.add_argument("--force", action="store_true", help="tạo lại phiếu chấm đã có")
    parser.add_argument("--ai", action="store_true", help="ghi trong báo cáo rằng điểm do AI chấm")
    args = parser.parse_args()
    work_dir = args.dir.resolve()

    # app.config đọc .env theo thư mục hiện hành
    os.chdir(ML_ROOT)
    sys.path.insert(0, str(ML_ROOT))
    sys.stdout.reconfigure(encoding="utf-8")

    if args.step == "prepare":
        prepare(work_dir, args.force)
    else:
        report(work_dir, args.ai)


if __name__ == "__main__":
    main()
