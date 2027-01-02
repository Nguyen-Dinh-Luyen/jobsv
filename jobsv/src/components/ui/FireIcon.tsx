import { Flame } from 'lucide-react';

/** Ngọn lửa bập bùng đánh dấu tin tuyển gấp. Tự đứng yên khi người dùng tắt chuyển động. */
export default function FireIcon({ size = 14 }: { size?: number }) {
  return <Flame size={size} aria-hidden="true" className="shrink-0 origin-bottom animate-flicker fill-amber-300 text-orange-600" />;
}
