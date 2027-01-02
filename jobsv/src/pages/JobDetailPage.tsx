import { useEffect, useState } from 'react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  ChevronRight,
  MapPin,
  Banknote,
  CalendarClock,
  Heart,
  CheckCircle2,
  FileText,
  Plus,
  Briefcase,
  Users,
  Building2,
  Globe,
  Clock,
  SearchX,
  Info,
  ExternalLink,
  Link2,
  Pencil,
} from 'lucide-react';
import { addRecentJob } from '../utils/recentJobs';
import { jobService } from '../services/jobService';
import { api, ApiError } from '../services/api';
import { cvService, type CVItem } from '../services/cvService';
import CVUploadModal from '../components/CVUploadModal';
import JobCard from '../components/JobCard';
import CompanyLogo from '../components/ui/CompanyLogo';
import FireIcon from '../components/ui/FireIcon';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Skeleton from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import { JOB_TYPE_TONE } from '../components/ui/styles';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSavedJobs } from '../hooks/useSavedJobs';
import { useBottomBar } from '../hooks/useBottomBar';
import { applicationService, type ApplicationStatus } from '../services/applicationService';
import { APPLICATION_STATUS } from '../data/applicationStatus';
import { LEVEL_LABEL, SITE_LABEL } from '../data/filters';
import { formatDate, timeAgo, deadlineInfo } from '../utils/format';
import type { Job } from '../data/jobs';

function InfoItem({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: React.ReactNode; tone: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-sm text-slate-600">{label}</p>
        <p className="text-sm font-semibold text-slate-900">{value}</p>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-slate-100 pt-5 first:border-t-0 first:pt-0">
      <h3 className="mb-3 border-l-4 border-primary-600 pl-3 font-semibold text-slate-900">{title}</h3>
      {children}
    </div>
  );
}

/** Đoạn văn dài (tin crawl thường rất dài) được thu gọn kèm nút "Xem thêm" */
function ExpandableText({ text, limit = 900 }: { text: string; limit?: number }) {
  const [open, setOpen] = useState(false);
  const long = text.length > limit;
  return (
    <div>
      <p
        className="whitespace-pre-line text-sm leading-relaxed text-slate-700"
        style={
          long && !open
            ? { display: '-webkit-box', WebkitLineClamp: 14, WebkitBoxOrient: 'vertical', overflow: 'hidden' }
            : undefined
        }
      >
        {text}
      </p>
      {long && (
        <button type="button" onClick={() => setOpen(v => !v)} className="mt-2 text-sm font-medium text-primary-600 hover:underline">
          {open ? 'Thu gọn' : 'Xem thêm'}
        </button>
      )}
    </div>
  );
}

