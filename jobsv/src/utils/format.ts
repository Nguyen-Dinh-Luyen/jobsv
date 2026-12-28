// Các hàm định dạng hiển thị dùng chung

/** "Hôm nay", "3 ngày trước", "2 tuần trước"… */
export function timeAgo(dateStr?: string): string {
  if (!dateStr) return '';
  const t = new Date(dateStr).getTime();
  if (Number.isNaN(t)) return '';
  const days = Math.floor((Date.now() - t) / 86_400_000);
  if (days <= 0) return 'Hôm nay';
  if (days === 1) return 'Hôm qua';
  if (days < 7) return `${days} ngày trước`;
  if (days < 30) return `${Math.floor(days / 7)} tuần trước`;
  return `${Math.floor(days / 30)} tháng trước`;
}

export interface DeadlineInfo {
  text: string;
  /** expired = đã hết hạn, soon = còn ≤ 3 ngày, normal = còn dài */
  level: 'expired' | 'soon' | 'normal';
}

/** Số ngày còn lại tới hạn nộp hồ sơ; null nếu tin không có hạn hợp lệ */
export function deadlineInfo(dateStr?: string | null): DeadlineInfo | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(d) - startOfDay(new Date())) / 86_400_000);
  if (days < 0) return { text: 'Đã hết hạn', level: 'expired' };
  if (days === 0) return { text: 'Hết hạn hôm nay', level: 'soon' };
  if (days <= 3) return { text: `Còn ${days} ngày`, level: 'soon' };
  return { text: `Còn ${days} ngày`, level: 'normal' };
}

/** dd/mm/yyyy, trả về '—' nếu không có ngày hợp lệ */
export function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('vi-VN');
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Làm sạch match_reason của ML: bỏ emoji đầu câu và phần nhãn mức độ (giao diện đã có chỉ báo riêng) */
export function cleanReason(reason?: string): string | undefined {
  if (!reason) return undefined;
  const text = reason
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/^(Rất phù hợp|Phù hợp|Có thể phù hợp)\s*—\s*/, '');
  return text.charAt(0).toLocaleUpperCase('vi-VN') + text.slice(1);
}
