import { ChevronDown } from 'lucide-react';
import { JOB_TYPES, LEVELS, SALARY_OPTIONS, SOURCE_OPTIONS, type FilterOption } from '../data/filters';
import { useLocations } from '../hooks/useLocations';
import { useFacets } from '../hooks/useFacets';
import { TYPE_MAP } from '../services/jobService';

export interface FilterValues {
  type: string;
  location: string;
  level: string;
  source: string;
  salary: string;
}

interface FilterPanelProps {
  values: FilterValues;
  onChange: (key: keyof FilterValues, value: string) => void;
  onReset: () => void;
  /** Ẩn nhóm lọc mà nguồn dữ liệu hiện tại không hỗ trợ */
  hide?: (keyof FilterValues)[];
}

function FilterGroup({
  title,
  name,
  options,
  value,
  onChange,
  counts,
}: {
  title: string;
  name: string;
  options: FilterOption[];
  value: string;
  onChange: (v: string) => void;
  /** Số tin theo giá trị của từng lựa chọn; lựa chọn không có số thì không hiện */
  counts?: Record<string, number | undefined>;
}) {
  return (
    <details open className="group border-t border-slate-100 py-3 first:border-t-0 first:pt-0">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown size={16} className="text-slate-400 transition-transform group-open:rotate-180" />
      </summary>
      <div role="radiogroup" aria-label={title} className="mt-3 flex flex-wrap gap-2">
        {options.map(o => {
          const selected = value === o.value;
          const count = counts?.[o.value];
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={selected}
              data-group={name}
              onClick={() => onChange(o.value)}
              className={`chip !h-auto min-h-8 py-1 text-left ${selected ? 'chip-on' : 'chip-off'}`}
            >
              {o.label}
              {count !== undefined && (
                <span className={`text-xs ${selected ? 'text-primary-500' : 'text-slate-400'}`}>
                  {count.toLocaleString('vi-VN')}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </details>
  );
}

/** Bộ lọc bên trái trang tìm việc */
export default function FilterPanel({ values, onChange, onReset, hide = [] }: FilterPanelProps) {
  const locations = useLocations();
  const facets = useFacets();

  // Đổi key của facets (giá trị lưu trong DB) thành giá trị của từng lựa chọn bộ lọc
  const typeCounts = facets && {
    all: facets.total,
    ...Object.fromEntries(JOB_TYPES.map(o => [o.value, facets.type[TYPE_MAP[o.value]]])),
  };
  const levelCounts = facets && { all: facets.total, ...facets.level };
  const sourceCounts = facets && { all: facets.total, ...facets.source };
  const salaryCounts = facets && { all: facets.total, any: facets.hasSalary };

  const active = (Object.keys(values) as (keyof FilterValues)[]).some(k => values[k] !== 'all');

  return (
    <div className="card p-4">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold text-slate-900">Bộ lọc</h2>
        {active && (
          <button type="button" onClick={onReset} className="text-sm font-medium text-primary-600 hover:underline">
            Xóa lọc
          </button>
        )}
      </div>

      {!hide.includes('source') && (
        <FilterGroup title="Nguồn tin" name="source" options={SOURCE_OPTIONS} value={values.source} onChange={v => onChange('source', v)} counts={sourceCounts ?? undefined} />
      )}
      {!hide.includes('type') && (
        <FilterGroup title="Hình thức làm việc" name="type" options={JOB_TYPES} value={values.type} onChange={v => onChange('type', v)} counts={typeCounts ?? undefined} />
      )}
      {!hide.includes('level') && (
        <FilterGroup title="Kinh nghiệm" name="level" options={LEVELS} value={values.level} onChange={v => onChange('level', v)} counts={levelCounts ?? undefined} />
      )}
      {!hide.includes('salary') && (
        <FilterGroup title="Mức lương" name="salary" options={SALARY_OPTIONS} value={values.salary} onChange={v => onChange('salary', v)} counts={salaryCounts ?? undefined} />
      )}
      {!hide.includes('location') && (
        <div className="border-t border-slate-100 py-4 last:pb-0">
          <label htmlFor="filter-location" className="mb-2.5 block text-sm font-semibold text-slate-900">
            Địa điểm
          </label>
          <select
            id="filter-location"
            value={values.location}
            onChange={e => onChange('location', e.target.value)}
            className="input"
          >
            {/* Giữ lại giá trị đang chọn (từ URL) kể cả khi chưa có trong danh sách */}
            {values.location !== 'all' && !locations.some(l => l.value === values.location) && (
              <option value={values.location}>{values.location}</option>
            )}
            {locations.map(l => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
