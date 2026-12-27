import Decor from '../components/ui/Decor';
import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MapPin, Users, Globe, Calendar, Briefcase, ChevronLeft } from 'lucide-react';
import { companyService } from '../services/jobService';
import { useSavedJobs } from '../hooks/useSavedJobs';
import CompanyLogo from '../components/ui/CompanyLogo';
import JobCard, { JobCardSkeleton } from '../components/JobCard';
import EmptyState from '../components/ui/EmptyState';
import Skeleton from '../components/ui/Skeleton';
import { buttonClass } from '../components/ui/styles';
import type { Company } from '../data/companies';
import type { Job } from '../data/jobs';

// Trang chi tiết công ty: thông tin chung + các việc làm đang tuyển
export default function CompanyDetailPage() {
  const { id = '' } = useParams();
  const { isSaved, isPending, toggle } = useSavedJobs();
  const [company, setCompany] = useState<Company | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    const res = await companyService.getCompanyDetail(id);
    if (res) {
      setCompany(res.company);
      setJobs(res.jobs);
    } else {
      setNotFound(true);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="container-page flex-1 py-6">
        <div className="card flex gap-4 p-6">
          <Skeleton className="h-20 w-20 rounded-md" />
          <div className="flex-1 space-y-3">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
        <div className="mt-6 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <JobCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  if (notFound || !company) {
    return (
      <div className="container-page flex-1 py-6">
        <div className="card">
          <EmptyState
            icon={<Briefcase size={24} />}
            title="Không tìm thấy công ty"
            description="Công ty không tồn tại hoặc không tải được dữ liệu."
            action={
              <Link to="/companies" className={buttonClass('primary')}>
                Xem danh sách công ty
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const info = [
    { icon: MapPin, text: company.location },
    { icon: Users, text: company.size },
    { icon: Calendar, text: company.foundedYear ? `Thành lập năm ${company.foundedYear}` : '' },
  ].filter(i => i.text);

  return (
    <div className="container-page flex-1 py-6">
      <Link to="/companies" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-primary-700">
        <ChevronLeft size={16} /> Danh sách công ty
      </Link>

      {/* Thông tin công ty */}
      <div className="card animate-fade-up overflow-hidden">
        <div className="banner h-24" aria-hidden="true">
          <Decor />
        </div>
        <div className="flex flex-col gap-4 px-6 pb-6 pt-4 sm:flex-row">
          <CompanyLogo logo={company.logo} name={company.name} size="lg" className="relative -mt-14 h-20 w-20 shadow-lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{company.name}</h1>
            {company.industry && <p className="mt-0.5 text-sm text-slate-500">{company.industry}</p>}
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-slate-600">
              {info.map(({ icon: Icon, text }) => (
                <span key={text} className="inline-flex items-center gap-1.5">
                  <Icon size={14} className="text-slate-400" /> {text}
                </span>
              ))}
              {company.website && (
                <a
                  href={company.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-primary-700 hover:underline"
                >
                  <Globe size={14} /> Website
                </a>
              )}
            </div>
          </div>
        </div>
        {company.description && (
          <div className="mt-5 border-t border-slate-100 pt-5">
            <h2 className="mb-2 text-base font-semibold text-slate-900">Giới thiệu công ty</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{company.description}</p>
          </div>
        )}
      </div>

      {/* Việc làm đang tuyển */}
      <h2 className="mb-3 mt-8 text-lg font-bold text-slate-900">Việc làm đang tuyển ({company.openJobs})</h2>
      {company.openJobs > jobs.length && (
        <p className="-mt-2 mb-3 text-sm text-slate-500">Đang hiển thị {jobs.length} tin đầu tiên.</p>
      )}
      {jobs.length === 0 ? (
        <div className="card">
          <EmptyState icon={<Briefcase size={24} />} title="Công ty chưa có tin tuyển dụng nào" />
        </div>
      ) : (
        <div className="space-y-3">
          {jobs.map(job => (
            <JobCard
              key={job.id}
              job={job}
              saved={isSaved(job.id)}
              savePending={isPending(job.id)}
              onToggleSave={toggle}
            />
          ))}
        </div>
      )}
    </div>
  );
}
