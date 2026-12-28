import PageBanner from '../../components/ui/PageBanner';
import { FilePen } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ChevronLeft } from 'lucide-react';
import { employerService, type EmployerJobDetail, type JobInput } from '../../services/employerService';
import { ApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { LEVEL_LABEL } from '../../data/filters';
import Button from '../../components/ui/Button';
import Skeleton from '../../components/ui/Skeleton';

// Giá trị phải khớp CHECK constraint của bảng jobs
const TYPE_OPTIONS = [
  { value: 'full-time', label: 'Full-time' },
  { value: 'part-time', label: 'Part-time' },
  { value: 'internship', label: 'Thực tập' },
  { value: 'contract', label: 'Freelance / Hợp đồng' },
  { value: 'remote', label: 'Remote' },
];

const MILLION = 1_000_000;

const EMPTY = {
  title: '',
  location: '',
  type: 'full-time',
  experienceLevel: 'junior',
  salaryMin: '',
  salaryMax: '',
  tags: '',
  deadline: '',
  description: '',
  requirements: '',
  benefits: '',
};

type FormState = typeof EMPTY;

/** Cột deadline là DATE: pg trả về Date lúc 0h giờ server, nên lấy ngày theo giờ địa phương để không lệch ngày */
function toDateInput(value: string | null): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function fromJob(job: EmployerJobDetail): FormState {
  return {
    title: job.title,
    location: job.location ?? '',
    type: job.type ?? 'full-time',
    experienceLevel: job.experience_level ?? 'junior',
    salaryMin: job.salary_min ? String(job.salary_min / MILLION) : '',
    salaryMax: job.salary_max ? String(job.salary_max / MILLION) : '',
    tags: (job.tags ?? []).join(', '),
    deadline: toDateInput(job.deadline),
    description: job.description ?? '',
    requirements: job.requirements ?? '',
    benefits: job.benefits ?? '',
  };
}

// Form đăng tin mới (/employer/jobs/new) và sửa tin (/employer/jobs/:id/edit)
export default function EmployerJobFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const toast = useToast();

  const [form, setForm] = useState<FormState>(EMPTY);
  const [companyId, setCompanyId] = useState('');
  /** Hạn nộp đang lưu, để vẫn sửa được tin đã quá hạn mà không buộc đổi hạn */
  const [savedDeadline, setSavedDeadline] = useState('');
  const [noCompany, setNoCompany] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        // Sửa tin không cần công ty của mình: admin sửa được tin của mọi công ty,
        // còn nhà tuyển dụng đã được server kiểm tra quyền sở hữu
        if (id) {
          const loaded = fromJob(await employerService.getJob(id));
          if (cancelled) return;
          setForm(loaded);
          setSavedDeadline(loaded.deadline);
          return;
        }
        const company = await employerService.getCompany();
        if (cancelled) return;
        if (!company) {
          setNoCompany(true);
          return;
        }
        setCompanyId(company.id);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Không tải được dữ liệu.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [id]);

  function set(key: keyof FormState, value: string) {
    setForm(f => ({ ...f, [key]: value }));
  }

  function validate(): string {
    if (form.title.trim().length < 3) return 'Tiêu đề phải có ít nhất 3 ký tự.';
    if (!form.location.trim()) return 'Vui lòng nhập địa điểm làm việc.';
    if (form.description.trim().length < 10) return 'Mô tả công việc phải có ít nhất 10 ký tự.';
    if (!form.requirements.trim()) return 'Vui lòng nhập yêu cầu ứng viên.';
    const min = form.salaryMin ? Number(form.salaryMin) : undefined;
    const max = form.salaryMax ? Number(form.salaryMax) : undefined;
    if ((min !== undefined && (Number.isNaN(min) || min < 0)) || (max !== undefined && (Number.isNaN(max) || max < 0))) {
      return 'Mức lương không hợp lệ.';
    }
    if (min !== undefined && max !== undefined && min > max) return 'Lương tối thiểu không được lớn hơn lương tối đa.';
    // toDateInput cho ngày theo giờ máy, cùng định dạng YYYY-MM-DD với ô chọn ngày
    if (form.deadline && form.deadline !== savedDeadline && form.deadline < toDateInput(new Date().toISOString())) {
      return 'Hạn nộp hồ sơ không được ở trong quá khứ.';
    }
    return '';
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const msg = validate();
    if (msg) {
      setError(msg);
      return;
    }

    const input: JobInput = {
      companyId,
      title: form.title.trim(),
      location: form.location.trim(),
      type: form.type,
      experienceLevel: form.experienceLevel,
      description: form.description.trim(),
      requirements: form.requirements.trim(),
      benefits: form.benefits.trim() || undefined,
      salaryMin: form.salaryMin ? Math.round(Number(form.salaryMin) * MILLION) : undefined,
      salaryMax: form.salaryMax ? Math.round(Number(form.salaryMax) * MILLION) : undefined,
      tags: form.tags.split(',').map(t => t.trim()).filter(Boolean),
      deadline: form.deadline || undefined,
    };

    setError('');
    setSaving(true);
    try {
      if (id) {
        const { companyId: _omit, ...rest } = input;
        void _omit;
        await employerService.updateJob(id, {
          ...rest,
          // Ô để trống nghĩa là xóa giá trị đang lưu
          benefits: rest.benefits ?? null,
          salaryMin: rest.salaryMin ?? null,
          salaryMax: rest.salaryMax ?? null,
          deadline: rest.deadline ?? null,
        });
        toast.success('Đã lưu thay đổi.');
      } else {
        await employerService.createJob(input);
        toast.success('Đã đăng tin tuyển dụng.');
      }
      navigate('/employer');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể kết nối server. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  // Chưa có công ty thì phải tạo hồ sơ công ty trước
  if (noCompany) return <Navigate to="/employer/company" replace />;

  return (
    <div className="container-page flex-1 py-6">
      <div className="mx-auto max-w-3xl">
        <Link to="/employer" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-primary-700">
          <ChevronLeft size={16} /> Quản lý tuyển dụng
        </Link>
        <PageBanner icon={FilePen} title={isEdit ? 'Sửa tin tuyển dụng' : 'Đăng tin tuyển dụng'} className="!mb-0" />

        {loading ? (
          <div className="card mt-5 space-y-4 p-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="card mt-5 space-y-4 p-6">
            {error && (
              <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
              </div>
            )}

            <div>
              <label htmlFor="j-title" className="label">Tiêu đề *</label>
              <input id="j-title" className="input" value={form.title} onChange={e => set('title', e.target.value)} placeholder="Lập trình viên ReactJS" />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="j-location" className="label">Địa điểm *</label>
                <input id="j-location" className="input" value={form.location} onChange={e => set('location', e.target.value)} placeholder="Hà Nội" />
              </div>
              <div>
                <label htmlFor="j-deadline" className="label">Hạn nộp hồ sơ</label>
                <input id="j-deadline" type="date" className="input" value={form.deadline} onChange={e => set('deadline', e.target.value)} />
              </div>
              <div>
                <label htmlFor="j-type" className="label">Loại hình</label>
                <select id="j-type" className="input" value={form.type} onChange={e => set('type', e.target.value)}>
                  {TYPE_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="j-level" className="label">Cấp bậc</label>
                <select id="j-level" className="input" value={form.experienceLevel} onChange={e => set('experienceLevel', e.target.value)}>
                  {Object.entries(LEVEL_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="j-min" className="label">Lương tối thiểu (triệu/tháng)</label>
                <input id="j-min" className="input" inputMode="decimal" value={form.salaryMin} onChange={e => set('salaryMin', e.target.value)} placeholder="10" />
              </div>
              <div>
                <label htmlFor="j-max" className="label">Lương tối đa (triệu/tháng)</label>
                <input id="j-max" className="input" inputMode="decimal" value={form.salaryMax} onChange={e => set('salaryMax', e.target.value)} placeholder="20" />
              </div>
            </div>

            <div>
              <label htmlFor="j-tags" className="label">Kỹ năng / thẻ (cách nhau bằng dấu phẩy)</label>
              <input id="j-tags" className="input" value={form.tags} onChange={e => set('tags', e.target.value)} placeholder="React, TypeScript, Tailwind" />
              <p className="mt-1 text-sm text-slate-500">Các thẻ này giúp hệ thống gợi ý tin cho đúng ứng viên.</p>
            </div>

            <div>
              <label htmlFor="j-desc" className="label">Mô tả công việc *</label>
              <textarea id="j-desc" className="input min-h-32 py-2" value={form.description} onChange={e => set('description', e.target.value)} />
            </div>
            <div>
              <label htmlFor="j-req" className="label">Yêu cầu ứng viên * (mỗi dòng một ý)</label>
              <textarea id="j-req" className="input min-h-28 py-2" value={form.requirements} onChange={e => set('requirements', e.target.value)} />
            </div>
            <div>
              <label htmlFor="j-ben" className="label">Quyền lợi (mỗi dòng một ý)</label>
              <textarea id="j-ben" className="input min-h-24 py-2" value={form.benefits} onChange={e => set('benefits', e.target.value)} />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={saving} loadingText="Đang lưu…">
                {isEdit ? 'Lưu thay đổi' : 'Đăng tin'}
              </Button>
              <Link to="/employer" className="btn btn-secondary">
                Hủy
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
