import { FileUp, ScanText, ListChecks } from 'lucide-react';

const STEPS = [
  { tone: 'from-primary-500 to-primary-700', icon: FileUp, title: 'Thả CV', desc: 'Chọn file PDF hoặc DOCX, tối đa 10MB.' },
  { tone: 'from-emerald-600 to-teal-700', icon: ScanText, title: 'Để tụi mình soi', desc: 'Đọc nội dung CV, nhận diện kỹ năng và so với từng tin tuyển dụng.' },
  { tone: 'from-orange-500 to-red-600', icon: ListChecks, title: 'Nhận job kèm lý do', desc: 'Xem mức phù hợp, kỹ năng đã khớp và kỹ năng còn thiếu.' },
];

/** Ba bước dùng tính năng gợi ý việc làm theo CV */
export default function HowItWorks() {
  return (
    <section className="border-b border-slate-200 bg-white" aria-labelledby="how-title">
      <div className="container-page py-8">
        <h2 id="how-title" className="section-title">3 bước là ra job hợp gu</h2>
        <ol className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
          {STEPS.map(({ icon: Icon, title, desc, tone }, i) => (
            <li key={title} className="card card-interactive reveal group flex gap-3 p-4">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 ${tone}`}>
                <Icon size={22} aria-hidden="true" />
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
