import { useEffect, useState } from 'react';
import FireIcon from './ui/FireIcon';
import { Link } from 'react-router-dom';
import { ChevronRight, Briefcase } from 'lucide-react';
import type { Job } from '../data/jobs';
import { jobService, type SearchParams } from '../services/jobService';
import JobCard, { JobCardSkeleton } from './JobCard';
import EmptyState from './ui/EmptyState';
import { useSavedJobs } from '../hooks/useSavedJobs';

const LIMIT = 8;

interface Tab {
  key: string;
  label: string;
  /** Liên kết "Xem tất cả" của tab */
  href: string;
  load: () => Promise<Job[]>;
}

// Mỗi tab là một cách lấy danh sách; 'Nổi bật' dùng API riêng, các tab còn lại dùng GET /jobs
const fromSearch = (params: SearchParams) => () => jobService.getJobsPaged({ ...params, limit: LIMIT }).then(r => r.jobs);

const TABS: Tab[] = [
  { key: 'featured', label: 'Nổi bật', href: '/jobs', load: () => jobService.getFeaturedJobs().then(j => j.slice(0, LIMIT)) },
  { key: 'newest', label: 'Mới nhất', href: '/jobs?sortBy=newest', load: fromSearch({ sortBy: 'newest' }) },
  { key: 'salary', label: 'Lương cao', href: '/jobs?sortBy=salary_desc', load: fromSearch({ sortBy: 'salary_desc', salary: 'any' }) },
  { key: 'hot', label: 'Tuyển gấp', href: '/jobs', load: fromSearch({ isHot: true }) },
];

export default function FeaturedJobs() {
  const { isSaved, isPending, toggle } = useSavedJobs();
  const [active, setActive] = useState(TABS[0].key);
  // Kết quả đã tải của từng tab, không gọi lại khi quay về tab cũ
  const [results, setResults] = useState<Record<string, Job[]>>({});
  const [loadingKey, setLoadingKey] = useState<string | null>(TABS[0].key);

  useEffect(() => {
    if (results[active]) return;
    let alive = true;
    const tab = TABS.find(t => t.key === active)!;
    setLoadingKey(active);
    tab
      .load()
      .catch(() => [] as Job[])
      .then(jobs => {
        if (!alive) return;
        setResults(prev => ({ ...prev, [active]: jobs }));
        setLoadingKey(null);
      });
    return () => {
      alive = false;
    };
  }, [active, results]);

  const tab = TABS.find(t => t.key === active)!;
  const jobs = results[active];
  const loading = !jobs && loadingKey === active;

  return (
    <section>
      <div className="flex items-end justify-between gap-4 border-b border-slate-200">
        <div role="tablist" className="flex gap-1 overflow-x-auto">
          {TABS.map(t => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={t.key === active}
              onClick={() => setActive(t.key)}
              className={`-mb-px whitespace-nowrap rounded-t-lg border-b-2 px-3 py-2 text-sm font-semibold transition-colors ${
                t.key === active
                  ? 'border-primary-600 bg-primary-50 text-primary-700'
                  : 'border-transparent text-slate-600 hover:text-primary-700'
              }`}
            >
              {t.key === 'hot' ? (
                <span className="inline-flex items-center gap-1">
                  <FireIcon size={16} /> {t.label}
                </span>
              ) : (
                t.label
              )}
            </button>
          ))}
        </div>
        <Link to={tab.href} className="mb-2 inline-flex shrink-0 items-center gap-0.5 text-sm font-medium text-primary-600 hover:underline">
          Xem tất cả <ChevronRight size={16} />
        </Link>
      </div>

      <div className="mt-4 space-y-3">
        {loading || !jobs ? (
          Array.from({ length: 6 }).map((_, i) => <JobCardSkeleton key={i} />)
        ) : jobs.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<Briefcase size={24} />}
              title="Chưa có việc làm phù hợp"
              description="Hãy xem danh sách tất cả việc làm đang tuyển."
              action={<Link to="/jobs" className="btn btn-primary">Xem việc làm</Link>}
            />
          </div>
        ) : (
          jobs.map(job => (
            <JobCard
              key={job.id}
              job={job}
              saved={isSaved(job.id)}
              savePending={isPending(job.id)}
              onToggleSave={toggle}
            />
          ))
        )}
      </div>
    </section>
  );
}
