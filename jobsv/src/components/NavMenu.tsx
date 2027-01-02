import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowRight, Bookmark, Building2, ChevronDown, ClipboardCheck, Search, ThumbsUp } from 'lucide-react';
import type { Company } from '../data/companies';
import { companyService, jobService, type JobMarket } from '../services/jobService';
import CompanyLogo from './ui/CompanyLogo';
import Skeleton from './ui/Skeleton';

export type MenuKey = 'jobs' | 'companies';

// Từ khóa được so với tiêu đề tin (tham số ?position=)
const POSITIONS = [
  { label: 'Nhân viên kinh doanh', query: 'nhân viên kinh doanh' },
  { label: 'Kế toán', query: 'kế toán' },
  { label: 'Marketing', query: 'marketing' },
  { label: 'Kỹ sư', query: 'kỹ sư' },
  { label: 'Developer', query: 'developer' },
  { label: 'Thiết kế', query: 'thiết kế' },
  { label: 'Tư vấn', query: 'tư vấn' },
  { label: 'Nhân sự', query: 'nhân sự' },
  { label: 'Trưởng phòng', query: 'trưởng phòng' },
  { label: 'Thực tập sinh', query: 'thực tập' },
  { label: 'Chăm sóc khách hàng', query: 'chăm sóc khách hàng' },
  { label: 'Bán hàng', query: 'bán hàng' },
  { label: 'Hành chính', query: 'hành chính' },
  { label: 'Content', query: 'content' },
];

// Lối tắt ở cột đầu của bảng "Việc làm"
const SHORTCUTS = [
  { label: 'Tìm việc làm', href: '/jobs', icon: Search },
  { label: 'Việc làm đã lưu', href: '/saved-jobs', icon: Bookmark },
  { label: 'Việc làm đã ứng tuyển', href: '/applications', icon: ClipboardCheck },
  { label: 'Việc làm phù hợp', href: '/recommendations', icon: ThumbsUp },
];
// Số lĩnh vực hiện ra (nhiều tin nhất trước); còn lại xem ở trang Việc làm
const FIELD_LIMIT = 7;

// Giữ kết quả giữa các lần mở menu; lỗi thì bỏ để lần sau tải lại
const cache = new Map<string, Promise<unknown>>();
function loadOnce<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) {
    cache.set(key, load().catch(err => {
      cache.delete(key);
      throw err;
    }));
  }
  return cache.get(key) as Promise<T>;
}

function useMenuData<T>(key: string, load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    loadOnce(key, load).then(
      d => alive && setData(d),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [key, load]);
  return { data, failed };
}

const loadMarket = () => jobService.getMarket();
const loadCompanies = () => companyService.getHiringCompanies(6);

const itemCls =
  'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-primary-200 hover:text-primary-950 hover:[-webkit-text-stroke:0.6px_currentColor]';
const headingCls = 'mb-2 px-3 text-sm font-medium uppercase tracking-wide text-slate-500';
const footerCls = 'mt-2 inline-flex items-center gap-1 px-2 py-2 text-sm font-semibold text-primary-600 hover:underline';

function LoadingRows() {
  return (
    <div className="space-y-2 px-2 py-1">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-5 w-full" />
      ))}
    </div>
  );
}

