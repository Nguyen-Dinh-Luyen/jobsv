import PageBanner from '../components/ui/PageBanner';
import { ClipboardList as BannerIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, MapPin, CalendarDays, Briefcase, ClipboardList, AlertCircle, Check, X, ExternalLink } from 'lucide-react';
import { applicationService, type ApplicationItem, type ApplicationStatus } from '../services/applicationService';
import { normalizeType } from '../services/jobService';
import { APPLICATION_STATUS, APPLICATION_STEPS } from '../data/applicationStatus';
import CompanyLogo from '../components/ui/CompanyLogo';
import Badge from '../components/ui/Badge';
import Skeleton from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import { formatDate, timeAgo } from '../utils/format';

type Tab = 'all' | ApplicationStatus;

const TABS: Tab[] = ['all', 'pending', 'reviewing', 'interview', 'offer', 'rejected', 'withdrawn'];

/**
 * Thanh tiến trình theo trạng thái hiện tại.
 * Backend chỉ lưu trạng thái hiện tại + ngày nộp, không lưu lịch sử từng bước,
 * nên chỉ hiện ngày ở bước "Đã nộp hồ sơ".
 */
function ProgressSteps({ app }: { app: ApplicationItem }) {
  const ended = app.status === 'rejected' || app.status === 'withdrawn';
  const currentIdx = APPLICATION_STEPS.findIndex(s => s.key === app.status);

  return (
    <ol className="grid grid-cols-1 gap-3 sm:grid-cols-4 sm:gap-0">
      {APPLICATION_STEPS.map((step, i) => {
        const isLast = i === APPLICATION_STEPS.length - 1;
        let state: 'done' | 'current' | 'todo' | 'failed' = 'todo';
        if (ended) {
          if (i === 0) state = 'done';
          else if (isLast) state = 'failed';
        } else if (i < currentIdx) state = 'done';
        else if (i === currentIdx) state = isLast ? 'done' : 'current';

        const label = isLast && ended ? APPLICATION_STATUS[app.status].label : isLast && app.status === 'offer' ? 'Được chấp nhận' : step.label;

        const dot = {
          done: 'bg-primary-600 text-white border-primary-600',
          current: 'bg-white text-primary-600 border-primary-600',
          todo: 'bg-white text-slate-500 border-slate-300',
          failed: 'bg-red-600 text-white border-red-600',
        }[state];

        return (
          <li key={step.key} className="relative flex items-center gap-3 sm:flex-col sm:items-center sm:text-center">
            {/* đường nối giữa các bước (desktop) */}
            {i > 0 && (
              <span
                className={`absolute right-1/2 top-3.5 hidden h-0.5 w-full -translate-y-1/2 sm:block ${
                  state === 'done' || state === 'current' ? 'bg-primary-600' : 'bg-slate-200'
                }`}
              />
            )}
            <span className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${dot}`}>
              {state === 'done' ? <Check size={14} /> : state === 'failed' ? <X size={14} /> : i + 1}
            </span>
            <div className="sm:mt-2">
              <p className={`text-sm font-medium ${state === 'todo' ? 'text-slate-500' : state === 'failed' ? 'text-red-700' : 'text-slate-900'}`}>
                {label}
              </p>
              {i === 0 && <p className="text-sm text-slate-500">{formatDate(app.applied_at)}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function ApplicationRow({ app }: { app: ApplicationItem }) {
  const [open, setOpen] = useState(false);
  const st = APPLICATION_STATUS[app.status] ?? APPLICATION_STATUS.pending;

  return (
    <li className="card">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 gap-3">
          <CompanyLogo logo={app.company_logo ?? undefined} name={app.company_name} size="md" />
          <div className="min-w-0">
            <Link to={`/jobs/${app.job_id}`} className="line-clamp-1 font-semibold text-slate-900 hover:text-primary-700">
              {app.title}
            </Link>
            <p className="truncate text-sm text-slate-500">{app.company_name}</p>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1"><MapPin size={13} /> {app.location}</span>
              <span className="inline-flex items-center gap-1"><Briefcase size={13} /> {normalizeType(app.type)}</span>
              <span className="inline-flex items-center gap-1">
                <CalendarDays size={13} /> Nộp {formatDate(app.applied_at)} ({timeAgo(app.applied_at)})
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <Badge tone={st.tone} size="md">{st.label}</Badge>
          <button
            type="button"
            onClick={() => setOpen(v => !v)}
            aria-expanded={open}
            className="btn btn-ghost btn-sm"
          >
            Chi tiết <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {open && (
        <div className="space-y-4 border-t border-slate-100 bg-slate-50/60 p-4">
          <ProgressSteps app={app} />
          <p className="rounded-md border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600">{st.description}</p>
          {app.cover_letter && (
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">Thư giới thiệu đã gửi</p>
              <p className="whitespace-pre-line rounded-md border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600">
                {app.cover_letter}
              </p>
            </div>
          )}
          <Link to={`/jobs/${app.job_id}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:underline">
            Xem lại tin tuyển dụng <ExternalLink size={14} />
          </Link>
        </div>
      )}
    </li>
  );
}

export default function ApplicationsPage() {
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setApps(await applicationService.getMyApplications());
    } catch {
      setError('Không tải được danh sách đơn ứng tuyển. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: apps.length };
    for (const a of apps) c[a.status] = (c[a.status] ?? 0) + 1;
    return c;
  }, [apps]);

  // Ẩn tab "Đã rút" nếu không có đơn nào ở trạng thái đó
  const tabs = TABS.filter(t => t !== 'withdrawn' || (counts.withdrawn ?? 0) > 0);
  const visible = tab === 'all' ? apps : apps.filter(a => a.status === tab);

  return (
    <div className="container-page flex-1 py-6">
      <PageBanner icon={BannerIcon} title="Việc làm đã ứng tuyển" subtitle="Theo dõi trạng thái các hồ sơ bạn đã gửi tới nhà tuyển dụng." />

      {/* Tabs trạng thái */}
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {tabs.map(t => {
          const label = t === 'all' ? 'Tất cả' : APPLICATION_STATUS[t].label;
          const on = tab === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-pressed={on}
              className={`chip shrink-0 ${on ? 'chip-on' : 'chip-off'}`}
            >
              {label}
              <span className={`rounded-full px-1.5 text-xs ${on ? 'bg-primary-100' : 'bg-slate-100'}`}>{counts[t] ?? 0}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <ul className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <li key={i} className="card flex gap-3 p-4">
              <Skeleton className="h-12 w-12 rounded-md" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3.5 w-1/3" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </li>
          ))}
        </ul>
      ) : error ? (
        <div className="card">
          <EmptyState
            icon={<AlertCircle size={24} />}
            title="Đã có lỗi xảy ra"
            description={error}
            action={<button type="button" className="btn btn-primary" onClick={load}>Thử lại</button>}
          />
        </div>
      ) : apps.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<ClipboardList size={24} />}
            title="Bạn chưa ứng tuyển việc làm nào"
            description="Tìm việc làm phù hợp và bấm “Ứng tuyển ngay” để gửi hồ sơ."
            action={
              <>
                <Link to="/jobs" className="btn btn-primary">Tìm việc làm</Link>
                <Link to="/recommendations" className="btn btn-secondary">Xem việc làm gợi ý</Link>
              </>
            }
          />
        </div>
      ) : visible.length === 0 ? (
        <div className="card">
          <EmptyState icon={<ClipboardList size={24} />} title="Không có đơn nào ở trạng thái này" />
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map(a => (
            <ApplicationRow key={a.id} app={a} />
          ))}
        </ul>
      )}
    </div>
  );
}
