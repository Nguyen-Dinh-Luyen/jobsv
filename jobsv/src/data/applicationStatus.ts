import type { ApplicationStatus } from '../services/applicationService';
import type { BadgeTone } from '../components/ui/styles';

export const APPLICATION_STATUS: Record<ApplicationStatus, { label: string; tone: BadgeTone; description: string }> = {
  pending: { label: 'Chờ xử lý', tone: 'warning', description: 'Hồ sơ đã được gửi, đang chờ nhà tuyển dụng xem.' },
  reviewing: { label: 'Đã xem', tone: 'info', description: 'Nhà tuyển dụng đã xem và đang đánh giá hồ sơ của bạn.' },
  interview: { label: 'Đang phỏng vấn', tone: 'primary', description: 'Bạn được mời phỏng vấn. Hãy theo dõi email để nhận lịch hẹn.' },
  offer: { label: 'Được chấp nhận', tone: 'success', description: 'Chúc mừng! Nhà tuyển dụng đã chấp nhận hồ sơ của bạn.' },
  rejected: { label: 'Bị từ chối', tone: 'danger', description: 'Hồ sơ chưa phù hợp với vị trí này. Đừng nản, hãy thử các cơ hội khác.' },
  withdrawn: { label: 'Đã rút hồ sơ', tone: 'neutral', description: 'Bạn đã rút hồ sơ ứng tuyển cho vị trí này.' },
};

/** Thứ tự các bước trên thanh tiến trình */
export const APPLICATION_STEPS: { key: ApplicationStatus; label: string }[] = [
  { key: 'pending', label: 'Đã nộp hồ sơ' },
  { key: 'reviewing', label: 'Nhà tuyển dụng đã xem' },
  { key: 'interview', label: 'Phỏng vấn' },
  { key: 'offer', label: 'Kết quả' },
];
