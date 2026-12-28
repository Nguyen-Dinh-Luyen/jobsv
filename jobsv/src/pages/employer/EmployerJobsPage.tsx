import Decor from '../../components/ui/Decor';
import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Building2, Users, Pencil, EyeOff, Eye, AlertCircle, Briefcase } from 'lucide-react';
import { employerService, type EmployerCompany, type EmployerJobRow } from '../../services/employerService';
import { useToast } from '../../context/ToastContext';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import Skeleton from '../../components/ui/Skeleton';
import { buttonClass } from '../../components/ui/styles';
import { formatDate } from '../../utils/format';

// Trang tổng quan của nhà tuyển dụng: danh sách tin đã đăng
export default function EmployerJobsPage() {
  const toast = useToast();
  const [company, setCompany] = useState<EmployerCompany | null>(null);
  const [jobs, setJobs] = useState<EmployerJobRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [c, list] = await Promise.all([employerService.getCompany(), employerService.getJobs()]);
      setCompany(c);
      setJobs(list);
    } catch {
      setError('Không tải được dữ liệu. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleActive(job: EmployerJobRow) {
    setPendingId(job.id);
    try {
      await employerService.setJobActive(job.id, !job.is_active);
      setJobs(prev => prev.map(j => (j.id === job.id ? { ...j, is_active: !j.is_active } : j)));
      toast.success(job.is_active ? 'Đã gỡ tin khỏi trang tuyển dụng.' : 'Đã đăng lại tin.');
    } catch {
      toast.error('Không thực hiện được. Vui lòng thử lại.');
    } finally {
      setPendingId(null);
    }
  }

  const totalApplicants = jobs.reduce((sum, j) => sum + j.applicant_count, 0);
  const totalPending = jobs.reduce((sum, j) => sum + j.pending_count, 0);

  return (
    <div className="container-page flex-1 py-6">
      <div className="banner mb-5 flex animate-fade-up flex-wrap items-center justify-between gap-3 rounded-xl p-4 sm:p-6">
        <Decor />
        <div>
          <h1 className="text-xl font-extrabold sm:text-2xl">Quản lý tuyển dụng</h1>
          {company && <p className="text-sm text-primary-50">{company.name}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/employer/company" className={buttonClass('secondary')}>
            <Building2 size={16} /> Hồ sơ công ty
          </Link>
          {company && (
            <Link to="/employer/jobs/new" className={'btn btn-accent'}>
              <Plus size={16} /> Đăng tin mới
            </Link>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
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
      ) : !company ? (
        <div className="card">
          <EmptyState
            icon={<Building2 size={24} />}
            title="Bạn chưa có hồ sơ công ty"
            description="Hãy tạo hồ sơ công ty để bắt đầu đăng tin tuyển dụng."
            action={
              <Link to="/employer/company" className={buttonClass('primary')}>
                Tạo hồ sơ công ty
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-3 gap-3">
            {[
              ['Tin đã đăng', jobs.length],
              ['Tổng ứng viên', totalApplicants],
              ['Chờ xử lý', totalPending],
            ].map(([label, value]) => (
              <div key={label} className="card p-4">
                <p className="text-sm text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
              </div>
            ))}
          </div>

          {jobs.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<Briefcase size={24} />}
                title="Chưa có tin tuyển dụng nào"
                action={
                  <Link to="/employer/jobs/new" className={'btn btn-accent'}>
                    Đăng tin đầu tiên
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="space-y-3">
              {jobs.map(job => (
                <div key={job.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/jobs/${job.id}`} className="font-semibold text-slate-900 hover:text-primary-700">
                        {job.title}
                      </Link>
                      {!job.is_active ? (
                        <Badge>Đã gỡ</Badge>
                      ) : job.is_expired ? (
                        <Badge tone="warning">Hết hạn</Badge>
                      ) : (
                        <Badge tone="success">Đang tuyển</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      {job.location || 'Toàn quốc'} · Đăng {formatDate(job.created_at)}
                      {job.deadline && ` · Hạn nộp ${formatDate(job.deadline)}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/employer/jobs/${job.id}/applications`} className={buttonClass('outline', 'sm')}>
                      <Users size={14} /> {job.applicant_count} ứng viên
                      {job.pending_count > 0 && <Badge tone="warning">{job.pending_count} mới</Badge>}
                    </Link>
                    <Link to={`/employer/jobs/${job.id}/edit`} className={buttonClass('secondary', 'sm')}>
                      <Pencil size={14} /> Sửa
                    </Link>
                    <button
                      type="button"
                      className={buttonClass('ghost', 'sm')}
                      disabled={pendingId === job.id}
                      onClick={() => toggleActive(job)}
                    >
                      {job.is_active ? <EyeOff size={14} /> : <Eye size={14} />} {job.is_active ? 'Gỡ tin' : 'Đăng lại'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
