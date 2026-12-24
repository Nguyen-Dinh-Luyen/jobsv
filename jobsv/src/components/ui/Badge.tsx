import type { ReactNode } from 'react';
import type { BadgeTone } from './styles';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200',
  primary: 'bg-primary-50 text-primary-700 ring-primary-200',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-700 ring-amber-200',
  danger: 'bg-red-50 text-red-700 ring-red-200',
  info: 'bg-cyan-50 text-cyan-700 ring-cyan-200',
};

interface BadgeProps {
  tone?: BadgeTone;
  icon?: ReactNode;
  size?: 'sm' | 'md';
  className?: string;
  children: ReactNode;
}

export default function Badge({ tone = 'neutral', icon, size = 'sm', className = '', children }: BadgeProps) {
  const sizeCls = size === 'sm' ? 'h-6 px-2 text-xs' : 'h-7 px-2.5 text-sm';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md font-medium ring-1 ring-inset whitespace-nowrap ${sizeCls} ${TONES[tone]} ${className}`}
    >
      {icon}
      {children}
    </span>
  );
}
