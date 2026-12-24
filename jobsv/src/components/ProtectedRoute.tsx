import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

/**
 * Bao bọc các route cần đăng nhập.
 * Trong lúc AuthContext đang khôi phục phiên từ token (gọi /auth/me) thì hiện loading,
 * tránh redirect nhầm về /login khi người dùng F5.
 * Nếu chưa xác thực → redirect đến /login, lưu trang hiện tại vào state
 * để sau khi login xong có thể quay lại đúng trang.
 */
export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 size={32} className="animate-spin text-primary-600" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}
