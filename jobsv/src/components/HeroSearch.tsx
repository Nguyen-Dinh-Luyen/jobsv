import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileUp, Sparkles, TrendingUp } from 'lucide-react';
import CountUp from './ui/CountUp';
import Decor from './ui/Decor';
import SearchBar from './SearchBar';
import CVUploadModal from './CVUploadModal';

const POPULAR_KEYWORDS = ['Lập trình', 'Marketing', 'Thiết kế', 'Data Analyst', 'Kế toán', 'Gia sư'];

interface HeroSearchProps {
  /** Tổng số việc làm đang tuyển (lấy từ API); không có thì không hiển thị */
  totalJobs?: number;
}

export default function HeroSearch({ totalJobs }: HeroSearchProps) {
  const [cvModalOpen, setCvModalOpen] = useState(false);
  const navigate = useNavigate();

  function goSearch(keyword: string, location = 'all') {
    const params = new URLSearchParams();
    if (keyword) params.set('keyword', keyword);
    if (location !== 'all') params.set('location', location);
    navigate(`/jobs?${params.toString()}`);
  }

  return (
    <section className="banner">
      <Decor />
      <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-6 py-8 sm:py-14 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-center lg:gap-10">
        <div className="animate-fade-up">
          <h1 className="text-balance text-2xl font-extrabold leading-tight sm:text-4xl sm:leading-tight lg:text-[2.75rem] lg:leading-tight">
            Việc làm thêm, thực tập và fresher <span className="text-amber-300">dành cho sinh viên</span>
          </h1>
          {typeof totalJobs === 'number' && totalJobs > 0 && (
            <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
              <TrendingUp size={16} className="text-emerald-300" aria-hidden="true" />
              <span><CountUp value={totalJobs} /> tin tuyển dụng đang mở</span>
            </p>
          )}

          <SearchBar size="lg" className="mt-5 text-slate-900 !shadow-xl !shadow-primary-950/30" onSubmit={({ keyword, location }) => goSearch(keyword, location)} />

          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-primary-50">Từ khóa:</span>
            {POPULAR_KEYWORDS.map(tag => (
              <button key={tag} type="button" onClick={() => goSearch(tag)} className="chip chip-banner">
                {tag}
              </button>
            ))}
          </div>
        </div>

        {/* Gợi ý theo CV là điểm khác biệt của trang nên là lời kêu gọi chính */}
        <div className="card animate-fade-up border-0 p-5 text-slate-900 shadow-2xl shadow-primary-950/40 [animation-delay:100ms]">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 text-white">
            <Sparkles size={24} aria-hidden="true" />
          </span>
          <h2 className="text-lg font-bold text-slate-900">Chưa biết nên tìm gì?</h2>
          <p className="mt-1 text-sm text-slate-600">Tải CV để xem việc nào hợp với bạn, vì sao hợp và còn thiếu kỹ năng gì.</p>
          <button type="button" onClick={() => setCvModalOpen(true)} aria-haspopup="dialog" className="btn btn-accent shine btn-lg mt-4 w-full">
            <FileUp size={18} aria-hidden="true" /> Gợi ý việc theo CV
          </button>
          <div className="mt-3 flex justify-center gap-5 text-sm">
            <Link to="/jobs" className="font-medium text-primary-700 hover:underline">So sánh việc làm</Link>
            <Link to="/saved-jobs" className="font-medium text-primary-700 hover:underline">Tin đã lưu</Link>
          </div>
        </div>
      </div>

      <CVUploadModal isOpen={cvModalOpen} onClose={() => setCvModalOpen(false)} />
    </section>
  );
}
