import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileText, Plus, Info, AlertCircle, Loader2, Sparkles, SearchX, MapPin, Banknote, Heart, CheckCircle2, CircleDashed } from 'lucide-react';
import { cvService, type CVItem, type CVRecommendationsResponse } from '../services/cvService';
import { mapRecommendedJob } from '../services/jobService';
import { useSavedJobs } from '../hooks/useSavedJobs';
import CVUploadModal from '../components/CVUploadModal';
import PreferencesPanel from '../components/PreferencesPanel';
import CompanyLogo from '../components/ui/CompanyLogo';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import MatchScore from '../components/ui/MatchScore';
import Skeleton from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import { JOB_TYPE_TONE, getMatchTier, MATCH_TIER_LABEL, type MatchTier, type BadgeTone } from '../components/ui/styles';
import { JOB_TYPES, SITE_LABEL } from '../data/filters';
import { useLocations } from '../hooks/useLocations';
import { matchesCity } from '../utils/location';
import type { Job } from '../data/jobs';

type Meta = CVRecommendationsResponse['meta'];
type TierFilter = 'all' | MatchTier;
/** direct = nhà tuyển dụng đăng trên JobsV (ứng tuyển được), reference = tin tham khảo */
type KindFilter = 'all' | 'direct' | 'reference';

/** Chuẩn hóa tên kỹ năng để "ReactJS", "React.js" và "react" được coi là một */
function skillKey(s: string): string {
  const k = s.trim().toLowerCase().replace(/[\s.\-_]+/g, '');
  const noJs = k.replace(/js$/, '');
  return noJs || k; // "js" đứng một mình thì giữ nguyên
}
type SortKey = 'match' | 'skills';

const LIMIT = 20;

// Điểm thành phần hiển thị trên thẻ khi có tiêu chí cá nhân hóa đang bật
const CRITERIA_LABELS: ['content' | 'location' | 'salary' | 'industry', string][] = [
  ['content', 'Nội dung'],
  ['location', 'Địa điểm'],
  ['salary', 'Lương'],
  ['industry', 'Ngành'],
];

// Xác định kết quả lấy từ đâu (dựa vào meta backend trả về)
function sourceOf(meta: Meta): { label: string; tone: BadgeTone; detail: string } | null {
  if (!meta) return null;
  if (meta.engine === 'deep_learning_vector_pgvector') {
    return { label: 'Mô hình Deep Learning', tone: 'success', detail: 'Tính độ tương đồng cosine giữa vector CV và vector công việc.' };
  }
  if (meta.fromCache) {
    return { label: 'Kết quả đã lưu', tone: 'info', detail: 'Kết quả gợi ý đã tính trước đó cho CV này.' };
  }
  if (meta.model === 'keyword_v1') {
    return { label: 'So khớp từ khóa', tone: 'warning', detail: 'ML service chưa chạy nên tạm so khớp kỹ năng với tag công việc (không có điểm %).' };
  }
  return { label: meta.model ?? 'Không rõ', tone: 'neutral', detail: '' };
}

