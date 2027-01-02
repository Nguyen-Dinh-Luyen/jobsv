// Sửa họ tên, số điện thoại và đổi mật khẩu
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../services/api';
import Button from './ui/Button';

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : 'Không lưu được. Vui lòng thử lại.');

export default function AccountSettings() {
  const { user, updateUserName } = useAuth();
  const toast = useToast();

  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState('');
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    api
      .get<{ data: { phone: string | null } }>('/users/profile')
      .then(res => {
        setPhone(res.data.phone ?? '');
        setProfileLoaded(true);
      })
      // Không đọc được số cũ thì khóa nút lưu, tránh ghi đè bằng ô trống
      .catch(() => {});
  }, []);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    const fullName = name.trim();
    if (fullName.length < 2) {
      toast.error('Họ tên cần ít nhất 2 ký tự.');
      return;
    }
    setSavingProfile(true);
    try {
      await api.put('/users/profile', { fullName, phone: phone.trim() });
      updateUserName(fullName);
      toast.success('Đã lưu thông tin tài khoản.');
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setSavingProfile(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordError('');
    if (next.length < 8) return setPasswordError('Mật khẩu mới cần ít nhất 8 ký tự.');
    if (next !== confirm) return setPasswordError('Hai lần nhập mật khẩu mới không khớp.');

    setSavingPassword(true);
    try {
      await api.put('/auth/change-password', { currentPassword: current, newPassword: next });
      setCurrent('');
      setNext('');
      setConfirm('');
      toast.success('Đổi mật khẩu thành công.');
    } catch (err) {
      setPasswordError(errorText(err));
    } finally {
      setSavingPassword(false);
    }
  }

  const labelCls = 'mb-1 block text-sm font-medium text-slate-700';

  return (
    <div className="card p-5">
      <h2 className="card-title mb-4">Cài đặt tài khoản</h2>
      <div className="grid gap-6 md:grid-cols-2">
        <form onSubmit={saveProfile} className="space-y-3">
          <div>
            <label htmlFor="acc-name" className={labelCls}>Họ và tên</label>
            <input id="acc-name" className="input" value={name} maxLength={255} autoComplete="name" onChange={e => setName(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="acc-phone" className={labelCls}>Số điện thoại</label>
            <input id="acc-phone" type="tel" className="input" value={phone} maxLength={50} autoComplete="tel" onChange={e => setPhone(e.target.value)} />
          </div>
          <Button type="submit" loading={savingProfile} disabled={!profileLoaded}>Lưu thông tin</Button>
        </form>

        <form onSubmit={changePassword} className="space-y-3">
          <div>
            <label htmlFor="acc-current" className={labelCls}>Mật khẩu hiện tại</label>
            <input id="acc-current" type="password" className="input" value={current} autoComplete="current-password" onChange={e => setCurrent(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="acc-new" className={labelCls}>Mật khẩu mới</label>
            <input id="acc-new" type="password" className="input" value={next} autoComplete="new-password" onChange={e => setNext(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="acc-confirm" className={labelCls}>Nhập lại mật khẩu mới</label>
            <input id="acc-confirm" type="password" className="input" value={confirm} autoComplete="new-password" onChange={e => setConfirm(e.target.value)} required />
          </div>
          {passwordError && <p role="alert" className="text-sm text-red-700">{passwordError}</p>}
          <Button type="submit" variant="secondary" loading={savingPassword}>Đổi mật khẩu</Button>
        </form>
      </div>
    </div>
  );
}
