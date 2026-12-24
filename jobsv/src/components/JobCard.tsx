import { Link } from 'react-router-dom';
import { MapPin, Clock, Heart, Banknote, GitCompare, CalendarClock } from 'lucide-react';
import { useCompare, COMPARE_MAX } from '../hooks/useCompare';
import { useToast } from '../context/ToastContext';
import type { Job } from '../data/jobs';
import CompanyLogo from './ui/CompanyLogo';
import Badge from './ui/Badge';
import MatchScore from './ui/MatchScore';
import Skeleton from './ui/Skeleton';
import { JOB_TYPE_TONE } from './ui/styles';
import { timeAgo, deadlineInfo } from '../utils/format';
import { SITE_LABEL } from '../data/filters';

interface JobCardProps {
  job: Job;
  saved?: boolean;
  savePending?: boolean;
  onToggleSave?: (jobId: string) => void;
}

// Thẻ hiển thị một việc làm, bấm vào để xem chi tiết
export default function JobCard({ job, saved = false, savePending = false, onToggleSave }: JobCardProps) {
  const posted = timeAgo(job.postedAt);
  const deadline = deadlineInfo(job.deadline);
  const compare = useCompare();
  const toast = useToast();
  const comparing = compare.has(job.id);

  function handleCompare() {
    if (!compare.toggle(job.id)) toast.info(`Chỉ so sánh được tối đa ${COMPARE_MAX} tin cùng lúc.`);
  }

  return (
    <div className={`card card-interactive group relative flex animate-fade-up gap-4 p-4 has-[h3_a:focus-visible]:ring-2 has-[h3_a:focus-visible]:ring-primary-500 ${
        job.isHot ? 'border-l-4 border-l-red-400 hover:border-l-red-500' : ''
      }`}>
      <CompanyLogo logo={job.logo} name={job.company} size="lg" />

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="line-clamp-2 font-semibold leading-snug text-slate-900 group-hover:text-primary-700">
              {/* Lớp ::after phủ cả thẻ để giữ vùng bấm, còn bàn phím vẫn đi qua liên kết này */}
              <Link to={`/jobs/${job.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
                {job.title}
              </Link>
            </h3>
            <p className="mt-0.5 truncate text-sm text-slate-500">{job.company}</p>
          </div>
          <span className="hidden shrink-0 text-sm font-semibold text-primary-700 sm:block">{job.salary}</span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1 font-semibold text-primary-700 sm:hidden">
            <Banknote size={14} /> {job.salary}
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin size={14} className="text-slate-400" /> {job.location}
          </span>
          {posted && (
            <span className="inline-flex items-center gap-1">
              <Clock size={14} className="text-slate-400" /> {posted}
            </span>
          )}
          {deadline && (
            <span
              className={`inline-flex items-center gap-1 ${
                deadline.level === 'expired'
                  ? 'text-slate-400'
                  : deadline.level === 'soon'
                    ? 'font-medium text-red-600'
                    : ''
              }`}
            >
              <CalendarClock size={14} className={deadline.level === 'soon' ? '' : 'text-slate-400'} /> {deadline.text}
            </span>
          )}
        </div>

        <div className="mt-3 flex items-center gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            <Badge tone={JOB_TYPE_TONE[job.type] ?? 'neutral'}>{job.type}</Badge>
            {job.isHot && <Badge tone="danger">Tuyển gấp</Badge>}
            {job.isNew && <Badge tone="success">Mới</Badge>}
            {job.isReference && (
              <Badge>{job.sourceSite ? `Tin từ ${SITE_LABEL[job.sourceSite] ?? job.sourceSite}` : 'Tin tham khảo'}</Badge>
            )}
            {job.tags.slice(0, 3).map(tag => (
              <span key={tag} className="hidden rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600 md:inline">
                {tag}
              </span>
            ))}
          </div>
          {/* Tin tham khảo không nhận hồ sơ trên JobsV nên không có nút Ứng tuyển */}
          {!job.isReference && (
            <Link to={`/jobs/${job.id}`} className="btn btn-sm btn-outline relative z-10 shrink-0">
              Ứng tuyển
            </Link>
          )}
          <button
            type="button"
            onClick={handleCompare}
            title={comparing ? 'Bỏ khỏi so sánh' : 'Thêm vào so sánh'}
            aria-label={`So sánh: ${job.title}`}
            aria-pressed={comparing}
            className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
              comparing
                ? 'border-primary-200 bg-primary-50 text-primary-600'
                : 'border-slate-200 bg-white text-slate-400 hover:border-primary-200 hover:text-primary-600'
            }`}
          >
            <GitCompare size={16} />
          </button>
          {onToggleSave && (
            <button
              type="button"
              onClick={() => onToggleSave(job.id)}
              disabled={savePending}
              title={saved ? 'Bỏ lưu' : 'Lưu việc làm'}
              aria-label={`${saved ? 'Bỏ lưu' : 'Lưu'}: ${job.title}`}
              aria-pressed={saved}
              className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border disabled:opacity-50 ${
                saved
                  ? 'border-primary-200 bg-primary-50 text-primary-600'
                  : 'border-slate-200 bg-white text-slate-400 hover:border-primary-200 hover:text-primary-600'
              }`}
            >
              <Heart size={16} fill={saved ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>

        {job.matchPercent !== undefined && (
          <div className="mt-3 rounded-md border border-primary-100 bg-gradient-to-r from-primary-50 to-white p-3">
            <MatchScore percent={job.matchPercent} />
            {job.matchReason && <p className="mt-2 text-xs text-slate-600">{job.matchReason}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export function JobCardSkeleton() {
  return (
    <div className="card flex gap-4 p-4">
      <Skeleton className="h-16 w-16 rounded-md" />
      <div className="flex-1 space-y-2.5">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3.5 w-1/3" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}
