import { useEffect, useState } from 'react';
import HeroSearch from '../components/HeroSearch';
import HowItWorks from '../components/HowItWorks';
import FeaturedJobs from '../components/FeaturedJobs';
import IndustryList from '../components/IndustryList';
import TopCompanies from '../components/TopCompanies';
import RecentJobs from '../components/RecentJobs';
import { QuickFilterSidebar } from '../components/HomeSections';
import { jobService, companyService } from '../services/jobService';
import type { Company } from '../data/companies';

export default function HomePage() {
  const [topCompanies, setTopCompanies] = useState<Company[]>([]);
  const [totalJobs, setTotalJobs] = useState<number | undefined>();

  useEffect(() => {
    companyService
      .getTopCompanies()
      .then(list => setTopCompanies(list.slice(0, 6)))
      .catch(() => setTopCompanies([]));
    // Lấy tổng số tin đang mở (limit=1 cho nhẹ)
    jobService
      .getJobsPaged({ limit: 1 })
      .then(r => setTotalJobs(r.total))
      .catch(() => setTotalJobs(undefined));
  }, []);

  return (
    <>
      <HeroSearch totalJobs={totalJobs} />
      <HowItWorks />
      <IndustryList />
      <RecentJobs />
      <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-6 py-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <FeaturedJobs />
        <QuickFilterSidebar />
      </div>
      <TopCompanies companies={topCompanies} />
    </>
  );
}
