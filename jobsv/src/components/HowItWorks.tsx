import { FileUp, ScanText, ListChecks } from 'lucide-react';

const STEPS = [
  { icon: FileUp, title: 'Tải CV', desc: 'Chọn file PDF hoặc DOCX, tối đa 10MB.' },
  { icon: ScanText, title: 'Hệ thống phân tích', desc: 'Đọc nội dung CV, nhận diện kỹ năng và so với từng tin tuyển dụng.' },
  { icon: ListChecks, title: 'Nhận gợi ý kèm lý do', desc: 'Xem mức phù hợp, kỹ năng đã khớp và kỹ năng còn thiếu.' },
];

/** Ba bước dùng tính năng gợi ý việc làm theo CV */
export default function HowItWorks() {
  return (
    <section className="border-b border-slate-200 bg-white" aria-labelledby="how-title">
      <div className="container-page py-8">
        <h2 id="how-title" className="section-title">Cách hoạt động</h2>
        <ol className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
          {STEPS.map(({ icon: Icon, title, desc }, i) => (
            <li key={title} className="flex gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
                <Icon size={20} aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-semibold text-slate-900">
                  {i + 1}. {title}
                </h3>
                <p className="mt-0.5 text-sm text-slate-600">{desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
