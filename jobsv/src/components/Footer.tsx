import { Link } from 'react-router-dom';
import Logo from './ui/Logo';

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
  {
    title: 'Tài khoản',
    links: [
      { label: 'Đăng nhập', href: '/login' },
      { label: 'Đăng ký', href: '/register' },
      { label: 'Hồ sơ & CV', href: '/profile' },
    ],
  },
];

const CURRENT_YEAR = new Date().getFullYear();

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="container-page py-10">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
          <div className="sm:col-span-2">
            <Logo />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-500">
              Website tìm việc làm dành cho sinh viên: thực tập, part-time và việc làm fresher.
              Hỗ trợ gợi ý việc làm dựa trên nội dung CV.
            </p>
          </div>

          {footerLinks.map(col => (
            <div key={col.title}>
              <h4 className="text-sm font-semibold text-slate-900">{col.title}</h4>
              <ul className="mt-3 space-y-2">
                {col.links.map(l => (
                  <li key={l.label}>
                    <Link to={l.href} className="text-sm text-slate-500 hover:text-primary-600">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-8 border-t border-slate-100 pt-5 text-xs text-slate-400">
          © {CURRENT_YEAR} JOBSV — Đồ án hệ thống tìm kiếm việc làm cho sinh viên.
        </div>
      </div>
    </footer>
  );
}
