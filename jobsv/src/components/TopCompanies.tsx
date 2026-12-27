import { Link } from 'react-router-dom';
import type { Company } from '../data/companies';
import CompanyLogo from './ui/CompanyLogo';

interface TopCompaniesProps {
  companies: Company[];
}

/** Danh sách công ty từ API. Bấm vào → trang chi tiết công ty. */
export default function TopCompanies({ companies }: TopCompaniesProps) {
  if (companies.length === 0) return null;

  return (
    <section className="container-page pb-10">
      <h2 className="section-title">Doanh nghiệp đang tuyển dụng</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {companies.map(c => (
          <Link
            key={c.id}
            to={`/companies/${c.id}`}
            className="card card-interactive reveal group relative flex flex-col items-center overflow-hidden p-4 text-center"
          >
            <span className="absolute inset-x-0 top-0 h-10 bg-gradient-to-r from-primary-100 via-cyan-100 to-emerald-100 transition-all duration-300 group-hover:h-16" aria-hidden="true" />
            <CompanyLogo logo={c.logo} name={c.name} size="lg" className="relative shadow-md" />
            <span className="relative mt-3 line-clamp-2 text-sm font-semibold text-slate-900 group-hover:text-primary-700">
              {c.name}
            </span>
            {c.industry && <span className="mt-0.5 line-clamp-1 text-xs text-slate-600">{c.industry}</span>}
            {c.openJobs > 0 && (
              <span className="mt-2 rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary-700">{c.openJobs} việc làm</span>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}
