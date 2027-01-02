// Các hằng số và hàm dùng chung cho giao diện

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'cv';
export type ButtonSize = 'sm' | 'md' | 'lg';

// Phải viết đủ tên class: Tailwind loại bỏ class nào không xuất hiện nguyên chữ trong mã nguồn
const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  outline: 'btn-outline',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
  cv: 'btn-cv shine',
};

/** Ghép class cho button — dùng được cho cả <Link>/<a> muốn trông như button */
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', extra = '') {
  const sizeCls = size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : '';
  return ['btn', VARIANT_CLASS[variant], sizeCls, extra].filter(Boolean).join(' ');
}

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

/** Màu badge theo loại hình công việc — dùng thống nhất ở JobCard, trang chi tiết… */
export const JOB_TYPE_TONE: Record<string, BadgeTone> = {
  'Thực tập': 'primary',
  'Part-time': 'info',
  'Full-time': 'success',
  'Freelance': 'warning',
};

export type MatchTier = 'high' | 'medium' | 'low';

// Phân loại mức độ phù hợp theo %
export function getMatchTier(percent: number): MatchTier {
  if (percent >= 75) return 'high';
  if (percent >= 50) return 'medium';
  return 'low';
}

export const MATCH_TIER_LABEL: Record<MatchTier, string> = {
  high: 'Rất phù hợp',
  medium: 'Phù hợp',
  low: 'Có thể phù hợp',
};