function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((it, i) => (
        <li key={i} className="flex gap-2 text-sm leading-relaxed text-slate-700">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-primary-600" />
          {it}
        </li>
      ))}
    </ul>
  );
}

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();
  const toast = useToast();
  const saved = useSavedJobs();
  const actionBarRef = useBottomBar('--action-h');

  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [applied, setApplied] = useState(false);
  const [applyLoading, setApplyLoading] = useState(false);
  const [applyError, setApplyError] = useState('');
  const [userCvs, setUserCvs] = useState<CVItem[]>([]);
  const [selectedCvId, setSelectedCvId] = useState<string>('');
  const [cvModalOpen, setCvModalOpen] = useState(false);
  const [appliedStatus, setAppliedStatus] = useState<ApplicationStatus | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setApplied(false);
    setApplyError('');
    jobService.getJobById(id).then(j => {
      if (cancelled) return;
      setJob(j ?? null);
      if (j) addRecentJob(j);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Đã ứng tuyển job này chưa? (tránh để người dùng bấm rồi mới nhận lỗi 409)
  useEffect(() => {
    if (!isAuthenticated || !id) return;
    let cancelled = false;
    applicationService
      .getMyApplications()
      .then(apps => {
        if (cancelled) return;
        const found = apps.find(a => String(a.job_id) === String(id));
        setAppliedStatus(found ? found.status : null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, id]);

  useEffect(() => {
    if (!isAuthenticated) return;
    cvService
      .getMyCVs()
      .then(cvs => {
        setUserCvs(cvs);
        const primary = cvs.find(c => c.is_primary) || cvs[0];
        if (primary) setSelectedCvId(primary.id);
      })
      .catch(() => {});
  }, [isAuthenticated]);

  async function handleApply() {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } });
      return;
    }
    setApplyLoading(true);
    setApplyError('');
    try {
      await api.post(`/users/apply/${id}`, { cvId: selectedCvId || undefined });
      setApplied(true);
      setAppliedStatus('pending');
      toast.success('Ứng tuyển thành công! Nhà tuyển dụng sẽ liên hệ với bạn.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // Backend báo đã ứng tuyển rồi
        setApplied(true);
        setAppliedStatus(s => s ?? 'pending');
        toast.info(err.message);
        return;
      }
      setApplyError(err instanceof ApiError ? err.message : 'Có lỗi xảy ra. Vui lòng thử lại.');
    } finally {
      setApplyLoading(false);
    }
  }

  async function handleCopyLink() {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Đã sao chép liên kết tin tuyển dụng.');
    } catch {
      // Trình duyệt chặn clipboard: hiện hộp thoại để người dùng tự sao chép
      window.prompt('Sao chép liên kết:', url);
    }
  }

  if (loading) {
    return (
      <div className="container-page flex-1 py-6">
        <Skeleton className="mb-4 h-4 w-64" />
        <div className="card space-y-4 p-6">
          <div className="flex gap-4">
            <Skeleton className="h-16 w-16 rounded-md" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          </div>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="container-page flex-1 py-10">
        <div className="card">
          <EmptyState
            icon={<SearchX size={24} />}
            title="Job này không còn ở đây"
            description="Tin tuyển dụng có thể đã hết hạn hoặc bị gỡ."
            action={<Link to="/jobs" className="btn btn-primary">Xem việc làm khác</Link>}
          />
        </div>
      </div>
    );
  }

  const isSaved = saved.isSaved(job.id);
  const deadlineLeft = deadlineInfo(job.deadline);
  const deadline = deadlineLeft ? `${formatDate(job.deadline)} (${deadlineLeft.text.toLowerCase()})` : formatDate(job.deadline);
  const info = job.companyInfo;
  const related = job.relatedJobs ?? [];
  const hasApplied = applied || (isAuthenticated && appliedStatus !== null);
  // Tin tham khảo từ dataset chưa có nhà tuyển dụng nhận hồ sơ → chỉ cho lưu tin
  const isReference = Boolean(job.isReference);
  const siteName = job.sourceSite ? SITE_LABEL[job.sourceSite] ?? job.sourceSite : undefined;
  // Chỉ mở link http(s) để tránh javascript: từ dữ liệu crawl
  const sourceUrl = job.sourceUrl && /^https?:\/\//i.test(job.sourceUrl) ? job.sourceUrl : undefined;

  return (
    <div className="container-page flex-1 py-6">
      {/* Breadcrumb */}
      <nav className="mb-4 flex items-center gap-1 text-sm text-slate-500" aria-label="Breadcrumb">
        <Link to="/" className="shrink-0 whitespace-nowrap hover:text-primary-700">Trang chủ</Link>
        <ChevronRight size={14} className="shrink-0" />
        <Link to="/jobs" className="shrink-0 whitespace-nowrap hover:text-primary-700">Việc làm</Link>
        <ChevronRight size={14} className="shrink-0" />
        <span className="truncate text-slate-700">{job.title}</span>
        {user?.role === 'admin' && !isReference && (
          <Link to={`/employer/jobs/${job.id}/edit`} className="btn btn-secondary btn-sm ml-auto shrink-0">
            <Pencil size={14} /> Sửa tin
          </Link>
        )}
      </nav>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          {/* Tổng quan + ứng tuyển */}
          <div className="card relative animate-fade-up overflow-hidden p-5 shadow-soft-md sm:p-6">
            <span className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-primary-600 via-emerald-500 to-lime-400" aria-hidden="true" />
            <div className="flex gap-4">
              <CompanyLogo logo={job.logo} name={job.company} size="lg" />
              <div className="min-w-0 flex-1">
                <h1 className="text-xl font-bold leading-snug text-slate-900 sm:text-2xl">{job.title}</h1>
                <p className="mt-1 text-slate-600">{job.company}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge tone={JOB_TYPE_TONE[job.type] ?? 'neutral'}>{job.type}</Badge>
                  {job.isHot && <Badge tone="danger" icon={<FireIcon />}>Tuyển gấp</Badge>}
                  {job.isNew && <Badge tone="success">Mới đăng</Badge>}
                  {isReference && <Badge>{siteName ? `Tin từ ${siteName}` : 'Tin tham khảo'}</Badge>}
                </div>
              </div>
            </div>

            <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
              <InfoItem tone="bg-emerald-100 text-emerald-700" icon={<Banknote size={18} />} label="Mức lương" value={job.salary} />
              <InfoItem tone="bg-primary-100 text-primary-700" icon={<MapPin size={18} />} label="Địa điểm" value={job.location} />
              <InfoItem tone="bg-orange-100 text-orange-700" icon={<CalendarClock size={18} />} label="Hạn nộp hồ sơ" value={deadline} />
            </div>

            {/* Chọn CV để ứng tuyển */}
            {hasApplied && appliedStatus && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                <span className="flex items-center gap-2 text-slate-700">
                  Bạn đã ứng tuyển vị trí này · Trạng thái:
                  <Badge tone={APPLICATION_STATUS[appliedStatus].tone}>{APPLICATION_STATUS[appliedStatus].label}</Badge>
                </span>
                <Link to="/applications" className="font-medium text-primary-600 hover:underline">
                  Theo dõi đơn ứng tuyển
                </Link>
              </div>
            )}

            {isReference && (
              <div className="mt-5 flex gap-2 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                <Info size={16} className="mt-0.5 shrink-0 text-slate-400" />
                <p>
                  {siteName
                    ? `Tin này được tổng hợp từ ${siteName}, JobsV không nhận hồ sơ cho tin này. Hãy bấm "Xem tin gốc" để ứng tuyển trên trang ${siteName}, hoặc lưu tin để theo dõi.`
                    : 'Đây là tin tham khảo, được tổng hợp từ dữ liệu tuyển dụng công khai và chưa có nhà tuyển dụng nhận hồ sơ trên JobsV. Bạn có thể lưu tin để theo dõi.'}
                </p>
              </div>
            )}

            {isAuthenticated && !hasApplied && !isReference && (
              <div className="mt-5 rounded-md border border-slate-200 bg-slate-50 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="apply-cv" className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                    <FileText size={15} className="text-slate-400" /> CV dùng để ứng tuyển
                  </label>
                  <button
                    type="button"
                    onClick={() => setCvModalOpen(true)}
                    className="inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:underline"
                  >
                    <Plus size={14} /> Tải CV mới
                  </button>
                </div>
                {userCvs.length > 0 ? (
                  <select id="apply-cv" value={selectedCvId} onChange={e => setSelectedCvId(e.target.value)} className="input">
                    {userCvs.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.file_name} {c.is_primary ? '(CV chính)' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="text-sm text-slate-500">
                    Bạn chưa có CV nào.{' '}
                    <button type="button" onClick={() => setCvModalOpen(true)} className="btn btn-cv shine btn-sm mt-2 w-full">
                      Thả CV lên ngay
                    </button>
                  </p>
                )}
              </div>
            )}

            {/* Điện thoại: dính đáy, nằm ngay trên thanh so sánh. Từ sm: nằm trong thẻ như bình thường */}
            <div
              ref={actionBarRef}
              className="mt-5 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-[var(--compare-h,0px)] max-sm:z-20 max-sm:border-t max-sm:border-slate-200 max-sm:bg-white max-sm:px-4 max-sm:py-3"
            >
              {applyError && (
                <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {applyError}
                </p>
              )}
              {isAuthenticated && !hasApplied && !isReference && selectedCvId && (
                <p className="mb-2 flex gap-2 text-sm text-slate-600 sm:hidden">
                  <span className="min-w-0 truncate">CV: {userCvs.find(c => c.id === selectedCvId)?.file_name}</span>
                  <a href="#apply-cv" className="shrink-0 font-medium text-primary-700 underline">Đổi</a>
                </p>
              )}
              <div className="flex gap-2 sm:flex-wrap sm:gap-3">
                {isReference && sourceUrl && (
                  <a href={sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-primary btn-lg min-w-0 flex-1">
                    <ExternalLink size={18} />
                    <span>Xem tin gốc{siteName && <span className="hidden sm:inline"> trên {siteName}</span>}</span>
                  </a>
                )}
                {!isReference && (
                  <Button
                    size="lg"
                    className="min-w-0 flex-1"
                    onClick={handleApply}
                    disabled={hasApplied}
                    loading={applyLoading}
                    loadingText="Đang gửi hồ sơ…"
                    icon={hasApplied ? <CheckCircle2 size={18} /> : undefined}
                  >
                    {hasApplied ? 'Đã ứng tuyển' : isAuthenticated ? 'Ứng tuyển ngay' : 'Đăng nhập để ứng tuyển'}
                  </Button>
                )}
                <Button
                  size="lg"
                  // Tin tham khảo không có link gốc: Lưu tin là hành động chính
                  className={isReference && !sourceUrl ? 'flex-1' : 'max-sm:px-4'}
                  variant={isReference && !sourceUrl ? (isSaved ? 'outline' : 'primary') : isSaved ? 'outline' : 'secondary'}
                  onClick={() => saved.toggle(job.id)}
                  disabled={saved.isPending(job.id)}
                  aria-label={isSaved ? 'Bỏ lưu tin' : 'Lưu tin'}
                  aria-pressed={isSaved}
                  icon={<Heart size={18} fill={isSaved ? 'currentColor' : 'none'} />}
                >
                  <span className={isReference && !sourceUrl ? '' : 'hidden sm:inline'}>{isSaved ? 'Đã lưu' : 'Lưu tin'}</span>
                </Button>
                <Button
                  size="lg"
                  variant="secondary"
                  className="max-sm:px-4"
                  onClick={handleCopyLink}
                  icon={<Link2 size={18} />}
                  aria-label="Sao chép liên kết"
                  title="Sao chép liên kết"
                >
                  <span className="hidden sm:inline">Chia sẻ</span>
                </Button>
              </div>
            </div>
          </div>

          {/* Chi tiết */}
          <div className="card space-y-5 p-5 sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">Chi tiết tin tuyển dụng</h2>
            <Section title="Mô tả công việc">
              {job.description ? (
                <ExpandableText text={job.description} />
              ) : (
                <p className="text-sm text-slate-600">Nhà tuyển dụng chưa cung cấp mô tả.</p>
              )}
            </Section>
            {job.requirements.length > 0 && (
              <Section title="Yêu cầu ứng viên">
                <BulletList items={job.requirements} />
              </Section>
            )}
            {job.benefits && job.benefits.length > 0 && (
              <Section title="Quyền lợi">
                <BulletList items={job.benefits} />
              </Section>
            )}
            {job.tags.length > 0 && (
              <Section title="Kỹ năng liên quan">
                <div className="flex flex-wrap gap-2">
                  {job.tags.map(tag => (
                    <Link
                      key={tag}
                      to={`/jobs?keyword=${encodeURIComponent(tag)}`}
                      className="rounded-md bg-slate-100 px-2.5 py-1 text-sm text-slate-700 hover:bg-primary-50 hover:text-primary-700"
                    >
                      {tag}
                    </Link>
                  ))}
                </div>
              </Section>
            )}
          </div>
        </div>

        {/* Cột phải */}
        <aside className="space-y-6">
          <div className="card p-5">
            <h2 className="card-title mb-4">Thông tin chung</h2>
            <dl className="space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <Briefcase size={16} className="mt-0.5 text-slate-400" />
                <div>
                  <dt className="text-slate-500">Hình thức</dt>
                  <dd className="font-medium text-slate-900">{job.type}</dd>
                </div>
              </div>
              {job.experienceLevel && (
                <div className="flex items-start gap-3">
                  <Users size={16} className="mt-0.5 text-slate-400" />
                  <div>
                    <dt className="text-slate-500">Cấp bậc</dt>
                    <dd className="font-medium text-slate-900">{LEVEL_LABEL[job.experienceLevel] ?? job.experienceLevel}</dd>
                  </div>
                </div>
              )}
              {job.postedAt && (
                <div className="flex items-start gap-3">
                  <Clock size={16} className="mt-0.5 text-slate-400" />
                  <div>
                    <dt className="text-slate-500">Ngày đăng</dt>
                    <dd className="font-medium text-slate-900">
                      {formatDate(job.postedAt)} <span className="font-normal text-slate-500">({timeAgo(job.postedAt)})</span>
                    </dd>
                  </div>
                </div>
              )}
              {typeof job.applicants === 'number' && (
                <div className="flex items-start gap-3">
                  <Users size={16} className="mt-0.5 text-slate-400" />
                  <div>
                    <dt className="text-slate-500">Đã ứng tuyển</dt>
                    <dd className="font-medium text-slate-900">{job.applicants} ứng viên</dd>
                  </div>
                </div>
              )}
            </dl>
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-3">
              <CompanyLogo logo={job.logo} name={job.company} size="md" />
              <p className="font-semibold text-slate-900">{job.company}</p>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm">
              {info?.industry && (
                <li className="flex gap-2">
                  <Building2 size={16} className="mt-0.5 shrink-0 text-slate-400" />
                  <span className="text-slate-700">{info.industry}</span>
                </li>
              )}
              {info?.size && (
                <li className="flex gap-2">
                  <Users size={16} className="mt-0.5 shrink-0 text-slate-400" />
                  <span className="text-slate-700">{info.size} nhân viên</span>
                </li>
              )}
              {info?.location && (
                <li className="flex gap-2">
                  <MapPin size={16} className="mt-0.5 shrink-0 text-slate-400" />
                  <span className="text-slate-700">{info.location}</span>
                </li>
              )}
              {info?.website && (
                <li className="flex gap-2">
                  <Globe size={16} className="mt-0.5 shrink-0 text-slate-400" />
                  <span>
                    <a href={info.website} target="_blank" rel="noopener noreferrer" className="break-all text-primary-600 hover:underline">
                      {info.website.replace(/^https?:\/\//, '')}
                    </a>
                  </span>
                </li>
              )}
            </ul>
            {info?.description && <p className="mt-3 line-clamp-5 text-sm text-slate-600">{info.description}</p>}
            <Link
              to={`/jobs?keyword=${encodeURIComponent(job.company)}`}
              className="mt-4 inline-flex items-center gap-0.5 text-sm font-medium text-primary-600 hover:underline"
            >
              Việc làm khác của công ty <ChevronRight size={16} />
            </Link>
          </div>
        </aside>
      </div>

      {/* Việc làm tương tự (backend trả theo cùng công ty / trùng tag) */}
      {related.length > 0 && (
        <section className="mt-8">
          <h2 className="section-title">Việc làm tương tự</h2>
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
            {related.map(r => (
              <JobCard key={r.id} job={r} saved={saved.isSaved(r.id)} savePending={saved.isPending(r.id)} onToggleSave={saved.toggle} />
            ))}
          </div>
        </section>
      )}

      <CVUploadModal
        isOpen={cvModalOpen}
        onClose={() => setCvModalOpen(false)}
        onSuccess={cv => {
          // CV vừa tải lên được thêm vào danh sách và chọn làm hồ sơ ứng tuyển
          setUserCvs(prev => [cv, ...prev.filter(c => c.id !== cv.id)]);
          setSelectedCvId(cv.id);
        }}
      />
    </div>
  );
}
