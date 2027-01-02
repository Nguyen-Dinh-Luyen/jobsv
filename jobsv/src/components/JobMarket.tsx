import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { jobService, type JobMarket as Market } from '../services/jobService';
import Skeleton from './ui/Skeleton';

const JobMarketChart = lazy(() => import('./JobMarketChart'));

const TOP = 5;

// Nhãn trục ngang phải đủ ngắn để 5 cột không đè chữ nhau trên điện thoại
const SHORT_NAME: Record<string, string> = {
  'Công nghệ thông tin': 'CNTT',
  'Du lịch, nhà hàng, khách sạn': 'Du lịch',
  'Xuất nhập khẩu, kho vận': 'Kho vận',
  'Sản xuất, chất lượng': 'Sản xuất',
  'Biên phiên dịch': 'Phiên dịch',
};

/** Số việc đang mở của các nhóm ngành đứng đầu; bấm vào cột hoặc tên ngành để xem tin */
export default function JobMarket() {
  const [market, setMarket] = useState<Market | null>(null);

  // Chỉ tải thư viện biểu đồ khi người dùng cuộn gần tới
  const [near, setNear] = useState(false);
  const watch = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    jobService
      .getMarket()
      .then(setMarket)
      .catch(() => setMarket(null));
  }, []);

  // Không có dữ liệu thì ẩn cả mục, trang chủ vẫn dùng bình thường
  if (!market || market.fields.length === 0) return null;

  // Nhãn ngắn cho trục ngang; tên đầy đủ nằm ở các nút bên dưới
  const rows = market.fields.slice(0, TOP).map(f => ({ ...f, short: SHORT_NAME[f.name] ?? f.name.split(',')[0] }));

  return (
    <section className="border-b border-slate-200 bg-white" aria-labelledby="market-title">
      <div className="container-page py-8">
        <h2 id="market-title" className="section-title">Ngành nào đang hot?</h2>
        <p className="mt-3 text-sm text-slate-600">
          {market.total.toLocaleString('vi-VN')} việc đang mở trên JobsV. Nhiều nhất là{' '}
          <strong className="text-slate-900">{market.fields[0].name}</strong>. Bấm vào cột để xem việc.
        </p>

        <div ref={watch} className="mt-4 h-72 max-w-3xl">
          {near ? (
            <Suspense fallback={<Skeleton className="h-72 w-full" />}>
              <JobMarketChart rows={rows} />
            </Suspense>
          ) : (
            <Skeleton className="h-72 w-full" />
          )}
        </div>

        {/* Bản chữ của biểu đồ: đủ tên ngành, dùng được bằng bàn phím và trình đọc màn hình */}
        <ul className="mt-3 flex max-w-3xl flex-wrap gap-2">
          {rows.map(f => (
            <li key={f.name}>
              <Link to={`/jobs?field=${encodeURIComponent(f.name)}`} className="chip chip-off">
                {f.name}
                <span className="tabular-nums text-slate-500">{f.count.toLocaleString('vi-VN')}</span>
              </Link>
            </li>
          ))}
        </ul>

        <p className="mt-3 text-xs text-slate-500">
          Nhóm ngành được phân loại tự động theo tiêu đề và kỹ năng của tin nên có thể có sai lệch.
          {market.other > 0 && ` ${market.other.toLocaleString('vi-VN')} tin chưa xếp được nhóm.`}
        </p>
      </div>
    </section>
  );
}
