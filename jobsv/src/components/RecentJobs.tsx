import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, X } from 'lucide-react';
import CompanyLogo from './ui/CompanyLogo';
import { clearRecentJobs, getRecentJobs, type RecentJob } from '../utils/recentJobs';

// Danh sách việc làm người dùng vừa xem (lưu trên trình duyệt)
export default function RecentJobs() {
  const [jobs, setJobs] = useState<RecentJob[]>(() => getRecentJobs());

  if (jobs.length === 0) return null;

  function handleClear() {
    clearRecentJobs();
    setJobs([]);
  }

  return (
    <section className="container-page pt-6">
      <div className="flex items-center justify-between">
        <h2 className="section-title">Việc làm bạn đã xem</h2>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-primary-700"
        >
          <X size={14} /> Xóa lịch sử
        </button>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {jobs.map(j => (
          <Link key={j.id} to={`/jobs/${j.id}`} className="card card-interactive flex items-center gap-3 p-3">
            <CompanyLogo logo={j.logo} name={j.company} size="md" />
            <div className="min-w-0">
              <p className="line-clamp-1 text-sm font-semibold text-slate-900">{j.title}</p>
              <p className="truncate text-sm text-slate-600">{j.company}</p>
              <p className="mt-0.5 flex items-center gap-2 text-xs">
                <span className="font-medium text-primary-700">{j.salary}</span>
                <span className="inline-flex min-w-0 items-center gap-0.5 text-slate-500">
                  <MapPin size={12} className="shrink-0" />
                  <span className="truncate">{j.location}</span>
                </span>
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
