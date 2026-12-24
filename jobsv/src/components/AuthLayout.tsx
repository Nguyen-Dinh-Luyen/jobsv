import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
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
      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center">{children}</main>
    </div>
  );
}
