import { Link } from 'react-router-dom';
import { ArrowRight, Briefcase, MapPin, Sparkles } from 'lucide-react';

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
      <Link to="/recommendations" className="group reveal block overflow-hidden rounded-xl bg-gradient-to-br from-orange-700 to-red-600 p-4 text-white transition duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-orange-600/30">
        <Sparkles size={28} aria-hidden="true" />
        <span className="mt-2 block text-lg font-bold">Việc hợp với CV của bạn</span>
        <span className="mt-1 block text-sm">Xem mức phù hợp và kỹ năng còn thiếu.</span>
        <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold">
          Xem gợi ý <ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-1" />
        </span>
      </Link>

      <div className="card p-4">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <Briefcase size={18} className="text-primary-600" aria-hidden="true" /> Hình thức làm việc
        </h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {categories.map(c => (
            <li key={c.type}>
              <Link to={`/jobs?type=${encodeURIComponent(c.type)}`} className="block py-2 text-slate-700 transition-all hover:pl-2 hover:text-primary-700">
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className="card p-4">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <MapPin size={18} className="text-emerald-600" aria-hidden="true" /> Địa điểm
        </h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {locations.map(l => (
            <li key={l}>
              <Link to={`/jobs?location=${encodeURIComponent(l)}`} className="block py-2 text-slate-700 transition-all hover:pl-2 hover:text-primary-700">
                {l}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
