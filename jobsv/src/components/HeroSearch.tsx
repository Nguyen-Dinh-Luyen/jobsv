import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileUp } from 'lucide-react';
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
    <section className="border-b border-primary-100 bg-primary-50">
      <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-6 py-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-center lg:gap-10">
        <div className="animate-fade-up">
          <h1 className="text-balance text-2xl font-extrabold leading-tight text-slate-900 sm:text-4xl">
            Việc làm thêm, thực tập và fresher <span className="text-primary-700">dành cho sinh viên</span>
          </h1>
          {typeof totalJobs === 'number' && totalJobs > 0 && (
            <p className="mt-2 text-sm font-medium text-slate-700">{totalJobs.toLocaleString('vi-VN')} tin tuyển dụng đang mở</p>
          )}

          <SearchBar size="lg" className="mt-5" onSubmit={({ keyword, location }) => goSearch(keyword, location)} />

          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-600">Từ khóa:</span>
            {POPULAR_KEYWORDS.map(tag => (
              <button key={tag} type="button" onClick={() => goSearch(tag)} className="chip chip-off">
                {tag}
              </button>
            ))}
          </div>
        </div>

        {/* Gợi ý theo CV là điểm khác biệt của trang nên là lời kêu gọi chính */}
        <div className="card animate-fade-up border-primary-200 p-5 shadow-soft-md [animation-delay:100ms]">
          <h2 className="text-lg font-bold text-slate-900">Chưa biết nên tìm gì?</h2>
          <p className="mt-1 text-sm text-slate-600">Tải CV để xem việc nào hợp với bạn, vì sao hợp và còn thiếu kỹ năng gì.</p>
          <button type="button" onClick={() => setCvModalOpen(true)} aria-haspopup="dialog" className="btn btn-primary btn-lg mt-4 w-full">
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
