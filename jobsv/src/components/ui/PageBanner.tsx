import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import Decor from './Decor';

interface PageBannerProps {
  title: ReactNode;
  subtitle?: ReactNode;
  icon: LucideIcon;
  /** Nút hoặc ô tìm kiếm đặt bên trong banner */
  children?: ReactNode;
  className?: string;
}

/** Banner đầu trang dùng chung cho các trang con */
export default function PageBanner({ title, subtitle, icon: Icon, children, className = '' }: PageBannerProps) {
  return (
    <div className={`banner mb-5 animate-fade-up rounded-xl p-4 sm:p-6 ${className}`}>
      <Decor />
      <div className="flex items-center gap-3 sm:gap-4">
        <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 sm:flex">
          <Icon size={24} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="break-words text-xl font-extrabold sm:text-2xl">{title}</h1>
          {subtitle && <div className="mt-0.5 text-sm text-primary-50">{subtitle}</div>}
        </div>
      </div>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
