import { Link } from 'react-router-dom';
import { MapPin, Clock, Heart, Banknote, GitCompare, CalendarClock } from 'lucide-react';
import { useCompare, COMPARE_MAX } from '../hooks/useCompare';
import { useToast } from '../context/ToastContext';
import type { Job } from '../data/jobs';
import CompanyLogo from './ui/CompanyLogo';
import FireIcon from './ui/FireIcon';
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
    <div className="card card-interactive reveal group relative flex gap-3 overflow-hidden p-4 before:absolute before:inset-y-0 before:left-0 before:w-1 before:origin-top before:scale-y-0 before:bg-gradient-to-b before:from-primary-600 before:to-emerald-500 before:transition-transform before:duration-300 hover:before:scale-y-100 has-[h3_a:focus-visible]:ring-2 has-[h3_a:focus-visible]:ring-primary-500 sm:gap-4">
      <CompanyLogo logo={job.logo} name={job.company} size="lg" />

      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 text-base font-semibold leading-snug text-slate-900 group-hover:text-primary-700">
          {/* Lớp ::after phủ cả thẻ để giữ vùng bấm, còn bàn phím vẫn đi qua liên kết này */}
          <Link to={`/jobs/${job.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {job.title}
          </Link>
        </h3>
        <p className="mt-0.5 truncate text-sm text-slate-600">{job.company}</p>
        <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-sm font-bold text-emerald-800">
          <Banknote size={15} aria-hidden="true" /> {job.salary}
        </p>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
          <span className="inline-flex items-center gap-1">
            <MapPin size={15} aria-hidden="true" /> {job.location}
          </span>
          {deadline ? (
            <span className={`inline-flex items-center gap-1 ${deadline.level === 'soon' ? 'font-medium text-red-700' : ''}`}>
              <CalendarClock size={15} aria-hidden="true" /> {deadline.text}
            </span>
          ) : (
            posted && (
              <span className="inline-flex items-center gap-1">
                <Clock size={15} aria-hidden="true" /> {posted}
              </span>
            )
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          <div className="flex min-w-[11rem] flex-1 flex-wrap items-center gap-1.5">
            <Badge tone={JOB_TYPE_TONE[job.type] ?? 'neutral'}>{job.type}</Badge>
            {job.isReference ? (
              <Badge>{job.sourceSite ? `Tin từ ${SITE_LABEL[job.sourceSite] ?? job.sourceSite}` : 'Tin tham khảo'}</Badge>
            ) : (
              <Badge tone="primary">Ứng tuyển trên JobsV</Badge>
            )}
            {job.isHot ? <Badge tone="danger" icon={<FireIcon />}>Tuyển gấp</Badge> : job.isNew && <Badge tone="success">Mới</Badge>}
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
            className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${
              comparing
                ? 'border-primary-200 bg-primary-50 text-primary-600'
                : 'border-slate-200 bg-white text-slate-500 hover:border-primary-200 hover:text-primary-600'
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
              className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border disabled:opacity-50 ${
                saved
                  ? 'border-primary-200 bg-primary-50 text-primary-600'
                  : 'border-slate-200 bg-white text-slate-500 hover:border-primary-200 hover:text-primary-600'
              }`}
            >
              <Heart size={16} fill={saved ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>

        {job.matchPercent !== undefined && (
          <div className="mt-3 border-t border-slate-100 pt-3">
            <MatchScore percent={job.matchPercent} />
            {job.matchReason && <p className="mt-2 text-sm text-slate-600">{job.matchReason}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export function JobCardSkeleton() {
  return (
    <div className="card flex gap-4 p-4">
      <Skeleton className="h-12 w-12 rounded-md sm:h-16 sm:w-16" />
      <div className="flex-1 space-y-2.5">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3.5 w-1/3" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}
