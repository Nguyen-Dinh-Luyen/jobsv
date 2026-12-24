import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}

/**
 * Rút gọn danh sách trang: luôn có trang đầu, trang cuối, trang hiện tại và 2 trang kề hai bên.
 * Chỗ bị lược thay bằng 'gap' (hiện dấu …). Ví dụ trang 10/63: 1 … 8 9 10 11 12 … 63
 */
function getPageItems(page: number, totalPages: number): (number | 'gap')[] {
  const wanted = new Set<number>([1, totalPages]);
  for (let i = page - 2; i <= page + 2; i++) {
    if (i >= 1 && i <= totalPages) wanted.add(i);
  }
  const sorted = [...wanted].sort((a, b) => a - b);

  const items: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined) {
      if (p - prev === 2) items.push(prev + 1); // chỉ thiếu đúng 1 trang thì hiện luôn, không dùng …
      else if (p - prev > 2) items.push('gap');
    }
    items.push(p);
  });
  return items;
}

export default function Pagination({ page, totalPages, onChange }: PaginationProps) {
  if (totalPages <= 1) return null;

  const pages = getPageItems(page, totalPages);

  const btn = 'flex h-9 min-w-9 items-center justify-center rounded-md border px-2 text-sm font-medium disabled:opacity-40';

  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      <button
        type="button"
        className={`${btn} border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        aria-label="Trang trước"
      >
        <ChevronLeft size={16} />
      </button>

      {pages.map((p, i) =>
        p === 'gap' ? (
          <span key={`gap-${i}`} className="flex h-9 min-w-6 items-end justify-center pb-1 text-slate-400">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onChange(p)}
            aria-current={p === page ? 'page' : undefined}
            className={`${btn} ${
              p === page ? 'border-primary-600 bg-primary-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {p}
          </button>
        ),
      )}

      <button
        type="button"
        className={`${btn} border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
        aria-label="Trang sau"
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
