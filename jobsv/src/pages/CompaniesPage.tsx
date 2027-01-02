import PageBanner from '../components/ui/PageBanner';
import { Building2 as BannerIcon } from 'lucide-react';
import { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, MapPin, Building2, AlertCircle } from 'lucide-react';
import { companyService, COMPANIES_PAGE_SIZE } from '../services/jobService';
import CompanyLogo from '../components/ui/CompanyLogo';
import EmptyState from '../components/ui/EmptyState';
import Skeleton from '../components/ui/Skeleton';
import type { Company } from '../data/companies';

// Trang danh sách công ty, có tìm kiếm theo tên / ngành và nút "Xem thêm"
export default function CompaniesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const keyword = searchParams.get('keyword') ?? '';
  const [input, setInput] = useState(keyword);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await companyService.getCompaniesPage(1, keyword || undefined);
      setCompanies(list);
      setPage(1);
      setHasMore(list.length >= COMPANIES_PAGE_SIZE);
    } catch {
      setError('Không tải được danh sách công ty. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, [keyword]);

  useEffect(() => {
    load();
  }, [load]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const next = page + 1;
      const list = await companyService.getCompaniesPage(next, keyword || undefined);
      setCompanies(prev => [...prev, ...list]);
      setPage(next);
      setHasMore(list.length >= COMPANIES_PAGE_SIZE);
    } catch {
      setError('Không tải thêm được. Vui lòng thử lại.');
    } finally {
      setLoadingMore(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const value = input.trim();
    setSearchParams(value ? { keyword: value } : {});
  }

  return (
    <div className="flex-1">
      <section>
        <div className="container-page pt-6">
          <PageBanner icon={BannerIcon} title="Các công ty đang chờ bạn" className="!mb-0">
          <form onSubmit={handleSubmit} className="flex max-w-xl gap-2 text-slate-900">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={input}
                onChange={e => setInput(e.target.value)}
                aria-label="Tìm công ty theo tên hoặc ngành nghề"
            placeholder="Tên công ty hoặc ngành nghề"
                className="input pl-9"
              />
            </div>
            <button type="submit" className="btn btn-accent">
              Tìm kiếm
            </button>
          </form>
          </PageBanner>
        </div>
      </section>

      <div className="container-page py-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="card flex gap-4 p-4">
                <Skeleton className="h-16 w-16 rounded-md" />
                <div className="flex-1 space-y-2.5">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3.5 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : error && companies.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<AlertCircle size={24} />}
              title="Đã có lỗi xảy ra"
              description={error}
              action={
                <button type="button" className="btn btn-primary" onClick={load}>
                  Thử lại
                </button>
              }
            />
          </div>
        ) : companies.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<Building2 size={24} />}
              title="Không tìm thấy công ty"
              description="Hãy thử từ khóa khác."
            />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {companies.map(c => (
                <Link key={c.id} to={`/companies/${c.id}`} className="card card-interactive reveal group flex gap-4 p-4">
                  <CompanyLogo logo={c.logo} name={c.name} size="lg" />
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 font-semibold leading-snug text-slate-900 group-hover:text-primary-700">
                      {c.name}
                    </h3>
                    {c.industry && <p className="mt-0.5 truncate text-sm text-slate-500">{c.industry}</p>}
                    {c.location && (
                      <p className="mt-2 flex items-center gap-1 text-sm text-slate-500">
                        <MapPin size={14} className="shrink-0 text-slate-400" />
                        <span className="truncate">{c.location}</span>
                      </p>
                    )}
                    <p className="mt-1 text-sm font-medium text-primary-600">{c.openJobs} việc làm đang tuyển</p>
                  </div>
                </Link>
              ))}
            </div>
            {error && <p className="mt-4 text-center text-sm text-red-600">{error}</p>}
            {hasMore && (
              <div className="mt-6 text-center">
                <button type="button" className="btn btn-secondary" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? 'Đang tải…' : 'Xem thêm'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
