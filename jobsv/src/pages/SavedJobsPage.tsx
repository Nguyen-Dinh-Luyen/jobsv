import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Heart, AlertCircle, Search, SearchX } from 'lucide-react';
import { api } from '../services/api';
import { mapJob } from '../services/jobService';
import { useToast } from '../context/ToastContext';
import JobCard, { JobCardSkeleton } from '../components/JobCard';
import EmptyState from '../components/ui/EmptyState';
import { buttonClass } from '../components/ui/styles';
import type { Job } from '../data/jobs';

// Trang danh sách việc làm đã lưu (cần đăng nhập, được bảo vệ bởi ProtectedRoute)
export default function SavedJobsPage() {
  const toast = useToast();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [filter, setFilter] = useState('');

  // Lọc nhanh trong danh sách đã lưu theo tên vị trí, công ty, kỹ năng hoặc địa điểm
  const q = filter.trim().toLowerCase();
  const visibleJobs = q
    ? jobs.filter(j => [j.title, j.company, j.location, ...j.tags].some(s => s.toLowerCase().includes(q)))
    : jobs;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<{ data: Record<string, unknown>[] }>('/users/saved-jobs');
      setJobs((res.data || []).map(mapJob));
    } catch {
      setError('Không tải được danh sách việc làm đã lưu. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Trang này chỉ có việc đã lưu, nên bấm tim nghĩa là bỏ lưu
  async function unsave(jobId: string) {
    setPendingId(jobId);
    try {
      await api.delete(`/users/saved-jobs/${jobId}`);
      setJobs(prev => prev.filter(j => j.id !== jobId));
      toast.success('Đã bỏ lưu việc làm.');
    } catch {
      toast.error('Không thực hiện được. Vui lòng thử lại.');
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="container-page flex-1 py-6">
      <div className="mb-4">
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Việc làm đã lưu</h1>
        {!loading && !error && (
          <p className="text-sm text-slate-500">
            {q ? `${visibleJobs.length}/${jobs.length}` : jobs.length} việc làm
          </p>
        )}
      </div>

      {!loading && !error && jobs.length > 3 && (
        <label className="relative mb-4 block max-w-md">
          <span className="sr-only">Lọc việc làm đã lưu</span>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={filter}
            onChange={e => setFilter(e.target.value)}
            placeholder="Lọc theo vị trí, công ty, kỹ năng…"
            className="input pl-9"
          />
        </label>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <JobCardSkeleton key={i} />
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
      ) : jobs.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Heart size={24} />}
            title="Bạn chưa lưu việc làm nào"
            description="Bấm vào biểu tượng trái tim trên mỗi tin tuyển dụng để lưu lại xem sau."
            action={
              <Link to="/jobs" className={buttonClass('primary')}>
                Tìm việc làm
              </Link>
            }
          />
        </div>
      ) : visibleJobs.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<SearchX size={24} />}
            title="Không có tin nào khớp"
            description={`Không tìm thấy việc làm đã lưu nào cho “${filter.trim()}”.`}
            action={
              <button type="button" className="btn btn-secondary" onClick={() => setFilter('')}>
                Xóa bộ lọc
              </button>
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {visibleJobs.map(job => (
            <JobCard key={job.id} job={job} saved savePending={pendingId === job.id} onToggleSave={unsave} />
          ))}
        </div>
      )}
    </div>
  );
}
