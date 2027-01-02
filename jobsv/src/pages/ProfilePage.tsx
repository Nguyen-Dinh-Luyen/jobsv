import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  FileText,
  Trash2,
  CheckCircle2,
  Circle,
  Heart,
  Plus,
  Search,
  GraduationCap,
  Briefcase,
  Wrench,
  Star,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { cvService, type CVItem } from '../services/cvService';
import { api, ApiError } from '../services/api';
import { mapJob } from '../services/jobService';
import CVUploadModal from '../components/CVUploadModal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import AccountSettings from '../components/AccountSettings';
import JobCard, { JobCardSkeleton } from '../components/JobCard';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Skeleton from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import type { BadgeTone } from '../components/ui/styles';
import { formatDate, formatFileSize } from '../utils/format';
import type { Job } from '../data/jobs';

const CV_STATUS: Record<CVItem['status'], { label: string; tone: BadgeTone }> = {
  uploaded: { label: 'Đang chờ phân tích', tone: 'warning' },
  parsing: { label: 'Đang phân tích', tone: 'warning' },
  parsed: { label: 'Đã phân tích', tone: 'success' },
  error: { label: 'Phân tích lỗi', tone: 'danger' },
};

const ROLE_LABEL: Record<string, string> = {
  jobseeker: 'Sinh viên / Ứng viên',
  employer: 'Nhà tuyển dụng',
  admin: 'Quản trị viên',
};