interface RecItem {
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

function RecommendationCard({
  item,
  hasCvSkills,
  saved,
  savePending,
  onToggleSave,
}: {
  item: RecItem;
  hasCvSkills: boolean;
  saved: boolean;
  savePending: boolean;
  onToggleSave: (id: string) => void;
}) {
  const { job, matched, missing, jobSkillCount, cvSkillCount, fromText } = item;
  const percent = job.matchPercent;

  return (
    <div className="card p-4 sm:p-5">
      <div className="flex gap-4">
        <CompanyLogo logo={job.logo} name={job.company} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="line-clamp-2 font-semibold leading-snug text-slate-900">
                <Link to={`/jobs/${job.id}`} className="hover:text-primary-700">
                  {job.title}
                </Link>
              </h3>
              <p className="mt-0.5 truncate text-sm text-slate-500">{job.company}</p>
            </div>
            {percent !== undefined && (
              <div className="shrink-0 text-right">
                <p className="text-2xl font-bold leading-none text-slate-900 tabular-nums">{Math.round(percent)}%</p>
                <p className="mt-1 text-xs text-slate-500">phù hợp</p>
              </div>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 font-semibold text-primary-700"><Banknote size={14} /> {job.salary}</span>
            <span className="inline-flex items-center gap-1"><MapPin size={14} /> {job.location}</span>
            <Badge tone={JOB_TYPE_TONE[job.type] ?? 'neutral'}>{job.type}</Badge>
            {job.isReference && (
              <Badge>{job.sourceSite ? `Tin từ ${SITE_LABEL[job.sourceSite] ?? job.sourceSite}` : 'Tin tham khảo'}</Badge>
            )}
          </div>
        </div>
      </div>

      {/* Giải thích mức độ phù hợp */}
      <div className="mt-4 space-y-3 rounded-md border border-slate-100 bg-slate-50 p-3.5">
        {percent !== undefined && <MatchScore percent={percent} />}

        {job.matchReason && <p className="text-sm text-slate-700">{job.matchReason}</p>}

        {job.criteria && Object.keys(job.criteria).length > 1 && (
          <div className="flex flex-wrap gap-1.5 text-xs">
            {CRITERIA_LABELS.map(([key, label]) => {
              const v = job.criteria?.[key];
              if (v === undefined) return null;
              const tone = v >= 70 ? 'text-emerald-700 ring-emerald-200 bg-emerald-50' : v >= 40 ? 'text-slate-600 ring-slate-200 bg-white' : 'text-amber-700 ring-amber-200 bg-amber-50';
              return (
                <span key={key} className={`rounded px-2 py-0.5 ring-1 ring-inset ${tone}`}>
                  {label} {v}%
                </span>
              );
            })}
          </div>
        )}

        {hasCvSkills && jobSkillCount === 0 ? (
          <p className="text-xs text-slate-400">Tin này không nêu rõ kỹ năng cụ thể nên chưa so sánh được.</p>
        ) : hasCvSkills ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 flex items-center gap-1 text-xs font-medium text-slate-600">
                <CheckCircle2 size={13} className="text-emerald-600" /> Kỹ năng trùng khớp ({matched.length})
              </p>
              {matched.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {matched.map(s => (
                    <span key={s} className="rounded bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700 ring-1 ring-inset ring-emerald-200">{s}</span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">CV chưa có kỹ năng nào tin yêu cầu.</p>
              )}
            </div>
            <div>
              <p className="mb-1.5 flex items-center gap-1 text-xs font-medium text-slate-600">
                <CircleDashed size={13} className="text-slate-400" /> Kỹ năng tin yêu cầu, CV chưa có ({missing.length})
              </p>
              {missing.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {missing.map(s => (
                    <span key={s} className="rounded bg-white px-2 py-0.5 text-xs text-slate-600 ring-1 ring-inset ring-slate-200">{s}</span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-emerald-700">CV đã đáp ứng đủ kỹ năng tin nêu.</p>
              )}
              {fromText && missing.length > 0 && cvSkillCount < MIN_CV_SKILLS && (
                <p className="mt-1.5 text-xs text-slate-400">
                  Chỉ nhận diện được {cvSkillCount} kỹ năng trong CV nên danh sách này có thể chưa đầy đủ.
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400">CV chưa có dữ liệu kỹ năng nên không so sánh được kỹ năng với tin tuyển dụng.</p>
        )}
      </div>

      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => onToggleSave(job.id)}
          disabled={savePending}
          className={`btn btn-sm ${saved ? 'btn-outline' : 'btn-secondary'}`}
        >
          <Heart size={14} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Đã lưu' : 'Lưu tin'}
        </button>
        <Link to={`/jobs/${job.id}`} className="btn btn-primary btn-sm">
          {job.isReference ? 'Xem chi tiết' : 'Xem chi tiết & ứng tuyển'}
        </Link>
      </div>
    </div>
  );
}

export default function RecommendationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlCvId = searchParams.get('cvId') ?? '';

  const [cvs, setCvs] = useState<CVItem[]>([]);
  const [cvsLoading, setCvsLoading] = useState(true);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [meta, setMeta] = useState<Meta>();
  const [phase, setPhase] = useState<'idle' | 'processing' | 'loading' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);

  const locations = useLocations();
  const [tier, setTier] = useState<TierFilter>('all');
  const [kind, setKind] = useState<KindFilter>('all');
  const [type, setType] = useState('all');
  const [location, setLocation] = useState('all');
  const [sortBy, setSortBy] = useState<SortKey>('match');

  const { isSaved, isPending, toggle } = useSavedJobs();
  const [reloadKey, setReloadKey] = useState(0); // tăng lên để tải lại
  const [activeCv, setActiveCv] = useState<CVItem | null>(null); // CV sau khi phân tích xong

  // Lấy danh sách CV của người dùng
  useEffect(() => {
    cvService
      .getMyCVs()
      .then(list => setCvs(list))
      .catch(() => setCvs([]))
      .finally(() => setCvsLoading(false));
  }, []);

  // CV đang chọn: lấy theo URL, nếu không có thì lấy CV chính hoặc CV đầu tiên
  let selectedCv = cvs.find(c => c.id === urlCvId);
  if (!selectedCv) selectedCv = cvs.find(c => c.is_primary) || cvs[0];
  const selectedId = selectedCv?.id;

  // Mỗi khi đổi CV thì gọi API lấy gợi ý
  useEffect(() => {
    const cv = cvs.find(c => c.id === selectedId);
    if (!cv) return;
    let cancelled = false;

    async function loadRecommendations(cvItem: CVItem) {
      setError('');
      try {
        let current = cvItem;
        // CV vừa tải lên thì phải chờ ML service phân tích xong
        if (cvItem.status === 'uploaded' || cvItem.status === 'parsing') {
          setPhase('processing');
          current = await cvService.waitUntilProcessed(cvItem.id);
        }
        if (cancelled) return;
        setActiveCv(current);

        if (current.status === 'error') {
          setPhase('error');
          setError('Không phân tích được CV này (có thể là file ảnh scan). Hãy bấm "Phân tích lại" trong trang Hồ sơ, hoặc thử file PDF/DOCX khác.');
          return;
        }

        setPhase('loading');
        const res = await cvService.getRecommendations(current.id, LIMIT);
        if (cancelled) return;
        setJobs((res.data || []).map(mapRecommendedJob));
        setMeta(res.meta);
        setPhase('done');
      } catch {
        if (cancelled) return;
        setPhase('error');
        setError('Không lấy được danh sách gợi ý. Vui lòng thử lại.');
      }
    }

    loadRecommendations(cv);
    return () => {
      cancelled = true; // bỏ qua kết quả cũ nếu người dùng đổi CV khác
    };
  }, [selectedId, cvs, reloadKey]);

  // Kỹ năng của CV (ưu tiên bản đã phân tích xong)
  const cvForSkills = activeCv && activeCv.id === selectedId ? activeCv : selectedCv;
  const cvSkillList = cvForSkills?.parsed_data?.skills ?? [];
  const cvSkills = cvSkillList.map(skillKey);

  // So sánh kỹ năng trong CV với tag của từng việc làm
  // Ưu tiên kết quả ML (trích kỹ năng từ toàn văn CV và phần yêu cầu của tin); không có thì so tag như trước
  const items: RecItem[] = jobs.map(job => {
    const a = job.skillAnalysis;
    if (a?.analyzed) {
      return { job, matched: a.matched, missing: a.missing, jobSkillCount: a.jobSkills.length, cvSkillCount: a.cvSkillCount, fromText: true };
    }
    const matched = job.tags.filter(tag => cvSkills.includes(skillKey(tag)));
    const missing = job.tags.filter(tag => !cvSkills.includes(skillKey(tag)));
    return { job, matched, missing, jobSkillCount: job.tags.length, cvSkillCount: cvSkills.length, fromText: false };
  });

  // Đếm theo loại tin: ứng tuyển được trên JobsV hay chỉ là tin tham khảo
  const kindCounts = { all: items.length, direct: 0, reference: 0 };
  for (const i of items) kindCounts[i.job.isReference ? 'reference' : 'direct']++;

  const hasScores = items.some(i => i.job.matchPercent !== undefined);

  // Đếm số việc làm theo từng mức độ phù hợp
  const tierCounts = { all: items.length, high: 0, medium: 0, low: 0 };
  for (const i of items) {
    if (i.job.matchPercent !== undefined) tierCounts[getMatchTier(i.job.matchPercent)]++;
  }

  // Lọc theo mức độ, hình thức, địa điểm
  let visible = items.filter(i => {
    if (tier !== 'all' && (i.job.matchPercent === undefined || getMatchTier(i.job.matchPercent) !== tier)) return false;
    if (kind === 'direct' && i.job.isReference) return false;
    if (kind === 'reference' && !i.job.isReference) return false;
    if (type !== 'all' && i.job.type !== type) return false;
    if (location !== 'all' && !matchesCity(i.job.location, location)) return false;
    return true;
  });
  // API đã sắp xếp theo độ phù hợp, chỉ sắp xếp lại khi chọn "kỹ năng trùng"
  if (sortBy === 'skills') {
    visible = [...visible].sort((a, b) => b.matched.length - a.matched.length);
  }

  const source = sourceOf(meta);
  const filtersActive = tier !== 'all' || kind !== 'all' || type !== 'all' || location !== 'all';

  function selectCv(id: string) {
    setTier('all');
    setKind('all');
    setSearchParams({ cvId: id });
  }

  // ─── Render ──────────────────────────────────────────────────────────────
  if (cvsLoading) {
    return (
      <div className="container-page flex-1 space-y-3 py-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="container-page flex-1 py-6">
      <div className="mb-5 flex flex-col gap-1">
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Việc làm gợi ý theo CV</h1>
        <p className="text-sm text-slate-500">Danh sách việc làm được hệ thống xếp hạng theo mức độ phù hợp với nội dung CV của bạn.</p>
      </div>

      {cvs.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<FileText size={24} />}
            title="Bạn chưa có CV nào"
            description="Tải CV lên (PDF hoặc DOCX) để hệ thống phân tích và gợi ý các việc làm phù hợp."
            action={<Button icon={<Plus size={16} />} onClick={() => setUploadOpen(true)}>Tải CV lên</Button>}
          />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          {/* Cột trái: chọn CV + bộ lọc */}
          <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
            <div className="card p-4">
              <label htmlFor="rec-cv" className="label">CV dùng để gợi ý</label>
              <select id="rec-cv" className="input" value={selectedId} onChange={e => selectCv(e.target.value)}>
                {cvs.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.file_name}{c.is_primary ? ' (CV chính)' : ''}
                  </option>
                ))}
              </select>
              {cvSkillList.length > 0 && (
                <div className="mt-3">
                  <p className="mb-1.5 text-xs font-medium text-slate-500">Kỹ năng nhận diện từ CV</p>
                  <div className="flex flex-wrap gap-1">
                    {cvSkillList.slice(0, 12).map(s => (
                      <span key={s} className="rounded bg-primary-50 px-2 py-0.5 text-xs text-primary-700">{s}</span>
                    ))}
                  </div>
                </div>
              )}
              <div className="mt-4 flex gap-2">
                <Button size="sm" variant="secondary" className="flex-1" icon={<Plus size={14} />} onClick={() => setUploadOpen(true)}>
                  Tải CV mới
                </Button>
                <Link to="/profile" className="btn btn-ghost btn-sm">Quản lý CV</Link>
              </div>
            </div>

            <div className="card space-y-4 p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-slate-900">Lọc kết quả</h2>
                {filtersActive && (
                  <button
                    type="button"
                    className="text-sm font-medium text-primary-600 hover:underline"
                    onClick={() => { setTier('all'); setKind('all'); setType('all'); setLocation('all'); }}
                  >
                    Xóa lọc
                  </button>
                )}
              </div>
              <div>
                <label htmlFor="rec-type" className="label">Hình thức</label>
                <select id="rec-type" className="input" value={type} onChange={e => setType(e.target.value)}>
                  {JOB_TYPES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="rec-loc" className="label">Địa điểm</label>
                <select id="rec-loc" className="input" value={location} onChange={e => setLocation(e.target.value)}>
                  {locations.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="rec-sort" className="label">Sắp xếp</label>
                <select id="rec-sort" className="input" value={sortBy} onChange={e => setSortBy(e.target.value as SortKey)}>
                  <option value="match">Độ phù hợp cao nhất</option>
                  <option value="skills">Nhiều kỹ năng trùng nhất</option>
                </select>
              </div>
            </div>

            <PreferencesPanel applied={meta?.preferences} onSaved={() => setReloadKey(k => k + 1)} />
          </aside>

          {/* Kết quả */}
          <div className="min-w-0 space-y-4">
            {phase === 'processing' || phase === 'loading' || phase === 'idle' ? (
              <>
                <div className="card flex items-center gap-3 p-4 text-sm text-slate-600">
                  <Loader2 size={18} className="animate-spin text-primary-600" />
                  {phase === 'processing'
                    ? 'CV đang được phân tích, quá trình này có thể mất vài chục giây…'
                    : 'Đang tìm các việc làm phù hợp…'}
                </div>
                {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-48 w-full rounded-lg" />)}
              </>
            ) : phase === 'error' ? (
              <div className="card">
                <EmptyState
                  icon={<AlertCircle size={24} />}
                  title="Không thể hiển thị gợi ý"
                  description={error}
                  action={
                    <>
                      <Button onClick={() => setReloadKey(reloadKey + 1)}>Thử lại</Button>
                      <Button variant="secondary" onClick={() => setUploadOpen(true)}>Tải CV khác</Button>
                    </>
                  }
                />
              </div>
            ) : (
              <>
                {/* Nguồn kết quả */}
                {source && (
                  <div className="card flex items-start gap-3 p-4">
                    <Sparkles size={18} className="mt-0.5 shrink-0 text-primary-600" />
                    <div className="text-sm">
                      <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                        Nguồn gợi ý: <Badge tone={source.tone}>{source.label}</Badge>
                      </p>
                      {source.detail && <p className="mt-1 text-slate-500">{source.detail}</p>}
                      {meta?.note && <p className="mt-1 text-amber-700">{meta.note}</p>}
                    </div>
                  </div>
                )}

                {/* Loại tin: ứng tuyển trực tiếp hay tin tham khảo */}
                {kindCounts.direct > 0 && kindCounts.reference > 0 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {([
                      ['all', 'Tất cả'],
                      ['direct', 'Ứng tuyển trên JobsV'],
                      ['reference', 'Tin tham khảo'],
                    ] as [KindFilter, string][]).map(([k, label]) => {
                      const on = kind === k;
                      return (
                        <button key={k} type="button" onClick={() => setKind(k)} className={`chip shrink-0 ${on ? 'chip-on' : 'chip-off'}`}>
                          {label}
                          <span className={`rounded-full px-1.5 text-xs ${on ? 'bg-primary-100' : 'bg-slate-100'}`}>{kindCounts[k]}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Phân loại theo mức độ phù hợp */}
                {hasScores && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {(['all', 'high', 'medium', 'low'] as TierFilter[]).map(t => {
                      const on = tier === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTier(t)}
                          className={`chip shrink-0 ${on ? 'chip-on' : 'chip-off'}`}
                        >
                          {t === 'all' ? 'Tất cả' : MATCH_TIER_LABEL[t]}
                          {t === 'high' && <span className="text-xs text-slate-400">≥75%</span>}
                          {t === 'medium' && <span className="text-xs text-slate-400">50–74%</span>}
                          {t === 'low' && <span className="text-xs text-slate-400">&lt;50%</span>}
                          <span className={`rounded-full px-1.5 text-xs ${on ? 'bg-primary-100' : 'bg-slate-100'}`}>{tierCounts[t]}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {visible.length === 0 ? (
                  <div className="card">
                    <EmptyState
                      icon={<SearchX size={24} />}
                      title={items.length === 0 ? 'Chưa tìm thấy việc làm phù hợp' : 'Không có kết quả với bộ lọc hiện tại'}
                      description={items.length === 0 ? 'Hãy cập nhật CV với nhiều thông tin kỹ năng hơn hoặc xem tất cả việc làm.' : 'Thử bỏ bớt điều kiện lọc.'}
                      action={<Link to="/jobs" className="btn btn-secondary">Xem tất cả việc làm</Link>}
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visible.map(item => (
                      <RecommendationCard
                        key={item.job.id}
                        item={item}
                        hasCvSkills={item.fromText || cvSkills.length > 0}
                        saved={isSaved(item.job.id)}
                        savePending={isPending(item.job.id)}
                        onToggleSave={toggle}
                      />
                    ))}
                  </div>
                )}

                {/* Ghi chú */}
                <div className="flex gap-3 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
                  <Info size={18} className="mt-0.5 shrink-0 text-slate-400" />
                  <p>
                    <b>Ghi chú:</b> % phù hợp là độ tương đồng giữa nội dung CV và mô tả công việc. Rất phù hợp: từ 75%,
                    Phù hợp: 50–74%, Có thể phù hợp: dưới 50%. Các tin &quot;Tin từ …&quot; chỉ để tham khảo: bấm vào
                    tin để xem bản gốc và ứng tuyển trên trang đó.
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <CVUploadModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onSuccess={cv => {
          setCvs(list => [cv, ...list.filter(c => c.id !== cv.id)]);
          selectCv(cv.id);
        }}
      />
    </div>
  );
}
