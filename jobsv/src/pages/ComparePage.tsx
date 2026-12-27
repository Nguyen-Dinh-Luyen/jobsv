import Decor from '../components/ui/Decor';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, GitCompare, X } from 'lucide-react';
import { jobService } from '../services/jobService';
import { useCompare } from '../hooks/useCompare';
import CompanyLogo from '../components/ui/CompanyLogo';
import Badge from '../components/ui/Badge';
import Skeleton from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import { JOB_TYPE_TONE } from '../components/ui/styles';
import { LEVEL_LABEL } from '../data/filters';
import { formatDate } from '../utils/format';
import type { Job } from '../data/jobs';

// So sánh song song tối đa 3 tin tuyển dụng đã chọn
export default function ComparePage() {
  const compare = useCompare();
  const idsKey = compare.ids.join(',');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const ids = idsKey ? idsKey.split(',') : [];
    let cancelled = false;
    Promise.all(ids.map(id => jobService.getJobById(id))).then(list => {
      if (cancelled) return;
      setJobs(list.filter((j): j is Job => !!j));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [idsKey]);

  const rows: { label: string; render: (j: Job) => React.ReactNode }[] = [
    { label: 'Mức lương', render: j => <span className="font-semibold text-primary-700">{j.salary}</span> },
    { label: 'Địa điểm', render: j => j.location },
    { label: 'Hình thức', render: j => <Badge tone={JOB_TYPE_TONE[j.type] ?? 'neutral'}>{j.type}</Badge> },
    { label: 'Cấp bậc', render: j => (j.experienceLevel ? LEVEL_LABEL[j.experienceLevel] ?? j.experienceLevel : '—') },
    { label: 'Hạn nộp hồ sơ', render: j => formatDate(j.deadline) || '—' },
    { label: 'Kỹ năng', render: j => (j.tags.length ? j.tags.slice(0, 8).join(', ') : '—') },
    {
      label: 'Yêu cầu',
      render: j =>
        j.requirements.length ? (
          <ul className="list-disc space-y-1 pl-4">
            {j.requirements.slice(0, 5).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        ) : (
          '—'
        ),
    },
  ];

  return (
    <div className="container-page flex-1 py-6">
      <nav className="mb-4 flex items-center gap-1 text-sm text-slate-500" aria-label="Breadcrumb">
        <Link to="/" className="hover:text-primary-600">Trang chủ</Link>
        <ChevronRight size={14} />
        <span className="text-slate-700">So sánh việc làm</span>
      </nav>

      <div className="banner mb-4 flex animate-fade-up items-center justify-between gap-3 rounded-xl p-4 sm:p-6">
        <Decor />
        <h1 className="flex items-center gap-2 text-xl font-extrabold sm:text-2xl">
          <GitCompare size={24} className="shrink-0" aria-hidden="true" /> So sánh việc làm
        </h1>
        {compare.ids.length > 0 && (
          <button type="button" onClick={compare.clear} className="btn btn-secondary btn-sm">
            <X size={14} /> Bỏ chọn tất cả
          </button>
        )}
      </div>

      {compare.ids.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<GitCompare size={24} />}
            title="Chưa chọn tin nào để so sánh"
            description="Bấm biểu tượng so sánh trên thẻ việc làm để thêm tối đa 3 tin."
            action={<Link to="/jobs" className="btn btn-primary">Xem việc làm</Link>}
          />
        </div>
      ) : loading ? (
        <div className="card space-y-3 p-5">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : jobs.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<GitCompare size={24} />}
            title="Không tải được các tin đã chọn"
            description="Các tin có thể đã hết hạn hoặc bị gỡ."
            action={
              <button type="button" className="btn btn-primary" onClick={compare.clear}>
                Chọn lại
              </button>
            }
          />
        </div>
      ) : (
        <div className="card overflow-x-auto" role="region" aria-label="Bảng so sánh, cuộn ngang để xem thêm" tabIndex={0}>
          <table className="w-full min-w-[640px] table-fixed border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 align-top">
                <th className="w-32 p-4 text-left font-medium text-slate-500">Vị trí</th>
                {jobs.map(j => (
                  <th key={j.id} className="p-4 text-left align-top font-normal">
                    <div className="flex items-start justify-between gap-2">
                      <CompanyLogo logo={j.logo} name={j.company} size="md" />
                      <button
                        type="button"
                        onClick={() => compare.remove(j.id)}
                        title="Bỏ khỏi so sánh"
                        aria-label={`Bỏ ${j.title} khỏi so sánh`}
                        className="-m-1.5 rounded-md p-1.5 text-slate-500 hover:text-red-600"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <Link to={`/jobs/${j.id}`} className="mt-2 block font-semibold text-slate-900 hover:text-primary-700">
                      {j.title}
                    </Link>
                    <p className="text-slate-500">{j.company}</p>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.label} className="border-b border-slate-100 align-top last:border-0">
                  <th scope="row" className="sticky left-0 bg-white p-4 text-left font-medium text-slate-600">{r.label}</th>
                  {jobs.map(j => (
                    <td key={j.id} className="p-4 text-slate-700">{r.render(j)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
