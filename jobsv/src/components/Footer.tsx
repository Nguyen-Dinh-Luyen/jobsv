import { Link } from 'react-router-dom';
import Logo from './ui/Logo';
import { useAuth } from '../context/AuthContext';

// Chỉ dẫn tới các route / tham số lọc đang hoạt động
const footerLinks: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: 'Việc làm',
    links: [
      { label: 'Tất cả việc làm', href: '/jobs' },
      { label: 'Thực tập', href: '/jobs?type=Thực+tập' },
      { label: 'Part-time', href: '/jobs?type=Part-time' },
      { label: 'Full-time / Fresher', href: '/jobs?type=Full-time' },
      { label: 'Freelance', href: '/jobs?type=Freelance' },
    ],
  },
  {
    title: 'Địa điểm',
    links: [
      { label: 'Hà Nội', href: '/jobs?location=Hà+Nội' },
      { label: 'TP.HCM', href: '/jobs?location=TP.HCM' },
      { label: 'Đà Nẵng', href: '/jobs?location=Đà+Nẵng' },
      { label: 'Remote', href: '/jobs?location=Remote' },
    ],
  },
];

const guestLinks = [
  { label: 'Đăng nhập', href: '/login' },
  { label: 'Đăng ký', href: '/register' },
  { label: 'Hồ sơ & CV', href: '/profile' },
];

const memberLinks = [
  { label: 'Hồ sơ & CV', href: '/profile' },
  { label: 'Việc đã lưu', href: '/saved-jobs' },
  { label: 'Gợi ý theo CV', href: '/recommendations' },
];

const CURRENT_YEAR = new Date().getFullYear();

export default function Footer() {
  const { isAuthenticated } = useAuth();
  const columns = [...footerLinks, { title: 'Tài khoản', links: isAuthenticated ? memberLinks : guestLinks }];

  return (
    <footer className="bg-slate-900">
      <div className="h-1 bg-gradient-to-r from-primary-600 via-emerald-500 to-orange-500" aria-hidden="true" />
      <div className="container-page py-10">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
          <div className="sm:col-span-2">
            <Logo inverted />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-300">
              Website tìm việc làm dành cho sinh viên: thực tập, part-time và việc làm fresher.
              Hỗ trợ gợi ý việc làm dựa trên nội dung CV.
            </p>
          </div>

          {columns.map(col => (
            <div key={col.title}>
              <h4 className="text-sm font-semibold text-white">{col.title}</h4>
              <ul className="mt-3 space-y-2">
                {col.links.map(l => (
                  <li key={l.label}>
                    <Link to={l.href} className="inline-block text-sm text-slate-300 transition hover:translate-x-1 hover:text-amber-300">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-8 border-t border-slate-700 pt-5 text-sm text-slate-400">
          © {CURRENT_YEAR} JOBSV — Đồ án hệ thống tìm kiếm việc làm cho sinh viên.
        </div>
      </div>
    </footer>
  );
}
