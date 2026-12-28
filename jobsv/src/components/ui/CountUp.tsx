import { useEffect, useState } from 'react';

/** Số đếm chạy tới giá trị thật; trình đọc màn hình chỉ đọc giá trị cuối */
export default function CountUp({ value, duration = 900 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = reduce ? 1 : Math.min(1, Math.max(0, (now - start) / duration));
      setShown(Math.round(value * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return (
    <>
      <span aria-hidden="true" className="tabular-nums">{shown.toLocaleString('vi-VN')}</span>
      <span className="sr-only">{value.toLocaleString('vi-VN')}</span>
    </>
  );
}
