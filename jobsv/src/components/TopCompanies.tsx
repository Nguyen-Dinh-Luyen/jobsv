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
            className="card card-interactive group flex flex-col items-center p-4 text-center"
          >
            <CompanyLogo logo={c.logo} name={c.name} size="lg" />
            <span className="mt-3 line-clamp-2 text-sm font-semibold text-slate-900 group-hover:text-primary-700">
              {c.name}
            </span>
            {c.industry && <span className="mt-0.5 line-clamp-1 text-xs text-slate-500">{c.industry}</span>}
            {c.openJobs > 0 && (
              <span className="mt-2 text-xs font-medium text-primary-600">{c.openJobs} việc làm</span>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}