function JobsPanel({ wide }: { wide: boolean }) {
  const { data, failed } = useMenuData<JobMarket>('market', loadMarket);
  const divider = wide ? 'border-l border-slate-100 pl-4' : '';
  return (
    <div className={wide ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1.2fr)] gap-4' : 'space-y-4'}>
      <div>
        <p className={headingCls}>Việc làm</p>
        <ul>
          {SHORTCUTS.map(({ label, href, icon: Icon }) => (
            <li key={href}>
              <Link to={href} className={itemCls}>
                <Icon size={18} className="shrink-0 text-primary-600" aria-hidden="true" /> {label}
              </Link>
            </li>
          ))}
        </ul>
        <p className={`${headingCls} mt-4`}>Công ty</p>
        <Link to="/companies" className={itemCls}>
          <Building2 size={18} className="shrink-0 text-primary-600" aria-hidden="true" /> Danh sách công ty
        </Link>
      </div>

      <div className={divider}>
        <p className={headingCls}>Việc làm theo vị trí</p>
        <ul className={wide ? 'grid grid-flow-col grid-rows-7 gap-x-2' : ''}>
          {POSITIONS.map(p => (
            <li key={p.query}>
              <Link to={`/jobs?position=${encodeURIComponent(p.query)}`} className={itemCls}>
                Việc làm {p.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className={divider}>
        <p className={headingCls}>Việc làm theo lĩnh vực</p>
        {failed ? (
          <p className="px-3 py-2 text-sm text-slate-500">Chưa tải được danh sách lĩnh vực.</p>
        ) : !data ? (
          <LoadingRows />
        ) : (
          <ul>
            {data.fields.slice(0, FIELD_LIMIT).map(f => (
              <li key={f.name}>
                <Link to={`/jobs?field=${encodeURIComponent(f.name)}`} className={itemCls}>
                  Việc làm {f.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function CompaniesPanel({ wide }: { wide: boolean }) {
  const { data, failed } = useMenuData<Company[]>('companies', loadCompanies);
  return (
    <>
      <p className={headingCls}>Đang tuyển nhiều nhất</p>
      {failed ? (
        <p className="px-2 py-2 text-sm text-slate-500">Chưa tải được danh sách công ty.</p>
      ) : !data ? (
        <LoadingRows />
      ) : (
        <ul className={wide ? 'grid grid-cols-3 gap-2' : ''}>
          {data.map(c => (
            <li key={c.id}>
              <Link to={`/companies/${c.id}`} className="group flex items-center gap-3 rounded-md p-2 transition-colors hover:bg-primary-200">
                <CompanyLogo logo={c.logo} name={c.name} />
                <span className="min-w-0">
                  <span className="line-clamp-2 text-sm font-semibold text-slate-800 group-hover:text-primary-950 group-hover:[-webkit-text-stroke:0.6px_currentColor]">{c.name}</span>
                  <span className="text-xs text-primary-700">{c.openJobs} việc đang tuyển</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link to="/companies" className={footerCls}>
        Xem tất cả công ty <ArrowRight size={14} />
      </Link>
    </>
  );
}

export function MenuPanel({ menu, wide }: { menu: MenuKey; wide: boolean }) {
  return menu === 'jobs' ? <JobsPanel wide={wide} /> : <CompaniesPanel wide={wide} />;
}

/** Khối mở / thu mượt theo chiều cao, dùng cho menu điện thoại */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  const [used, setUsed] = useState(false);
  if (open && !used) setUsed(true);
  return (
    <div
      className={`grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-smooth ${
        open ? 'visible grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0'
      }`}
    >
      <div className="overflow-hidden">{used && children}</div>
    </div>
  );
}

/** Một mục trên thanh điều hướng desktop: rê chuột hoặc Tab tới là mở bảng, bấm chữ vẫn vào trang */
export function NavMenuItem({
  menu,
  label,
  href,
  className,
}: {
  menu: MenuKey;
  label: string;
  href: string;
  className: (state: { isActive: boolean }) => string;
}) {
  const [open, setOpen] = useState(false);
  // Nội dung chỉ dựng từ lần mở đầu tiên, sau đó giữ lại để bảng mờ dần khi đóng
  const [used, setUsed] = useState(false);
  if (open && !used) setUsed(true);
  const location = useLocation();

  // Chuyển trang (kể cả chỉ đổi bộ lọc) thì đóng bảng
  useEffect(() => setOpen(false), [location.key]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const load = menu === 'jobs' ? loadOnce('market', loadMarket) : loadOnce('companies', loadCompanies);
      // Dựng sẵn nội dung (đang ẩn) để hiệu ứng mở không bị khựng
      load.then(() => setUsed(true)).catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [menu]);

  // Đóng trễ một chút để lỡ tay trượt ra ngoài không bị mất bảng
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setOpen(false), 150);
    return () => clearTimeout(timer);
  }, [leaving]);

  return (
    <div
      className="flex"
      onPointerEnter={e => {
        if (e.pointerType !== 'mouse') return;
        setLeaving(false);
        setOpen(true);
      }}
      onPointerLeave={e => e.pointerType === 'mouse' && setLeaving(true)}
      onFocus={e => e.target.matches(':focus-visible') && setOpen(true)}
      onBlur={e => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
      onKeyDown={e => e.key === 'Escape' && setOpen(false)}
    >
      <NavLink to={href} className={className}>
        {label}
        <ChevronDown size={18} strokeWidth={2.75} aria-hidden="true" className={`-mr-1 transition-transform duration-300 ${open ? 'rotate-180 text-primary-600' : 'text-slate-600'}`} />
        {/* Mấu nhọn của bảng, nằm ngay dưới tiêu đề */}
        <span
          aria-hidden="true"
          className={`absolute -bottom-2.5 left-1/2 z-20 -ml-2.5 h-5 w-5 rotate-45 rounded-tl-[3px] bg-white transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`}
        />
      </NavLink>
      <div
        className={`absolute inset-x-0 top-full transition-[opacity,transform,visibility] duration-300 ease-smooth ${
          open ? 'visible z-10 translate-y-0 opacity-100' : 'pointer-events-none invisible z-0 -translate-y-2 opacity-0'
        }`}
      >
        <div className="container-page">
          {used && (
            <div className="max-h-[calc(100vh-5rem)] overflow-y-auto rounded-xl bg-white p-5 shadow-soft-lg ring-1 ring-slate-900/5">
              <MenuPanel menu={menu} wide />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
