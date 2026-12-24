import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { jobService } from '../services/jobService';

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
          {industries.map(i => (
            <li key={i.name}>
              <Link
                to={`/jobs?industry=${encodeURIComponent(i.name)}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-slate-700 transition duration-200 hover:-translate-y-0.5 hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700 hover:shadow-soft"
              >
                <span className="truncate font-medium">{i.name}</span>
                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                  {i.count.toLocaleString('vi-VN')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
