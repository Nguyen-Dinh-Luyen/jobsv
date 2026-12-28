import PageBanner from '../../components/ui/PageBanner';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Building2 } from 'lucide-react';
import { employerService, type CompanyInput } from '../../services/employerService';
import { ApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import Button from '../../components/ui/Button';
import Skeleton from '../../components/ui/Skeleton';

const SIZES = ['1-50 nhân viên', '50-200 nhân viên', '200-1,000 nhân viên', '1,000+ nhân viên'];

const EMPTY = { name: '', industry: '', size: '', location: '', website: '', logo_url: '', founded_year: '', description: '' };

// Hồ sơ công ty của nhà tuyển dụng: tạo lần đầu hoặc chỉnh sửa
export default function EmployerCompanyPage() {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [isNew, setIsNew] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    employerService
      .getCompany()
      .then(c => {
        if (!c) return;
        setIsNew(false);
        setForm({
          name: c.name,
          industry: c.industry ?? '',
          size: c.size ?? '',
          location: c.location ?? '',
          website: c.website ?? '',
          logo_url: c.logo_url ?? '',
          founded_year: c.founded_year ? String(c.founded_year) : '',
          description: c.description ?? '',
        });
      })
      .catch(() => setError('Không tải được thông tin công ty.'))
      .finally(() => setLoading(false));
  }, []);

  function set(key: keyof typeof EMPTY, value: string) {
    setForm(f => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      setError('Vui lòng nhập tên công ty (ít nhất 2 ký tự).');
      return;
    }
    const year = Number(form.founded_year);
    if (form.founded_year && (!Number.isInteger(year) || year < 1800 || year > new Date().getFullYear())) {
      setError('Năm thành lập không hợp lệ.');
      return;
    }

    const input: CompanyInput = {
      name: form.name.trim(),
      industry: form.industry.trim() || undefined,
      size: form.size || undefined,
      location: form.location.trim() || undefined,
      website: form.website.trim() || undefined,
      logo_url: form.logo_url.trim() || undefined,
      founded_year: form.founded_year ? year : undefined,
      description: form.description.trim() || undefined,
    };

    setError('');
    setSaving(true);
    try {
      await employerService.saveCompany(input);
      toast.success(isNew ? 'Đã tạo hồ sơ công ty.' : 'Đã lưu thay đổi.');
      setIsNew(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể kết nối server. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="container-page flex-1 py-6">
      <div className="mx-auto max-w-2xl">
        <PageBanner
          icon={Building2}
          title="Hồ sơ công ty"
          subtitle={
            isNew && !loading
              ? 'Bạn cần tạo hồ sơ công ty trước khi đăng tin tuyển dụng.'
              : 'Thông tin này hiển thị trên trang công ty và các tin tuyển dụng của bạn.'
          }
          className="!mb-0"
        />

        {loading ? (
          <div className="card mt-5 space-y-4 p-6">
            {Array.from({ length: 5 }).map((_, i) => (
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
              <label htmlFor="c-name" className="label">Tên công ty *</label>
              <input id="c-name" className="input" value={form.name} onChange={e => set('name', e.target.value)} />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="c-industry" className="label">Ngành nghề</label>
                <input id="c-industry" className="input" value={form.industry} onChange={e => set('industry', e.target.value)} placeholder="Công nghệ thông tin" />
              </div>
              <div>
                <label htmlFor="c-size" className="label">Quy mô</label>
                <select id="c-size" className="input" value={form.size} onChange={e => set('size', e.target.value)}>
                  <option value="">Chọn quy mô</option>
                  {SIZES.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="c-location" className="label">Địa chỉ</label>
                <input id="c-location" className="input" value={form.location} onChange={e => set('location', e.target.value)} placeholder="Hà Nội" />
              </div>
              <div>
                <label htmlFor="c-year" className="label">Năm thành lập</label>
                <input id="c-year" className="input" inputMode="numeric" value={form.founded_year} onChange={e => set('founded_year', e.target.value)} placeholder="2015" />
              </div>
              <div>
                <label htmlFor="c-website" className="label">Website</label>
                <input id="c-website" className="input" value={form.website} onChange={e => set('website', e.target.value)} placeholder="https://congty.vn" />
              </div>
              <div>
                <label htmlFor="c-logo" className="label">Link logo</label>
                <input id="c-logo" className="input" value={form.logo_url} onChange={e => set('logo_url', e.target.value)} placeholder="https://…/logo.png" />
              </div>
            </div>

            <div>
              <label htmlFor="c-desc" className="label">Giới thiệu công ty</label>
              <textarea id="c-desc" className="input min-h-32 py-2" value={form.description} onChange={e => set('description', e.target.value)} />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={saving} loadingText="Đang lưu…">
                {isNew ? 'Tạo hồ sơ công ty' : 'Lưu thay đổi'}
              </Button>
              <Link to="/employer" className="btn btn-secondary">
                Quay lại
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
