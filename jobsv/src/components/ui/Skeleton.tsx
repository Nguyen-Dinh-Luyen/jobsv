interface SkeletonProps {
  className?: string;
}

/** Khối placeholder nhấp nháy khi đang tải dữ liệu */
export default function Skeleton({ className = '' }: SkeletonProps) {
  return <div className={`animate-pulse rounded-md bg-slate-200/80 ${className}`} />;
}
