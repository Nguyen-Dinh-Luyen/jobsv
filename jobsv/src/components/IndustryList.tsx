import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Calculator, Code2, GraduationCap, Megaphone, Palette, ShoppingBag, Utensils, type LucideIcon } from 'lucide-react';
import CountUp from './ui/CountUp';
import { jobService } from '../services/jobService';

// Biểu tượng theo từ khóa trong tên ngành; không khớp thì dùng cặp táp
const ICONS: [RegExp, LucideIcon][] = [
  [/công nghệ|phần mềm|\bit\b/i, Code2],
  [/marketing|truyền thông/i, Megaphone],
  [/thiết kế|design/i, Palette],
  [/kế toán|tài chính|ngân hàng/i, Calculator],
  [/giáo dục|đào tạo/i, GraduationCap],
  [/bán|kinh doanh|thương mại/i, ShoppingBag],
  [/nhà hàng|ẩm thực|du lịch/i, Utensils],
];

const TONES = [
  'bg-primary-100 text-primary-700',
  'bg-emerald-100 text-emerald-700',
  'bg-orange-100 text-orange-700',
  'bg-rose-100 text-rose-700',
  'bg-cyan-100 text-cyan-800',
  'bg-amber-100 text-amber-800',
];

// Danh sách ngành đang có tin kèm số tin (số liệu lấy từ API, không có thì ẩn cả khối)
export default function IndustryList() {
  const [industries, setIndustries] = useState<{ name: string; count: number }[]>([]);

  useEffect(() => {
    jobService
      .getIndustries()
      .then(setIndustries)
      .catch(() => setIndustries([]));
  }, []);

  if (industries.length === 0) return null;

  return (
    <section className="border-b border-slate-200 bg-white">
      <div className="container-page py-8">
        <h2 className="section-title">Việc làm theo ngành</h2>
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 text-sm sm:grid-cols-3 lg:grid-cols-4">
          {industries.map((i, index) => {
            const Icon = ICONS.find(([re]) => re.test(i.name))?.[1] ?? Briefcase;
            return (
              <li key={i.name} className="reveal">
                <Link to={`/jobs?industry=${encodeURIComponent(i.name)}`} className="card card-interactive group flex h-full items-center gap-3 p-3 text-slate-800">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 ${TONES[index % TONES.length]}`}>
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="line-clamp-2 font-semibold group-hover:text-primary-700">{i.name}</span>
                    <span className="text-xs text-slate-600"><CountUp value={i.count} /> việc làm</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
