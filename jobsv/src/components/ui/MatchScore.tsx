// Thanh hiển thị % phù hợp giữa CV và công việc
import { getMatchTier, MATCH_TIER_LABEL, type MatchTier } from './styles';

const TIER_STYLE: Record<MatchTier, { bar: string; text: string }> = {
  high: { bar: 'bg-gradient-to-r from-teal-500 to-emerald-500', text: 'text-emerald-700' },
  medium: { bar: 'bg-gradient-to-r from-primary-600 to-emerald-500', text: 'text-primary-700' },
  low: { bar: 'bg-gradient-to-r from-orange-500 to-amber-400', text: 'text-amber-700' },
};

interface MatchScoreProps {
  percent: number;
  /** compact: chỉ thanh + %, full: kèm nhãn mức độ */
  variant?: 'compact' | 'full';
  className?: string;
  /** Thay nhãn mức độ khi % cao nhưng không nên gọi là "phù hợp" (vd. không khớp kỹ năng nào) */
  warning?: string;
}

export default function MatchScore({ percent, variant = 'full', className = '', warning }: MatchScoreProps) {
  const value = Math.round(Math.min(100, Math.max(0, percent)));
  const tier = warning ? 'low' : getMatchTier(value);
  const style = TIER_STYLE[tier];

  return (
    <div className={className}>
      {variant === 'full' && (
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className={`text-sm font-semibold ${style.text}`}>{warning ?? MATCH_TIER_LABEL[tier]}</span>
          <span className={`text-base font-bold tabular-nums ${style.text}`}>{value}% {warning ? 'tương đồng' : 'phù hợp'}</span>
        </div>
      )}
      <div className="flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
          <div className={`h-full rounded-full ${style.bar} origin-left animate-grow transition-[width] duration-500`} style={{ width: `${value}%` }} />
        </div>
        {variant === 'compact' && (
          <span className={`text-xs font-bold tabular-nums ${style.text}`}>{value}%</span>
        )}
      </div>
    </div>
  );
}
