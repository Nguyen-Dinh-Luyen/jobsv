import Decor from '../components/ui/Decor';
import { useEffect, useState, useCallback } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, FileText, SearchX, AlertCircle, X } from 'lucide-react';
import { jobService, type SearchParams } from '../services/jobService';
import CVUploadModal from '../components/CVUploadModal';
import CountUp from '../components/ui/CountUp';
import SearchBar from '../components/SearchBar';
import FilterPanel, { type FilterValues } from '../components/FilterPanel';
import JobCard, { JobCardSkeleton } from '../components/JobCard';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import {
  SORT_OPTIONS,
  PAGE_SIZE_OPTIONS,
  JOB_TYPES,
  LEVELS,
  SOURCE_OPTIONS,
  SALARY_OPTIONS,
  LOCATIONS,
} from '../data/filters';
import { useSavedJobs } from '../hooks/useSavedJobs';
import type { Job } from '../data/jobs';

export default function JobsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cvModalOpen, setCvModalOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { isSaved, isPending, toggle } = useSavedJobs();

  // Trạng thái lọc lấy từ URL để có thể chia sẻ / quay lại
  const keyword = searchParams.get('keyword') ?? '';
  const location = searchParams.get('location') ?? 'all';
  const type = searchParams.get('type') ?? 'all';
  const level = searchParams.get('level') ?? 'all';
  const source = searchParams.get('source') ?? 'all';
  const salary = searchParams.get('salary') ?? 'all';
  const industry = searchParams.get('industry') ?? '';
  const field = searchParams.get('field') ?? '';
  const position = searchParams.get('position') ?? '';
  const requestedSize = Number(searchParams.get('size'));
  const pageSize = PAGE_SIZE_OPTIONS.includes(requestedSize) ? requestedSize : PAGE_SIZE_OPTIONS[0];
  const sortBy = (searchParams.get('sortBy') ?? 'newest') as NonNullable<SearchParams['sortBy']>;
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const legacyCvId = searchParams.get('cvId');

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await jobService.getJobsPaged({
        keyword: keyword || undefined,
        location,
        type,
        level,
        source,
        salary,
        industry: industry || undefined,
        field: field || undefined,
        position: position || undefined,
        sortBy,
        page,
        limit: pageSize,
      });
      setJobs(res.jobs);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch {
      setError('Không tải được danh sách việc làm. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, [keyword, location, type, level, source, salary, industry, field, position, sortBy, page, pageSize]);

  useEffect(() => {
    if (!legacyCvId) fetchJobs();
  }, [fetchJobs, legacyCvId]);

  // Link cũ /jobs?cvId=… → trang gợi ý riêng
  if (legacyCvId) {
    return <Navigate to={`/recommendations?cvId=${encodeURIComponent(legacyCvId)}`} replace />;
  }

  /** Cập nhật URL; đổi điều kiện lọc thì quay về trang 1 */
  function updateParams(changes: Record<string, string | undefined>, keepPage = false) {
    const p = Object.fromEntries(searchParams.entries());
    for (const [k, v] of Object.entries(changes)) {
      if (!v || v === 'all') delete p[k];
      else p[k] = v;
    }
    if (!keepPage) delete p.page;
    setSearchParams(p);
  }

  function changePage(next: number) {
    updateParams({ page: next > 1 ? String(next) : undefined }, true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const filterValues: FilterValues = { type, location, level, source, salary };
  const resetFilters = () =>
    updateParams({
      type: undefined,
      location: undefined,
      level: undefined,
      source: undefined,
      salary: undefined,
      industry: undefined,
      field: undefined,
      position: undefined,
    });

  // Các điều kiện lọc đang áp dụng, hiện thành chip để gỡ nhanh từng cái
  const labelOf = (opts: { value: string; label: string }[], v: string) => opts.find(o => o.value === v)?.label ?? v;
  const activeChips: { key: string; label: string }[] = [];
  if (keyword) activeChips.push({ key: 'keyword', label: `Từ khóa: ${keyword}` });
  if (location !== 'all') activeChips.push({ key: 'location', label: labelOf(LOCATIONS, location) });
  if (type !== 'all') activeChips.push({ key: 'type', label: labelOf(JOB_TYPES, type) });
  if (level !== 'all') activeChips.push({ key: 'level', label: labelOf(LEVELS, level) });
  if (source !== 'all') activeChips.push({ key: 'source', label: labelOf(SOURCE_OPTIONS, source) });
  if (position) activeChips.push({ key: 'position', label: `Vị trí: ${position}` });
  if (field) activeChips.push({ key: 'field', label: `Nhóm ngành: ${field}` });
  if (salary !== 'all') activeChips.push({ key: 'salary', label: `Lương: ${labelOf(SALARY_OPTIONS, salary)}` });

  return (
    <div className="flex-1">
      {/* Thanh tìm kiếm */}
      <section className="banner">
        <Decor />
        <div className="container-page py-4 sm:py-7">
          <p className="mb-3 hidden text-xl font-extrabold sm:block">
            Tìm việc thực tập, part-time và <span className="text-amber-300">fresher</span>
          </p>
          <SearchBar
            className="text-slate-900 !shadow-xl !shadow-primary-950/30"
            key={`${keyword}|${location}`}
            initialKeyword={keyword}
            initialLocation={location}
            onSubmit={v => updateParams({ keyword: v.keyword, location: v.location })}
          />
        </div>
      </section>

      <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-4 py-4 lg:gap-6 lg:py-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Bộ lọc */}
        <aside>
          <button
            type="button"
            className="btn btn-secondary mb-3 w-full lg:hidden"
            onClick={() => setFiltersOpen(v => !v)}
            aria-expanded={filtersOpen}
          >
            <SlidersHorizontal size={16} /> {filtersOpen ? 'Ẩn bộ lọc' : 'Hiện bộ lọc'}
          </button>
          <div className={`${filtersOpen ? 'block' : 'hidden'} lg:sticky lg:top-20 lg:block`}>
            <FilterPanel values={filterValues} onChange={(k, v) => updateParams({ [k]: v })} onReset={resetFilters} />
          </div>
        </aside>

        {/* Kết quả */}
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                {loading
                  ? 'Đang tải…'
                  : keyword
                    ? <>Tìm thấy <CountUp value={total} /> job cho “{keyword}”</>
                    : <><CountUp value={total} /> job đang chờ bạn</>}
              </h1>
              {industry && (
                <p className="text-sm text-slate-600">
                  Ngành: <strong className="text-slate-700">{industry}</strong>{' '}
                  <button
                    type="button"
                    onClick={() => updateParams({ industry: undefined })}
                    className="text-primary-600 hover:underline"
                  >
                    Bỏ lọc
                  </button>
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <span className="hidden sm:inline">Sắp xếp:</span>
                <select
                  value={sortBy}
                  onChange={e => updateParams({ sortBy: e.target.value === 'newest' ? undefined : e.target.value })}
                  className="input h-9 w-auto py-0 pr-8"
                >
                  {SORT_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="hidden items-center gap-2 text-sm text-slate-600 md:flex">
                <span>Hiển thị:</span>
                <select
                  value={pageSize}
                  onChange={e => updateParams({ size: Number(e.target.value) === PAGE_SIZE_OPTIONS[0] ? undefined : e.target.value })}
                  className="input h-9 w-auto py-0 pr-8"
                >
                  {PAGE_SIZE_OPTIONS.map(n => (
                    <option key={n} value={n}>
                      {n} tin
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className="btn btn-cv shine btn-sm h-9" onClick={() => setCvModalOpen(true)}>
                <FileText size={14} /> Thả CV, xem job hợp gu
              </button>
            </div>
          </div>

          {activeChips.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {activeChips.map(c => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => updateParams({ [c.key]: undefined })}
                  title="Bỏ điều kiện này"
                  className="inline-flex items-center gap-1 rounded-full border border-primary-200 bg-primary-50 px-3 py-1 text-sm font-medium text-primary-700 hover:bg-primary-100"
                >
                  {c.label} <X size={12} />
                </button>
              ))}
              <button type="button" onClick={() => setSearchParams({})} className="text-sm text-slate-600 hover:text-primary-700 hover:underline">
                Xóa tất cả
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <JobCardSkeleton key={i} />
              ))}
            </div>
          ) : error ? (
            <div className="card">
              <EmptyState
                icon={<AlertCircle size={24} />}
                title="Đã có lỗi xảy ra"
                description={error}
                action={
                  <button type="button" className="btn btn-primary" onClick={fetchJobs}>
                    Thử lại
                  </button>
                }
              />
            </div>
          ) : jobs.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<SearchX size={24} />}
                title="Chưa thấy job nào hợp"
                description="Thử đổi từ khóa hoặc bỏ bớt điều kiện lọc xem sao."
                action={
                  <button type="button" className="btn btn-secondary" onClick={() => setSearchParams({})}>
                    Xóa tất cả điều kiện
                  </button>
                }
              />
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {jobs.map(job => (
                  <JobCard
                    key={job.id}
                    job={job}
                    saved={isSaved(job.id)}
                    savePending={isPending(job.id)}
                    onToggleSave={toggle}
                  />
                ))}
              </div>
              <div className="mt-6">
                <Pagination page={page} totalPages={totalPages} onChange={changePage} />
              </div>
            </>
          )}
        </div>
      </div>

      <CVUploadModal
        isOpen={cvModalOpen}
        onClose={() => setCvModalOpen(false)}
        onSuccess={cv => navigate(`/recommendations?cvId=${cv.id}`)}
      />
    </div>
  );
}