function ProfileSection({
  icon,
  title,
  items,
  emptyText,
  asChips = false,
}: {
  icon: React.ReactNode;
  title: string;
  items: string[];
  emptyText: string;
  asChips?: boolean;
}) {
  return (
    <div className="border-t border-slate-100 py-4 first:border-t-0 first:pt-0 last:pb-0">
      <h3 className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-slate-900">
        <span className="text-slate-400">{icon}</span> {title}
      </h3>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{emptyText}</p>
      ) : asChips ? (
        <div className="flex flex-wrap gap-1.5">
          {items.map(s => (
            <span key={s} className="rounded-md bg-primary-50 px-2.5 py-1 text-sm text-primary-700">
              {s}
            </span>
          ))}
        </div>
      ) : (
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700 marker:text-slate-300">
          {items.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function ProfilePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'cvs' | 'saved'>('cvs');
  const [cvs, setCvs] = useState<CVItem[]>([]);
  const [savedJobs, setSavedJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [cvList, savedRows] = await Promise.all([
        cvService.getMyCVs().catch(() => [] as CVItem[]),
        api
          .get<{ success: boolean; data: Record<string, unknown>[] }>('/users/saved-jobs')
          .then(r => r.data || [])
          .catch(() => [] as Record<string, unknown>[]),
      ]);
      setCvs(cvList);
      setSavedJobs(savedRows.map(mapJob));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const primaryCv = useMemo(() => cvs.find(c => c.is_primary) ?? cvs[0], [cvs]);
  const parsed = primaryCv?.parsed_data;
  const skills = parsed?.skills ?? [];
  const education = parsed?.education ?? [];
  const experience = parsed?.experience ?? [];

  // Mức độ hoàn thiện: chỉ tính trên dữ liệu thực có trong hệ thống
  const checklist = [
    { label: 'Họ tên và email', done: !!user?.name && !!user?.email },
    { label: 'Đã tải CV lên', done: cvs.length > 0 },
    { label: 'CV đã được phân tích', done: primaryCv?.status === 'parsed' },
    { label: 'Có thông tin kỹ năng', done: skills.length > 0 },
    { label: 'Có thông tin học vấn', done: education.length > 0 },
    { label: 'Có kinh nghiệm / dự án', done: experience.length > 0 },
  ];
  const completion = Math.round((checklist.filter(c => c.done).length / checklist.length) * 100);

  const handleSetPrimary = async (cvId: string) => {
    setActionLoading(cvId);
    try {
      await cvService.setPrimaryCV(cvId);
      await loadData();
      toast.success('Đã đặt làm CV chính.');
    } catch {
      toast.error('Không đặt được CV chính. Vui lòng thử lại.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleReprocess = async (cvId: string) => {
    setActionLoading(cvId);
    try {
      await cvService.reprocessCV(cvId);
      const cv = await cvService.waitUntilProcessed(cvId);
      await loadData();
      if (cv.status === 'parsed') toast.success('Đã phân tích xong CV.');
      else toast.error('Chưa phân tích được CV. File có thể là ảnh scan, hoặc dịch vụ phân tích chưa chạy.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không phân tích lại được. Vui lòng thử lại.');
    } finally {
      setActionLoading(null);
    }
  };

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteAsking, setDeleteAsking] = useState(false);

  const handleDeleteCV = async (cvId: string) => {
    setActionLoading(cvId);
    try {
      await cvService.deleteCV(cvId);
      await loadData();
      toast.success('Đã xóa CV.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không xóa được CV. Vui lòng thử lại.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleUnsave = async (jobId: string) => {
    const prev = savedJobs;
    setSavedJobs(list => list.filter(j => j.id !== jobId));
    try {
      await api.delete(`/users/saved-jobs/${jobId}`);
      toast.success('Đã bỏ lưu việc làm.');
    } catch {
      setSavedJobs(prev);
      toast.error('Không bỏ lưu được. Vui lòng thử lại.');
    }
  };

  const tabCls = (on: boolean) =>
    `flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-semibold transition-colors ${
      on ? 'border-primary-600 text-primary-700' : 'border-transparent text-slate-500 hover:text-slate-800'
    }`;

  return (
    <div className="container-page flex-1 py-6">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Cột trái: thông tin cá nhân + hoàn thiện hồ sơ */}
        <aside className="space-y-6">
          <div className="card relative animate-fade-up overflow-hidden p-5 text-center">
            <span className="banner !absolute inset-x-0 top-0 h-20" aria-hidden="true" />
            <div className="relative mx-auto mt-4 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-orange-600 to-red-600 text-3xl font-bold text-white shadow-lg ring-4 ring-white">
              {user?.avatar ? (
                <img src={user.avatar} alt="" className="h-full w-full rounded-full object-cover" />
              ) : (
                user?.name?.trim()[0]?.toUpperCase()
              )}
            </div>
            <h1 className="mt-3 text-lg font-bold text-slate-900">{user?.name}</h1>
            <p className="mt-1 flex items-center justify-center gap-1.5 text-sm text-slate-500">
              <Mail size={14} /> <span className="truncate">{user?.email}</span>
            </p>
            <div className="mt-2">
              <Badge tone="primary">{ROLE_LABEL[user?.role ?? 'jobseeker'] ?? user?.role}</Badge>
            </div>
            <Button className="mt-4 w-full" icon={<Plus size={16} />} onClick={() => setUploadModalOpen(true)}>
              Tải lên CV mới
            </Button>
          </div>

          <div className="card p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="card-title">Mức độ hoàn thiện hồ sơ</h2>
              <span className="text-sm font-bold text-primary-700">{loading ? '…' : `${completion}%`}</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-primary-600 transition-[width] duration-500" style={{ width: loading ? '0%' : `${completion}%` }} />
            </div>
            <ul className="mt-4 space-y-2">
              {checklist.map(c => (
                <li key={c.label} className={`flex items-center gap-2 text-sm ${c.done ? 'text-slate-700' : 'text-slate-500'}`}>
                  {c.done ? <CheckCircle2 size={16} className="text-emerald-600" /> : <Circle size={16} />}
                  {c.label}
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Cột phải */}
        <div className="min-w-0 space-y-6">
          <div className="card p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="card-title">Thông tin hồ sơ</h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  {primaryCv
                    ? `Tự động trích xuất từ CV chính: ${primaryCv.file_name}`
                    : 'Tải CV lên để hệ thống tự động trích xuất kỹ năng, học vấn và kinh nghiệm.'}
                </p>
              </div>
            </div>
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-4 w-1/4" />
                <Skeleton className="h-8 w-2/3" />
                <Skeleton className="h-4 w-1/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ) : (
              <div className="animate-page-in">
                <ProfileSection icon={<Wrench size={16} />} title="Kỹ năng chuyên môn" items={skills} emptyText="Chưa có dữ liệu kỹ năng." asChips />
                <ProfileSection icon={<GraduationCap size={16} />} title="Học vấn" items={education} emptyText="Chưa có dữ liệu học vấn." />
                <ProfileSection icon={<Briefcase size={16} />} title="Kinh nghiệm & dự án" items={experience} emptyText="Chưa có dữ liệu kinh nghiệm." />
              </div>
            )}
          </div>

          <div className="card">
            <div className="flex gap-6 border-b border-slate-200 px-5 pt-4">
              <button type="button" onClick={() => setActiveTab('cvs')} className={tabCls(activeTab === 'cvs')}>
                <FileText size={16} /> CV của tôi ({cvs.length})
              </button>
              <button type="button" onClick={() => setActiveTab('saved')} className={tabCls(activeTab === 'saved')}>
                <Heart size={16} /> Việc làm đã lưu ({savedJobs.length})
              </button>
            </div>

            {/* key: đổi tab hoặc tải xong thì nội dung hiện dần lại */}
            <div key={loading ? "loading" : activeTab} className="animate-page-in p-5">
              {loading ? (
                <div className="space-y-3">
                  <JobCardSkeleton />
                  <JobCardSkeleton />
                </div>
              ) : activeTab === 'cvs' ? (
                cvs.length === 0 ? (
                  <EmptyState
                    icon={<FileText size={24} />}
                    title="Bạn chưa có CV nào"
                    description="Tải CV lên để ứng tuyển nhanh và nhận gợi ý việc làm phù hợp với kỹ năng của bạn."
                    action={<Button variant="cv" icon={<Plus size={16} />} onClick={() => setUploadModalOpen(true)}>Thả CV đầu tiên</Button>}
                  />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {cvs.map(cv => {
                      const st = CV_STATUS[cv.status] ?? CV_STATUS.uploaded;
                      return (
                        <li key={cv.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 md:flex-row md:items-center">
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-red-50 text-red-600">
                              <FileText size={20} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate font-medium text-slate-900">{cv.file_name}</p>
                                {cv.is_primary && <Badge tone="primary" icon={<Star size={12} />}>CV chính</Badge>}
                                <Badge tone={st.tone}>{st.label}</Badge>
                              </div>
                              <p className="mt-0.5 text-sm text-slate-500">
                                Tải lên {formatDate(cv.created_at)} · {formatFileSize(cv.file_size)}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button size="sm" variant="outline" icon={<Search size={14} />} onClick={() => navigate(`/recommendations?cvId=${cv.id}`)}>
                              Xem việc phù hợp
                            </Button>
                            {(cv.status === 'error' || cv.status === 'uploaded') && (
                              <Button size="sm" variant="secondary" disabled={actionLoading === cv.id} onClick={() => handleReprocess(cv.id)}>
                                {actionLoading === cv.id ? 'Đang xử lý…' : 'Phân tích lại'}
                              </Button>
                            )}
                            {!cv.is_primary && (
                              <Button size="sm" variant="secondary" disabled={actionLoading === cv.id} onClick={() => handleSetPrimary(cv.id)}>
                                Đặt làm CV chính
                              </Button>
                            )}
                            <button
                              type="button"
                              onClick={() => { setDeleteId(cv.id); setDeleteAsking(true); }}
                              disabled={actionLoading === cv.id}
                              className="btn btn-ghost btn-sm text-red-600 hover:bg-red-50 hover:text-red-700"
                              aria-label={`Xóa CV ${cv.file_name}`}
                              title="Xóa CV"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )
              ) : savedJobs.length === 0 ? (
                <EmptyState
                  icon={<Heart size={24} />}
                  title="Chưa lưu job nào"
                  description="Bấm biểu tượng trái tim ở tin tuyển dụng để lưu lại và xem sau."
                  action={<Link to="/jobs" className="btn btn-primary">Tìm việc làm</Link>}
                />
              ) : (
                <div className="space-y-3">
                  {savedJobs.map(job => (
                    <JobCard key={job.id} job={job} saved onToggleSave={handleUnsave} />
                  ))}
                </div>
              )}
            </div>
          </div>

          <AccountSettings />
        </div>
      </div>

      {/* Tải lại khi đóng: CV phân tích lỗi cũng phải hiện trong danh sách */}
      <ConfirmDialog
        open={deleteAsking}
        title="Xóa CV"
        message="Bạn có chắc chắn muốn xóa CV này không?"
        confirmLabel="Xóa CV"
        onConfirm={() => deleteId && handleDeleteCV(deleteId)}
        onClose={() => setDeleteAsking(false)}
      />

      <CVUploadModal
        isOpen={uploadModalOpen}
        onClose={() => {
          setUploadModalOpen(false);
          loadData();
        }}
        onSuccess={() => loadData()}
      />
    </div>
  );
}
