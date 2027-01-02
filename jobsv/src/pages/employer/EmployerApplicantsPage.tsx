import PageBanner from '../../components/ui/PageBanner';
import { Users as BannerIcon } from 'lucide-react';
import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, Mail, Phone, FileText, AlertCircle, Users } from 'lucide-react';
import { employerService, type Applicant } from '../../services/employerService';
import { ApiError } from '../../services/api';
import { openCvFile } from '../../utils/openCvFile';
import type { ApplicationStatus } from '../../services/applicationService';
import { APPLICATION_STATUS } from '../../data/applicationStatus';
import { useToast } from '../../context/ToastContext';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import Skeleton from '../../components/ui/Skeleton';
import { formatDate } from '../../utils/format';

// Nhà tuyển dụng đổi được các trạng thái này ('withdrawn' là do ứng viên tự rút)
const STATUS_OPTIONS: ApplicationStatus[] = ['pending', 'reviewing', 'interview', 'offer', 'rejected'];

// Danh sách ứng viên của một tin, kèm đổi trạng thái đơn
export default function EmployerApplicantsPage() {
  const { id = '' } = useParams();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await employerService.getApplicants(id);
      setTitle(res.job.title);
      setApplicants(res.applications);
    } catch {
      setError('Không tải được danh sách ứng viên. Tin không tồn tại hoặc bạn không có quyền xem.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function viewCv(app: Applicant) {
    try {
      await openCvFile(app.cv_id!, app.cv_file_name ?? 'cv.pdf');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không mở được CV. Vui lòng thử lại.');
    }
  }

  async function changeStatus(app: Applicant, status: ApplicationStatus) {
    if (status === app.status) return;
    setPendingId(app.id);
    try {
      await employerService.setApplicationStatus(app.id, status);
      setApplicants(prev => prev.map(a => (a.id === app.id ? { ...a, status } : a)));
      toast.success('Đã cập nhật trạng thái.');
    } catch {
      toast.error('Không cập nhật được trạng thái. Vui lòng thử lại.');
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="container-page flex-1 py-6">
      <Link to="/employer" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-primary-700">
        <ChevronLeft size={16} /> Quản lý tuyển dụng
      </Link>
      <PageBanner
        icon={BannerIcon}
        title={`Ứng viên${title ? `: ${title}` : ''}`}
        subtitle={!loading && !error && `${applicants.length} hồ sơ`}
        className="!mb-0"
      />

      <div className="mt-5">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : error ? (
          <div className="card">
            <EmptyState
              icon={<AlertCircle size={24} />}
              title="Đã có lỗi xảy ra"
              description={error}
              action={
                <button type="button" className="btn btn-primary" onClick={load}>
                  Thử lại
                </button>
              }
            />
          </div>
        ) : applicants.length === 0 ? (
          <div className="card">
            <EmptyState icon={<Users size={24} />} title="Chưa có ứng viên nào nộp hồ sơ" />
          </div>
        ) : (
          <div className="space-y-3">
            {applicants.map(app => {
              const st = APPLICATION_STATUS[app.status];
              return (
                <div key={app.id} className="card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 max-w-full">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-slate-900">{app.full_name || 'Ứng viên'}</h3>
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                        <a href={`mailto:${app.email}`} className="inline-flex min-w-0 max-w-full items-center gap-1.5 hover:text-primary-700">
                          <Mail size={14} className="shrink-0 text-slate-400" /> <span className="break-all">{app.email}</span>
                        </a>
                        {app.phone && (
                          <span className="inline-flex items-center gap-1.5">
                            <Phone size={14} className="text-slate-400" /> {app.phone}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-slate-500">Nộp ngày {formatDate(app.applied_at)}</p>
                    </div>

                    <label className="flex items-center gap-2 text-sm text-slate-600">
                      Trạng thái
                      <select
                        className="input h-9 w-auto py-0 pr-8"
                        value={app.status}
                        disabled={pendingId === app.id || app.status === 'withdrawn'}
                        onChange={e => changeStatus(app, e.target.value as ApplicationStatus)}
                      >
                        {app.status === 'withdrawn' && <option value="withdrawn">{APPLICATION_STATUS.withdrawn.label}</option>}
                        {STATUS_OPTIONS.map(s => (
                          <option key={s} value={s}>
                            {APPLICATION_STATUS[s].label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {app.cover_letter && (
                    <div className="mt-3 rounded-md border border-slate-100 bg-slate-50 p-3">
                      <p className="mb-1 text-sm font-medium text-slate-500">Thư giới thiệu</p>
                      <p className="whitespace-pre-line text-sm text-slate-700">{app.cover_letter}</p>
                    </div>
                  )}

                  {app.cv_id && (
                    <button type="button" onClick={() => viewCv(app)} className="btn btn-outline btn-sm mt-3 max-w-full">
                      <FileText size={14} className="shrink-0" /> <span className="truncate">Xem CV{app.cv_file_name ? `: ${app.cv_file_name}` : ''}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
