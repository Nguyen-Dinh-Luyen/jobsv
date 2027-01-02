import { Link } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import EmptyState from '../components/ui/EmptyState';
import { buttonClass } from '../components/ui/styles';

// Trang 404: đường dẫn không tồn tại
export default function NotFoundPage() {
  return (
    <div className="container-page flex-1 py-10">
      <div className="card">
        <EmptyState
          icon={<SearchX size={24} />}
          title="Trang này đi lạc mất rồi"
          description="Đường dẫn bạn truy cập không tồn tại hoặc đã bị xóa."
          action={
            <>
              <Link to="/" className={buttonClass('primary')}>
                Về trang chủ
              </Link>
              <Link to="/jobs" className={buttonClass('secondary')}>
                Xem việc làm
              </Link>
            </>
          }
        />
      </div>
    </div>
  );
}
