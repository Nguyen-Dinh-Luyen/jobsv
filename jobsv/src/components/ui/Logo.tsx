import { Link } from 'react-router-dom';

interface LogoProps {
  className?: string;
  /** Dùng trên nền tối */
  inverted?: boolean;
}

// Logo chỉ gồm chữ: phần "SV" tô cam để gợi tới sinh viên
export default function Logo({ className = '', inverted = false }: LogoProps) {
  return (
    <Link
      to="/"
      className={`inline-flex items-center rounded-md text-2xl font-extrabold tracking-tight transition-transform hover:scale-105 ${inverted ? 'text-white' : 'text-primary-700'} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${className}`}
      aria-label="JOBSV - Trang chủ"
    >
      JOB<span className={inverted ? 'text-amber-300' : 'text-orange-700'}>SV</span>
    </Link>
  );
}
