import PageBanner from '../components/ui/PageBanner';
import { Sparkles as BannerIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileText, Plus, AlertCircle, Loader2, SearchX, ListFilter, SlidersHorizontal, ChevronDown } from 'lucide-react';
import { cvService, type CVItem, type CVRecommendationsResponse } from '../services/cvService';
import { mapRecommendedJob } from '../services/jobService';
import { useSavedJobs } from '../hooks/useSavedJobs';
import CVUploadModal from '../components/CVUploadModal';
import PreferencesPanel from '../components/PreferencesPanel';
import RecommendationCard, { type RecItem } from '../components/RecommendationCard';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Dialog from '../components/ui/Dialog';
import Skeleton from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import { getMatchTier, MATCH_TIER_LABEL, type MatchTier, type BadgeTone } from '../components/ui/styles';
import { JOB_TYPES } from '../data/filters';
import { useLocations } from '../hooks/useLocations';
import { useMediaQuery } from '../hooks/useMediaQuery';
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

// Xác định kết quả lấy từ đâu (dựa vào meta backend trả về), nói bằng lời dễ hiểu
function sourceOf(meta: Meta, hasParsedSkills: boolean): { label: string; tone: BadgeTone; detail: string } | null {
  if (!meta) return null;
  if (meta.engine === 'deep_learning_vector_pgvector') {
    return { label: 'Mô hình Deep Learning', tone: 'success', detail: 'Xếp hạng theo mức gần nghĩa giữa CV và tin tuyển dụng.' };
  }
  if (meta.fromCache) {
    return { label: 'Kết quả đã lưu', tone: 'info', detail: 'Chưa lấy được kết quả mới từ mô hình nên đang hiện kết quả tính trước đó.' };
  }
  if (meta.model === 'keyword_v1') {
    // Backend chỉ so khớp được khi CV có kỹ năng; không thì trả về tin nổi bật và tin mới
    return hasParsedSkills
      ? { label: 'So khớp từ khóa', tone: 'warning', detail: 'Chưa lấy được kết quả từ mô hình nên tạm so kỹ năng trong CV với thẻ của tin (không có điểm %).' }
      : { label: 'Chưa so khớp được', tone: 'warning', detail: 'Đang hiện tin nổi bật và tin mới, chưa dựa trên CV của bạn.' };
  }
  return { label: meta.model ?? 'Không rõ', tone: 'neutral', detail: '' };
}

