// Thẻ gợi ý: việc nào hợp (một chỉ báo mức phù hợp), còn thiếu kỹ năng gì, và vì sao (bấm để mở)
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Check, ChevronDown, Heart, MapPin, Plus } from 'lucide-react';
import CompanyLogo from './ui/CompanyLogo';
import Badge from './ui/Badge';
import MatchScore from './ui/MatchScore';
import { JOB_TYPE_TONE } from './ui/styles';
import { SITE_LABEL } from '../data/filters';
import type { Job } from '../data/jobs';

export interface RecItem {
  job: Job;
  matched: string[];
  missing: string[];
  /** Số kỹ năng tin yêu cầu / số kỹ năng nhận diện được trong CV */
  jobSkillCount: number;
  cvSkillCount: number;
  /** true: kỹ năng trích từ văn bản (ML); false: so với tag của tin */
  fromText: boolean;
}

/** Dưới ngưỡng này, danh sách "còn thiếu" có thể chưa đầy đủ vì CV ít kỹ năng được nhận diện */
const MIN_CV_SKILLS = 3;

const CRITERIA_LABELS: ['content' | 'location' | 'salary' | 'industry', string][] = [
  ['content', 'Nội dung'],
  ['location', 'Địa điểm'],
  ['salary', 'Lương'],
  ['industry', 'Ngành'],
];

interface Props {
  item: RecItem;
  hasCvSkills: boolean;
  saved: boolean;
  savePending: boolean;
  onToggleSave: (id: string) => void;
}

export default function RecommendationCard({ item, hasCvSkills, saved, savePending, onToggleSave }: Props) {
  const { job, matched, missing, jobSkillCount, cvSkillCount, fromText } = item;
  const [open, setOpen] = useState(false);
  const whyId = useId();
  const percent = job.matchPercent;
  const criteria = CRITERIA_LABELS.filter(([key]) => job.criteria?.[key] !== undefined);
  const hasWhy = !!job.matchReason || criteria.length > 0;

  return (
    <article className="card card-interactive reveal p-4 sm:p-5">
      <div className="flex gap-3 sm:gap-4">
        <CompanyLogo logo={job.logo} name={job.company} size="lg" />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-base font-semibold leading-snug text-slate-900">
            <Link to={`/jobs/${job.id}`} className="hover:text-primary-700">
              {job.title}
            </Link>
          </h3>
          <p className="mt-0.5 truncate text-sm text-slate-600">{job.company}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
              <Banknote size={15} aria-hidden="true" /> {job.salary}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin size={15} aria-hidden="true" /> {job.location}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <Badge tone={JOB_TYPE_TONE[job.type] ?? 'neutral'}>{job.type}</Badge>
        {job.isReference ? (
          <Badge>{job.sourceSite ? `Tin từ ${SITE_LABEL[job.sourceSite] ?? job.sourceSite}` : 'Tin tham khảo'}</Badge>
        ) : (
          <Badge tone="primary">Ứng tuyển trên JobsV</Badge>
        )}
      </div>

      {percent !== undefined && (
        <MatchScore
          percent={percent}
          className="mt-3"
          warning={hasCvSkills && jobSkillCount > 0 && matched.length === 0 ? 'Chưa khớp kỹ năng nào' : undefined}
        />
      )}

      <div className="mt-3">
        {hasCvSkills && jobSkillCount === 0 ? (
          <p className="text-sm text-slate-600">Tin này không nêu rõ kỹ năng cụ thể nên chưa so sánh được.</p>
        ) : hasCvSkills ? (
          <>
            <p className="text-sm font-semibold text-slate-900">
              Khớp {matched.length}/{matched.length + missing.length} kỹ năng
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5 text-sm">
              {matched.map(s => (
                <li key={s} className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-800 ring-1 ring-inset ring-emerald-200">
                  <Check size={14} aria-hidden="true" />
                  <span className="sr-only">Đã có: </span>
                  {s}
                </li>
              ))}
              {missing.map(s => (
                <li key={s} className="inline-flex items-center gap-1 rounded-md border border-dashed border-amber-400 bg-amber-50 px-2 py-0.5 text-amber-800">
                  <Plus size={14} aria-hidden="true" />
                  <span className="sr-only">Còn thiếu: </span>
                  {s}
                </li>
              ))}
            </ul>
            {fromText && missing.length > 0 && cvSkillCount < MIN_CV_SKILLS && (
              <p className="mt-1.5 text-sm text-slate-600">
                Chỉ nhận diện được {cvSkillCount} kỹ năng trong CV nên phần còn thiếu có thể chưa chính xác.
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-slate-600">CV chưa có dữ liệu kỹ năng nên chưa so sánh được kỹ năng.</p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        {hasWhy && (
          <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} aria-controls={whyId} className="btn btn-ghost btn-sm -ml-2 px-2">
            Vì sao gợi ý?
            <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => onToggleSave(job.id)}
            disabled={savePending}
            aria-pressed={saved}
            aria-label={`${saved ? 'Bỏ lưu' : 'Lưu'}: ${job.title}`}
            className={`btn btn-sm ${saved ? 'btn-outline' : 'btn-secondary'}`}
          >
            <Heart size={15} fill={saved ? 'currentColor' : 'none'} />
            <span className="hidden sm:inline">{saved ? 'Đã lưu' : 'Lưu tin'}</span>
          </button>
          <Link to={`/jobs/${job.id}`} className="btn btn-primary btn-sm">
            {job.isReference ? 'Xem chi tiết' : 'Xem & ứng tuyển'}
          </Link>
        </div>
      </div>

      {hasWhy && (
        <div id={whyId} hidden={!open} className="mt-3 rounded-md bg-slate-50 p-3.5">
          {job.matchReason && <p className="text-sm text-slate-700">{job.matchReason}</p>}
          {criteria.length > 0 && (
            <dl className="mt-2 space-y-2 text-sm">
              {criteria.map(([key, label]) => {
                const v = job.criteria![key]!;
                return (
                  <div key={key} className="grid grid-cols-[5.5rem_minmax(0,1fr)_3rem] items-center gap-2">
                    <dt className="text-slate-600">{label}</dt>
                    <dd className="h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                      <div className="h-full rounded-full bg-primary-600" style={{ width: `${v}%` }} />
                    </dd>
                    <dd className="text-right tabular-nums text-slate-900">{v}%</dd>
                  </div>
                );
              })}
            </dl>
          )}
        </div>
      )}
    </article>
  );
}
