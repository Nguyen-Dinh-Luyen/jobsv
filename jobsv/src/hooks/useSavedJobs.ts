import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

// Hook quản lý danh sách việc làm đã lưu của người dùng
export function useSavedJobs() {
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  // Lấy danh sách id việc làm đã lưu
  useEffect(() => {
    if (!isAuthenticated) {
      setSavedIds([]);
      return;
    }
    api
      .get<{ data: { id: string | number }[] }>('/users/saved-jobs')
      .then(res => setSavedIds((res.data || []).map(j => String(j.id))))
      .catch(() => setSavedIds([]));
  }, [isAuthenticated]);

  function isSaved(id: string) {
    return savedIds.includes(String(id));
  }

  function isPending(id: string) {
    return loadingId === String(id);
  }

  async function toggle(jobId: string) {
    const id = String(jobId);

    // Chưa đăng nhập thì chuyển sang trang đăng nhập
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để lưu việc làm.');
      navigate('/login', { state: { from: location } });
      return;
    }

    setLoadingId(id);
    try {
      if (isSaved(id)) {
        await api.delete(`/users/saved-jobs/${id}`);
        // Cập nhật từ giá trị mới nhất: bấm nhiều tin liên tiếp không làm mất trạng thái của nhau
        setSavedIds(ids => ids.filter(x => x !== id));
        toast.success('Đã bỏ lưu việc làm.');
      } else {
        await api.post(`/users/saved-jobs/${id}`);
        setSavedIds(ids => [...ids, id]);
        toast.success('Đã lưu việc làm.');
      }
    } catch {
      toast.error('Không thực hiện được. Vui lòng thử lại.');
    } finally {
      setLoadingId(null);
    }
  }

  return { isSaved, isPending, toggle };
}
