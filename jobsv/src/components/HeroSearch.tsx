import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileSearch, GitCompare, Heart } from 'lucide-react';
import SearchBar from './SearchBar';
import CVUploadModal from './CVUploadModal';

const POPULAR_KEYWORDS = ['Lập trình', 'Marketing', 'Thiết kế', 'Data Analyst', 'Kế toán', 'Gia sư'];

// Ba tính năng chính của trang; mục không có `to` thì mở hộp thoại tải CV
const FEATURES: { icon: typeof FileSearch; title: string; desc: string; to?: string }[] = [
  { icon: FileSearch, title: 'Gợi ý theo CV', desc: 'Tải CV lên để xem việc làm phù hợp' },
  { icon: GitCompare, title: 'So sánh việc làm', desc: 'Đặt tối đa 3 tin cạnh nhau', to: '/jobs' },
  { icon: Heart, title: 'Lưu việc yêu thích', desc: 'Xem lại các tin đã lưu bất cứ lúc nào', to: '/saved-jobs' },
];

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
    <section className="hero-bg">
      <div className="container-page relative z-10 py-10 sm:py-14">
        <div className="animate-fade-up">
          <h1 className="max-w-4xl text-2xl font-extrabold leading-tight text-slate-900 sm:text-4xl">
            Việc làm thêm, thực tập và fresher <span className="text-primary-600">dành cho sinh viên</span>
          </h1>
          {typeof totalJobs === 'number' && totalJobs > 0 && (
            <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-primary-200 bg-white/80 px-3 py-1 text-sm font-medium text-primary-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {totalJobs.toLocaleString('vi-VN')} tin tuyển dụng đang mở
            </p>
          )}
        </div>

        <SearchBar
          size="lg"
          className="mt-6 animate-fade-up shadow-soft-lg [animation-delay:100ms]"
          onSubmit={({ keyword, location }) => goSearch(keyword, location)}
        />

        <div className="mt-4 flex animate-fade-up flex-wrap items-center gap-2 text-sm [animation-delay:200ms]">
          <span className="text-slate-500">Từ khóa:</span>
          {POPULAR_KEYWORDS.map(tag => (
            <button key={tag} type="button" onClick={() => goSearch(tag)} className="chip chip-off">
              {tag}
            </button>
          ))}
        </div>

        <div className="mt-8 grid animate-fade-up gap-3 sm:grid-cols-3 [animation-delay:300ms]">
          {FEATURES.map(({ icon: Icon, title, desc, to }) => {
            const body = (
              <>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-white">
                  <Icon size={20} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">{title}</span>
                  <span className="block text-xs text-slate-600">{desc}</span>
                </span>
              </>
            );
            const cls = 'card card-interactive flex items-center gap-3 bg-white p-3 text-left';
            return to ? (
              <Link key={title} to={to} className={cls}>{body}</Link>
            ) : (
              <button key={title} type="button" onClick={() => setCvModalOpen(true)} className={cls}>{body}</button>
            );
          })}
        </div>
      </div>

      <CVUploadModal isOpen={cvModalOpen} onClose={() => setCvModalOpen(false)} />
    </section>
  );
}
