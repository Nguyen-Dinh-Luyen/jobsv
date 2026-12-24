import { Link } from 'react-router-dom';

interface LogoProps {
  className?: string;
}

// Logo chỉ gồm chữ, một màu chủ đạo
export default function Logo({ className = '' }: LogoProps) {
  return (
    <Link
      to="/"
      className={`inline-flex items-center rounded-md text-2xl font-extrabold tracking-tight text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${className}`}
      aria-label="JOBSV - Trang chủ"
    >
      JOBSV
    </Link>
  );
}
