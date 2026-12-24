import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, type Location } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuth, ApiError } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Button from '../components/ui/Button';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FormErrors {
  name?: string;
  email?: string;
  password?: string;
  confirm?: string;
}

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  // Nếu bị chuyển từ trang khác sang thì đăng ký xong quay lại trang đó
  const from = (location.state as { from?: Location } | null)?.from;
  const redirectTo = from ? from.pathname + from.search : '/';

  const [role, setRole] = useState<'jobseeker' | 'employer'>('jobseeker');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [error, setError] = useState('');

  // Kiểm tra dữ liệu nhập
  function validate() {
    const errs: FormErrors = {};
    if (!name.trim()) errs.name = 'Vui lòng nhập họ và tên.';
    if (!email.trim()) errs.email = 'Vui lòng nhập email.';
    else if (!EMAIL_REGEX.test(email.trim())) errs.email = 'Email không hợp lệ.';
    if (!password) errs.password = 'Vui lòng nhập mật khẩu.';
    else if (password.length < 8) errs.password = 'Mật khẩu phải có ít nhất 8 ký tự.';
    if (confirm !== password) errs.confirm = 'Mật khẩu nhập lại không khớp.';
    return errs;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setError('');
    setLoading(true);
    try {
      await register(name.trim(), email.trim(), password, role);
      toast.success('Tạo tài khoản thành công.');
      // Nhà tuyển dụng mới thì đưa thẳng tới trang quản lý để tạo hồ sơ công ty
      navigate(role === 'employer' && !from ? '/employer' : redirectTo, { replace: true });
    } catch (err) {
      console.error('[Register] lỗi:', err);
      if (err instanceof ApiError) setError(err.message);
      else setError('Không thể kết nối server. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card w-full max-w-md p-6 sm:p-8">
      <h1 className="text-2xl font-bold text-slate-900">Tạo tài khoản</h1>
      <p className="mt-1 text-sm text-slate-500">Miễn phí cho sinh viên.</p>

      {error && (
        <div className="mt-5 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <div>
          <span className="label">Bạn là</span>
          <div className="grid grid-cols-2 gap-2">
            {([
              ['jobseeker', 'Ứng viên'],
              ['employer', 'Nhà tuyển dụng'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setRole(value)}
                className={`h-10 rounded-md border text-sm font-medium ${
                  role === value
                    ? 'border-primary-600 bg-primary-50 text-primary-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="reg-name" className="label">Họ và tên</label>
          <input
            id="reg-name"
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Nguyễn Văn A"
            className={errors.name ? 'input input-error' : 'input'}
          />
          {errors.name && <p className="field-error">{errors.name}</p>}
        </div>

        <div>
          <label htmlFor="reg-email" className="label">Email</label>
          <input
            id="reg-email"
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="sinhvien@truong.edu.vn"
            className={errors.email ? 'input input-error' : 'input'}
          />
          {errors.email && <p className="field-error">{errors.email}</p>}
        </div>

        <div>
          <label htmlFor="reg-password" className="label">Mật khẩu</label>
          <div className="relative">
            <input
              id="reg-password"
              type={showPwd ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Ít nhất 8 ký tự"
              className={errors.password ? 'input input-error pr-11' : 'input pr-11'}
            />
            <button
              type="button"
              onClick={() => setShowPwd(!showPwd)}
              aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {errors.password && <p className="field-error">{errors.password}</p>}
        </div>

        <div>
          <label htmlFor="reg-confirm" className="label">Nhập lại mật khẩu</label>
          <input
            id="reg-confirm"
            type={showPwd ? 'text' : 'password'}
            value={confirm}
            onChange={e => setConfirm(e.target.value)}
            placeholder="Nhập lại mật khẩu"
            className={errors.confirm ? 'input input-error' : 'input'}
          />
          {errors.confirm && <p className="field-error">{errors.confirm}</p>}
        </div>

        <Button type="submit" size="lg" className="w-full" loading={loading} loadingText="Đang tạo tài khoản…">
          Đăng ký
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500">
        Đã có tài khoản?{' '}
        <Link to="/login" className="font-semibold text-primary-600 hover:underline">
          Đăng nhập
        </Link>
      </p>
    </div>
  );
}
