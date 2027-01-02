import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Lock, LockOpen, Search, ShieldCheck, Users } from 'lucide-react';
import { adminService, type AdminStats, type AdminUser, type UserFilters } from '../../services/adminService';
import { ApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import Badge from '../../components/ui/Badge';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import EmptyState from '../../components/ui/EmptyState';
import PageBanner from '../../components/ui/PageBanner';
import Pagination from '../../components/ui/Pagination';
import Skeleton from '../../components/ui/Skeleton';
import { buttonClass } from '../../components/ui/styles';
import { formatDate } from '../../utils/format';

const ROLE_LABEL: Record<AdminUser['role'], string> = {
  jobseeker: 'Ứng viên',
  employer: 'Nhà tuyển dụng',
  admin: 'Quản trị viên',
};

function statCards(s: AdminStats): [string, number, string][] {
  return [
    ['Người dùng', s.users, `${s.jobseekers} ứng viên, ${s.employers} nhà tuyển dụng`],
    ['Tài khoản bị khóa', s.locked_users, 'Không đăng nhập được'],
    ['Công ty', s.companies, ''],
    ['Tin còn hạn', s.open_jobs, `${s.expired_jobs} hết hạn, ${s.hidden_jobs} đã gỡ`],
    ['Đơn ứng tuyển', s.applications, ''],
    ['CV đã tải lên', s.cvs, ''],
  ];
}

export default function AdminPage() {
  const toast = useToast();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statsError, setStatsError] = useState(false);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [filters, setFilters] = useState<UserFilters>({ page: 1, search: '', role: '', status: '' });
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);

  const loadStats = useCallback(() => {
    adminService
      .getStats()
      .then(data => {
        setStats(data);
        setStatsError(false);
      })
      .catch(() => setStatsError(true));
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const [reload, setReload] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    adminService
      .getUsers(filters)
      .then(res => {
        if (cancelled) return;
        setUsers(res.data);
        setTotal(res.meta.total);
        setPageSize(res.meta.limit);
      })
      .catch(() => !cancelled && setError('Không tải được danh sách người dùng.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [filters, reload]);

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    setFilters(f => ({ ...f, page: 1, search: keyword.trim() }));
  }

  // Giữ lại tài khoản đang hỏi để nội dung không đổi trong lúc hộp thoại đóng dần
  const [lockTarget, setLockTarget] = useState<AdminUser | null>(null);
  const [lockAsking, setLockAsking] = useState(false);

  async function toggleLock(user: AdminUser) {
    const lock = user.is_active;
    setPendingId(user.id);
    try {
      const updated = await adminService.setUserActive(user.id, !lock);
      setUsers(list => list.map(u => (u.id === updated.id ? updated : u)));
      toast.success(lock ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.');
      loadStats();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không thực hiện được. Vui lòng thử lại.');
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="container-page flex-1 py-6">
      <PageBanner icon={ShieldCheck} title="Quản trị" />

      {statsError && (
        <div role="alert" className="card mb-5 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm text-red-600">Không tải được số liệu thống kê.</p>
          <button type="button" className={buttonClass('secondary', 'sm')} onClick={loadStats}>
            Thử lại
          </button>
        </div>
      )}
      {(stats || !statsError) && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
          {stats
            ? statCards(stats).map(([label, value, note]) => (
                <div key={label} className="card p-4">
                  <p className="text-sm text-slate-500">{label}</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{value.toLocaleString('vi-VN')}</p>
                  {note && <p className="mt-0.5 text-xs text-slate-500">{note}</p>}
                </div>
              ))
            : Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
      )}

      <div className="card p-4 sm:p-5">
        <h2 className="card-title mb-3 flex items-center gap-2">
          <Users size={18} aria-hidden="true" /> Người dùng ({total.toLocaleString('vi-VN')})
        </h2>

        <form onSubmit={handleSearch} className="mb-4 flex flex-wrap gap-2">
          <input
            type="search"
            className="input min-w-0 flex-1 basis-56"
            placeholder="Tìm theo tên hoặc email"
            aria-label="Tìm theo tên hoặc email"
            maxLength={100}
            value={keyword}
            onChange={e => setKeyword(e.target.value)}
          />
          <select
            className="input w-auto"
            aria-label="Lọc theo vai trò"
            value={filters.role}
            onChange={e => setFilters(f => ({ ...f, page: 1, role: e.target.value as UserFilters['role'] }))}
          >
            <option value="">Mọi vai trò</option>
            {Object.entries(ROLE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            className="input w-auto"
            aria-label="Lọc theo trạng thái"
            value={filters.status}
            onChange={e => setFilters(f => ({ ...f, page: 1, status: e.target.value as UserFilters['status'] }))}
          >
            <option value="">Mọi trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="locked">Bị khóa</option>
          </select>
          <button type="submit" className={buttonClass('primary')}>
            <Search size={16} /> Tìm
          </button>
        </form>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : error ? (
          <EmptyState
            icon={<AlertCircle size={24} />}
            title="Đã có lỗi xảy ra"
            description={error}
            action={
              <button type="button" className={buttonClass('primary')} onClick={() => setReload(n => n + 1)}>
                Thử lại
              </button>
            }
          />
        ) : users.length === 0 ? (
          <EmptyState icon={<Users size={24} />} title="Không có người dùng phù hợp" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {users.map(u => (
              <li key={u.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{u.full_name || '(chưa có tên)'}</span>
                    <Badge tone={u.role === 'admin' ? 'primary' : 'neutral'}>{ROLE_LABEL[u.role]}</Badge>
                    {!u.is_active && <Badge tone="danger">Bị khóa</Badge>}
                  </div>
                  <p className="mt-0.5 break-all text-sm text-slate-500">
                    {u.email}
                  </p>
                  <p className="text-sm text-slate-500">Tham gia {formatDate(u.created_at)}</p>
                </div>
                {u.role !== 'admin' && (
                  <button
                    type="button"
                    className={buttonClass(u.is_active ? 'danger' : 'secondary', 'sm', 'self-start sm:self-auto')}
                    disabled={pendingId === u.id}
                    onClick={() => {
                      // Khóa thì hỏi lại, mở khóa thì làm luôn
                      if (!u.is_active) return void toggleLock(u);
                      setLockTarget(u);
                      setLockAsking(true);
                    }}
                  >
                    {u.is_active ? <Lock size={14} /> : <LockOpen size={14} />} {u.is_active ? 'Khóa' : 'Mở khóa'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4">
          <Pagination
            page={filters.page}
            totalPages={Math.ceil(total / pageSize)}
            onChange={page => setFilters(f => ({ ...f, page }))}
          />
        </div>
      </div>

      <ConfirmDialog
        open={lockAsking}
        title="Khóa tài khoản"
        message={`Khóa tài khoản ${lockTarget?.email}? Người này sẽ không đăng nhập được.`}
        confirmLabel="Khóa tài khoản"
        onConfirm={() => lockTarget && toggleLock(lockTarget)}
        onClose={() => setLockAsking(false)}
      />
    </div>
  );
}
