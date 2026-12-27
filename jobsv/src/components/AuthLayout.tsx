import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import Decor from './ui/Decor';
import Logo from './ui/Logo';

/** Khung chung cho trang đăng nhập / đăng ký */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="container-page flex h-16 items-center justify-between">
          <Logo />
          <Link to="/jobs" className="text-sm font-medium text-slate-600 hover:text-primary-600">
            Xem việc làm
          </Link>
        </div>
      </header>
      <main className="flex flex-1 items-start justify-center gap-10 bg-gradient-to-br from-primary-50 via-white to-orange-50 px-4 py-10 sm:items-center">
        <aside className="banner hidden w-full max-w-md self-center rounded-2xl p-8 py-16 lg:flex lg:flex-col lg:justify-center">
          <Decor />
          <p className="text-2xl font-extrabold">Tìm việc hợp với bạn khi còn là sinh viên</p>
          <ul className="mt-5 space-y-3 text-sm">
            {['Gợi ý việc làm theo nội dung CV', 'Biết kỹ năng đã khớp và còn thiếu', 'Lưu và so sánh tin tuyển dụng'].map(t => (
              <li key={t} className="flex items-center gap-2">
                <CheckCircle2 size={18} className="shrink-0 text-emerald-300" aria-hidden="true" /> {t}
              </li>
            ))}
          </ul>
        </aside>
        {children}
      </main>
    </div>
  );
}