/** Mục giải thích cách hệ thống xếp hạng (phục vụ người dùng muốn hiểu sâu và khi bảo vệ đồ án) */
function HowRecommendationWorks({ meta }: { meta: Meta }) {
  const usedModel = meta?.engine === 'deep_learning_vector_pgvector';
  const weights = meta?.preferences?.weights;
  return (
    <details className="card group p-4 text-sm text-slate-700">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold text-slate-900">
        Cách hệ thống gợi ý
        <ChevronDown size={18} aria-hidden="true" className="transition-transform group-open:rotate-180" />
      </summary>
      <ol className="mt-3 list-decimal space-y-2 pl-5">
        <li>Đọc nội dung file CV và nhận diện kỹ năng.</li>
        <li>
          Mô hình học sâu đổi CV và từng tin tuyển dụng thành vector 768 chiều (embedding). Hai văn bản gần nghĩa thì hai vector gần nhau,
          đo bằng độ tương đồng cosine{usedModel && meta?.model ? ` (mô hình ${meta.model}, tìm kiếm bằng pgvector)` : ''}.
        </li>
        <li>Điểm nội dung được cộng thêm khi trùng kỹ năng, và bị trừ nếu tin yêu cầu cấp bậc cao hơn kinh nghiệm trong CV.</li>
        <li>
          Nếu bạn đặt ưu tiên về địa điểm, lương hoặc ngành, các tiêu chí đó được trộn với điểm nội dung theo mức quan trọng bạn chọn
          {usedModel && weights ? ` (hiện tại: nội dung ${weights.content}, địa điểm ${weights.location}, lương ${weights.salary}, ngành ${weights.industry})` : ''}.
        </li>
      </ol>
      <p className="mt-3">
        % phù hợp là mức tương đồng, <strong>không phải xác suất trúng tuyển</strong>. Rất phù hợp: từ 75%. Phù hợp: 50–74%. Có thể phù
        hợp: dưới 50%.
      </p>
      <p className="mt-2">Tin "Tin từ …" chỉ để tham khảo: mở tin để xem bản gốc và ứng tuyển trên trang đó.</p>
    </details>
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
  const [cvsError, setCvsError] = useState(false);
  const [sheet, setSheet] = useState<'filters' | 'prefs' | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const isDesktop = useMediaQuery('(min-width: 1024px)');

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
      .catch(() => setCvsError(true))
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

  const source = sourceOf(meta, cvSkillList.length > 0);
  const filtersActive = tier !== 'all' || kind !== 'all' || type !== 'all' || location !== 'all';

  function clearFilters() {
    setTier('all');
    setKind('all');
    setType('all');
    setLocation('all');
  }

  const sheetFilterCount = [type !== 'all', location !== 'all', sortBy !== 'match'].filter(Boolean).length;

  const onPrefsSaved = () => {
    setSheet(null);
    setReloadKey(k => k + 1);
  };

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

  const cvSelect = (
    <select id="rec-cv" className="input min-w-0 flex-1" value={selectedId} onChange={e => selectCv(e.target.value)}>
      {cvs.map(c => (
        <option key={c.id} value={c.id}>
          {c.file_name}{c.is_primary ? ' (CV chính)' : ''}
        </option>
      ))}
    </select>
  );

  const cvSkillsBlock = cvSkillList.length > 0 && (
    <div className="mt-3">
      <p className="mb-1.5 text-sm font-medium text-slate-600">Kỹ năng nhận diện từ CV</p>
      <ul className="flex flex-wrap gap-1">
        {cvSkillList.slice(0, 12).map(s => (
          <li key={s} className="rounded bg-primary-50 px-2 py-0.5 text-xs text-primary-700">{s}</li>
        ))}
      </ul>
    </div>
  );

  const filterFields = (
    <>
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
    </>
  );

  const showKindChips = kindCounts.direct > 0 && kindCounts.reference > 0;
  const chip = (on: boolean) => `chip shrink-0 ${on ? 'chip-on' : 'chip-off'}`;
  const count = (n: number) => <span className="tabular-nums text-slate-500">{n}</span>;

  return (
    <div className="container-page flex-1 py-4 lg:py-6">
      <PageBanner
        icon={BannerIcon}
        title="Job hợp gu theo CV"
        subtitle={<p className="hidden sm:block">Job nào hợp, hợp vì sao, còn thiếu kỹ năng gì: xem hết ở đây.</p>}
        className="!mb-3 !py-3 sm:!py-6 lg:!mb-5"
      />

      {cvsError ? (
        <div className="card">
          <EmptyState
            icon={<AlertCircle size={24} />}
            title="Không tải được danh sách CV"
            description="Kiểm tra kết nối rồi thử lại."
            action={<Button onClick={() => window.location.reload()}>Thử lại</Button>}
          />
        </div>
      ) : cvs.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<FileText size={24} />}
            title="Bạn chưa thả CV nào"
            description="Tải CV lên (PDF hoặc DOCX) để hệ thống phân tích và gợi ý các việc làm phù hợp."
            action={<Button variant="cv" size="lg" icon={<Plus size={16} />} onClick={() => setUploadOpen(true)}>Thả CV, xem job hợp gu</Button>}
          />
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-6">
          {isDesktop ? (
            <aside className={`space-y-3 self-start ${prefsOpen ? '' : 'sticky top-20'}`}>
              <div className="card p-4">
                <label htmlFor="rec-cv" className="label">CV dùng để gợi ý</label>
                <div className="flex">{cvSelect}</div>
                {cvSkillsBlock}
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="secondary" className="flex-1" icon={<Plus size={14} />} onClick={() => setUploadOpen(true)}>
                    Tải CV mới
                  </Button>
                  <Link to="/profile" className="btn btn-ghost btn-sm">Quản lý CV</Link>
                </div>
              </div>

              <div className="card space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-slate-900">Lọc kết quả</h2>
                  {filtersActive && (
                    <button type="button" className="text-sm font-medium text-primary-700 hover:underline" onClick={clearFilters}>
                      Xóa lọc
                    </button>
                  )}
                </div>
                {filterFields}
              </div>

              <div className="card">
                <button
                  type="button"
                  onClick={() => setPrefsOpen(v => !v)}
                  aria-expanded={prefsOpen}
                  aria-controls="rec-prefs"
                  className="flex w-full items-center justify-between gap-2 rounded-lg p-4 font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  <span className="flex items-center gap-2">
                    <SlidersHorizontal size={16} className="text-primary-600" aria-hidden="true" /> Ưu tiên của bạn
                  </span>
                  <ChevronDown size={18} aria-hidden="true" className={`transition-transform ${prefsOpen ? 'rotate-180' : ''}`} />
                </button>
                {/* Ẩn bằng hidden thay vì gỡ để không mất thay đổi chưa lưu khi thu gọn */}
                <div id="rec-prefs" hidden={!prefsOpen} className="px-4 pb-4">
                  <PreferencesPanel bare applied={meta?.preferences} onSaved={onPrefsSaved} />
                </div>
              </div>
            </aside>
          ) : (
            <div className="space-y-2">
              <div className="flex gap-2">
                <label htmlFor="rec-cv" className="sr-only">CV dùng để gợi ý</label>
                {cvSelect}
                <button type="button" onClick={() => setUploadOpen(true)} className="btn btn-secondary btn-icon h-11 w-11 shrink-0" aria-label="Tải CV mới">
                  <Plus size={18} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setSheet('filters')} aria-haspopup="dialog" className="btn btn-secondary">
                  <ListFilter size={16} aria-hidden="true" /> Bộ lọc{sheetFilterCount > 0 ? ` (${sheetFilterCount})` : ''}
                </button>
                <button type="button" onClick={() => setSheet('prefs')} aria-haspopup="dialog" className="btn btn-secondary">
                  <SlidersHorizontal size={16} aria-hidden="true" /> Ưu tiên của bạn
                </button>
              </div>
            </div>
          )}

          {/* Kết quả */}
          <div className="min-w-0 space-y-3">
            {phase === 'processing' || phase === 'loading' || phase === 'idle' ? (
              <div role="status" className="space-y-3">
                <div className="card flex items-center gap-3 p-4 text-sm text-slate-700">
                  <Loader2 size={18} className="shrink-0 animate-spin text-primary-600" />
                  {phase === 'processing'
                    ? 'CV đang được phân tích, quá trình này có thể mất vài chục giây…'
                    : 'Đang tìm các việc làm phù hợp…'}
                </div>
                {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-48 w-full rounded-lg" />)}
              </div>
            ) : phase === 'error' ? (
              <div className="card" role="alert">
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
                  <div className="text-sm text-slate-600">
                    <Badge tone={source.tone} className="mr-2 align-middle">{source.label}</Badge>
                    <span className="align-middle">{source.detail}</span>
                    {meta?.note && <p className="mt-1 text-amber-800">{meta.note}</p>}
                  </div>
                )}

                {/* Một hàng lọc: mức phù hợp + loại tin */}
                {(hasScores || showKindChips) && (
                  <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:flex-wrap lg:px-0" role="group" aria-label="Lọc nhanh">
                    {hasScores &&
                      (['all', 'high', 'medium', 'low'] as TierFilter[]).map(t => (
                        <button key={t} type="button" onClick={() => setTier(t)} aria-pressed={tier === t} className={chip(tier === t)}>
                          {t === 'all' ? 'Tất cả' : MATCH_TIER_LABEL[t]} {count(tierCounts[t])}
                        </button>
                      ))}
                    {hasScores && showKindChips && <span className="w-px shrink-0 self-stretch bg-slate-300" aria-hidden="true" />}
                    {showKindChips &&
                      ([
                        ['direct', 'Ứng tuyển trên JobsV'],
                        ['reference', 'Tin tham khảo'],
                      ] as [KindFilter, string][]).map(([k, label]) => (
                        <button key={k} type="button" onClick={() => setKind(kind === k ? 'all' : k)} aria-pressed={kind === k} className={chip(kind === k)}>
                          {label} {count(kindCounts[k])}
                        </button>
                      ))}
                  </div>
                )}

                {visible.length === 0 ? (
                  <div className="card">
                    <EmptyState
                      icon={<SearchX size={24} />}
                      title={items.length === 0 ? 'Chưa tìm thấy việc làm phù hợp' : 'Không có kết quả với bộ lọc hiện tại'}
                      description={items.length === 0 ? 'Hãy cập nhật CV với nhiều thông tin kỹ năng hơn hoặc xem tất cả việc làm.' : 'Thử bỏ bớt điều kiện lọc.'}
                      action={
                        <>
                          {filtersActive && <Button onClick={clearFilters}>Xóa lọc</Button>}
                          <Link to="/jobs" className="btn btn-secondary">Xem tất cả việc làm</Link>
                        </>
                      }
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

                <HowRecommendationWorks meta={meta} />
              </>
            )}
          </div>
        </div>
      )}

      <Dialog
        open={!isDesktop && sheet === 'filters'}
        onClose={() => setSheet(null)}
        title="Bộ lọc"
        variant="sheet"
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={clearFilters} disabled={!filtersActive}>Xóa lọc</Button>
            <Button className="flex-1" onClick={() => setSheet(null)}>
              {phase === 'done' ? `Xem ${visible.length} kết quả` : 'Xong'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {filterFields}
          {cvSkillsBlock}
          <Link to="/profile" className="inline-block text-sm font-medium text-primary-700 hover:underline">Quản lý CV</Link>
        </div>
      </Dialog>

      <Dialog open={!isDesktop && sheet === 'prefs'} onClose={() => setSheet(null)} title="Ưu tiên của bạn" variant="sheet">
        <PreferencesPanel bare applied={meta?.preferences} onSaved={onPrefsSaved} />
      </Dialog>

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
