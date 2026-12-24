import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Search, MapPin } from 'lucide-react';
import { useLocations } from '../hooks/useLocations';
import { addSearchHistory, getSearchHistory } from '../utils/searchHistory';

interface SearchBarProps {
  initialKeyword?: string;
  initialLocation?: string;
  onSubmit: (values: { keyword: string; location: string }) => void;
  size?: 'md' | 'lg';
  className?: string;
}

/**
 * Ô tìm kiếm: từ khóa (vị trí / kỹ năng / công ty) + địa điểm.
 * Giá trị ban đầu chỉ đọc lúc mount — muốn đồng bộ lại theo URL thì đổi `key`.
 */
export default function SearchBar({
  initialKeyword = '',
  initialLocation = 'all',
  onSubmit,
  size = 'md',
  className = '',
}: SearchBarProps) {
  const [keyword, setKeyword] = useState(initialKeyword);
  const [location, setLocation] = useState(initialLocation);
  const locations = useLocations();
  const listId = useId();
  const [history] = useState<string[]>(() => getSearchHistory());
  const inputRef = useRef<HTMLInputElement>(null);

  // Phím tắt "/" để nhảy vào ô tìm kiếm (bỏ qua khi đang gõ ở ô khác)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
      e.preventDefault();
      inputRef.current?.focus();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    addSearchHistory(keyword);
    onSubmit({ keyword: keyword.trim(), location });
  }

  const h = size === 'lg' ? 'h-12' : 'h-11';

  return (
    <form
      onSubmit={handleSubmit}
      className={`flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-2 shadow-soft sm:flex-row sm:items-center sm:gap-0 ${className}`}
    >
      <label className={`flex flex-1 items-center gap-2 rounded-md px-3 focus-within:ring-2 focus-within:ring-primary-500 ${h}`}>
        <Search size={18} className="shrink-0 text-slate-400" />
        <span className="sr-only">Từ khóa</span>
        <input
          ref={inputRef}
          type="search"
          value={keyword}
          onChange={e => setKeyword(e.target.value)}
          placeholder="Vị trí, kỹ năng hoặc tên công ty"
          list={history.length > 0 ? listId : undefined}
          className="h-full w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none"
        />
        <kbd
          aria-hidden="true"
          title="Nhấn / để tìm kiếm nhanh"
          className="hidden rounded border border-slate-200 bg-slate-50 px-1.5 text-xs text-slate-500 lg:block"
        >
          /
        </kbd>
        {history.length > 0 && (
          <datalist id={listId}>
            {history.map(h => (
              <option key={h} value={h} />
            ))}
          </datalist>
        )}
      </label>

      <span className="hidden h-6 w-px bg-slate-200 sm:block" />

      <label className={`flex items-center gap-2 border-t border-slate-100 px-3 focus-within:rounded-md focus-within:ring-2 focus-within:ring-primary-500 sm:w-52 sm:border-t-0 ${h}`}>
        <MapPin size={18} className="shrink-0 text-slate-400" />
        <span className="sr-only">Địa điểm</span>
        <select
          value={location}
          onChange={e => setLocation(e.target.value)}
          className="h-full w-full cursor-pointer bg-transparent text-sm text-slate-700 focus:outline-none"
        >
          {location !== 'all' && !locations.some(l => l.value === location) && (
            <option value={location}>{location}</option>
          )}
          {locations.map(l => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </select>
      </label>

      <button type="submit" className={`btn btn-primary px-6 ${h}`}>
        <Search size={16} /> Tìm kiếm
      </button>
    </form>
  );
}
