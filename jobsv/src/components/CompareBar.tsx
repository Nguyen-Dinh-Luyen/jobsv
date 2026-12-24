import { Link, useLocation } from 'react-router-dom';
import { GitCompare, X } from 'lucide-react';
import { useCompare } from '../hooks/useCompare';
import { useBottomBar } from '../hooks/useBottomBar';

// Thanh nổi ở đáy màn hình khi đã chọn tin để so sánh
export default function CompareBar() {
  const { ids, clear } = useCompare();
  const { pathname } = useLocation();
  const barRef = useBottomBar('--compare-h');

  if (ids.length === 0 || pathname === '/compare') return null;

  return (
    <div ref={barRef} className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white px-4 py-3 shadow-soft">
      <div className="container-page flex flex-wrap items-center justify-between gap-2 !px-0 !py-0">
        <p className="text-sm text-slate-700">
          Đã chọn <strong>{ids.length}</strong> tin<span className="hidden sm:inline"> để so sánh</span>
        </p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={clear} className="btn btn-secondary btn-sm">
            <X size={14} /> Bỏ chọn
          </button>
          <Link
            to="/compare"
            className={`btn btn-primary btn-sm ${ids.length < 2 ? 'pointer-events-none opacity-50' : ''}`}
            aria-disabled={ids.length < 2}
            tabIndex={ids.length < 2 ? -1 : undefined}
          >
            <GitCompare size={14} /> So sánh{ids.length < 2 && <span className="hidden sm:inline"> (chọn thêm 1 tin)</span>}
          </Link>
        </div>
      </div>
    </div>
  );
}
