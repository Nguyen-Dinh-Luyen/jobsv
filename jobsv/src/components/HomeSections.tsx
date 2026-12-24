import { Link } from 'react-router-dom';

const categories = [
  { type: 'Thực tập', label: 'Thực tập' },
  { type: 'Part-time', label: 'Part-time' },
  { type: 'Full-time', label: 'Full-time / Fresher' },
  { type: 'Freelance', label: 'Freelance' },
];

const locations = ['Hà Nội', 'TP.HCM', 'Đà Nẵng', 'Remote'];

// Cột bên phải trang chủ: danh sách link lọc nhanh theo hình thức và địa điểm
export function QuickFilterSidebar() {
  return (
    <aside className="space-y-4">
      <div className="card p-4">
        <h2 className="font-semibold text-slate-900">Hình thức làm việc</h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {categories.map(c => (
            <li key={c.type}>
              <Link to={`/jobs?type=${encodeURIComponent(c.type)}`} className="block py-2 text-slate-700 hover:text-primary-700">
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className="card p-4">
        <h2 className="font-semibold text-slate-900">Địa điểm</h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {locations.map(l => (
            <li key={l}>
              <Link to={`/jobs?location=${encodeURIComponent(l)}`} className="block py-2 text-slate-700 hover:text-primary-700">
                {l}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
