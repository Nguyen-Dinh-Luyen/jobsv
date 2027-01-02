import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, ChevronDown, LogOut, User, Briefcase, Home, FileSearch, ClipboardList, Building2, Heart, LayoutDashboard, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Logo from './ui/Logo';
import { Collapse, MenuPanel, NavMenuItem, type MenuKey } from './NavMenu';
import Skeleton from './ui/Skeleton';
import { buttonClass } from './ui/styles';

// menu: mục có bảng xổ xuống
const navLinks: { label: string; href: string; icon: typeof Home; end: boolean; menu?: MenuKey }[] = [
  { label: 'Trang chủ', href: '/', icon: Home, end: true },
  { label: 'Việc làm', href: '/jobs', icon: Briefcase, end: false, menu: 'jobs' },
  { label: 'Công ty', href: '/companies', icon: Building2, end: false, menu: 'companies' },
  { label: 'Gợi ý theo CV', href: '/recommendations', icon: FileSearch, end: false },
];

// Menu tài khoản (cần đăng nhập)
const accountLinks = [
  { label: 'Hồ sơ cá nhân', href: '/profile', icon: User },
  { label: 'Việc đã lưu', href: '/saved-jobs', icon: Heart },
  { label: 'Việc đã ứng tuyển', href: '/applications', icon: ClipboardList },
];

// Menu riêng của nhà tuyển dụng
const employerLinks = [
  { label: 'Quản lý tuyển dụng', href: '/employer', icon: LayoutDashboard },
  { label: 'Hồ sơ công ty', href: '/employer/company', icon: Building2 },
  { label: 'Tài khoản', href: '/profile', icon: User },
];

// Admin có đủ: trang quản trị, công cụ tuyển dụng và phần việc đã lưu / ứng tuyển
const adminLinks = [
  { label: 'Quản trị', href: '/admin', icon: ShieldCheck },
  ...employerLinks.slice(0, 2),
  { label: 'Việc đã lưu', href: '/saved-jobs', icon: Heart },
  { label: 'Việc đã ứng tuyển', href: '/applications', icon: ClipboardList },
  employerLinks[2],
];

function Avatar({ name, size = 'sm' }: { name: string; size?: 'sm' | 'md' }) {
  const cls = size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm';
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-primary-600 font-semibold text-white ${cls}`}>
      {name.trim()[0]?.toUpperCase() ?? '?'}
    </span>
  );
}

export default function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  // Mục đang mở rộng trong menu điện thoại
  const [expanded, setExpanded] = useState<MenuKey | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const menuLinks = user?.role === 'admin' ? adminLinks : user?.role === 'employer' ? employerLinks : accountLinks;

  // Đổ bóng cho header khi trang đã cuộn xuống
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      setDropdownOpen(false);
      setMobileOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Chuyển trang thì đóng menu
  useEffect(() => {
    setMobileOpen(false);
    setDropdownOpen(false);
    setExpanded(null);
  }, [location.key]);

  // Click ra ngoài thì đóng dropdown
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  function handleLogout() {
    logout();
    setDropdownOpen(false);
    setMobileOpen(false);
    navigate('/');
  }

  const navCls = ({ isActive }: { isActive: boolean }) =>
    `group relative flex h-16 items-center px-3 text-sm font-semibold transition-colors ${
      isActive ? 'text-primary-700' : 'text-slate-700 hover:text-primary-700'
    }`;

  return (
    <header
      className={`sticky top-0 z-40 border-b border-slate-200 bg-white transition-[background-color,box-shadow] duration-300 hover:bg-slate-100 ${
        scrolled ? 'shadow-soft-md' : ''
      }`}
    >
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Logo />
          <nav className="hidden items-stretch gap-1 md:flex">
            {navLinks.map(({ label, href, end, menu }) =>
              menu ? (
                <NavMenuItem key={href} menu={menu} label={label} href={href} className={navCls} />
              ) : (
                <NavLink key={href} to={href} end={end} className={navCls}>
                  {label}
                </NavLink>
              ),
            )}
          </nav>
        </div>

        {/* Desktop: tài khoản */}
        <div className="hidden items-center gap-2 md:flex">
          {isLoading ? (
            <Skeleton className="h-9 w-32 rounded-lg" />
          ) : isAuthenticated && user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDropdownOpen(!dropdownOpen)}
                aria-expanded={dropdownOpen}
                className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
              >
                <Avatar name={user.name} />
                <span className="max-w-[8rem] truncate">{user.name}</span>
                <ChevronDown size={14} className={`text-slate-400 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
              </button>
                <div
                  className={`absolute right-0 top-full mt-2 w-60 origin-top-right overflow-hidden rounded-md border border-slate-200 bg-white py-1 shadow-soft-lg transition-[opacity,transform,visibility] duration-[400ms] ease-out ${
                    dropdownOpen ? 'visible translate-y-0 scale-100 opacity-100' : 'invisible -translate-y-4 scale-90 opacity-0'
                  }`}
                >
                  <div className="border-b border-slate-100 px-4 py-3">
                    <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
                    <p className="truncate text-xs text-slate-500">{user.email}</p>
                  </div>
                  {menuLinks.map(({ label, href, icon: Icon }) => (
                    <Link
                      key={href}
                      to={href}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 transition-colors hover:bg-primary-200 hover:text-primary-950 hover:[-webkit-text-stroke:0.6px_currentColor]"
                    >
                      <Icon size={16} className="text-slate-400" /> {label}
                    </Link>
                  ))}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 border-t border-slate-100 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50"
                  >
                    <LogOut size={16} /> Đăng xuất
                  </button>
                </div>
            </div>
          ) : (
            <>
              <Link to="/login" className={buttonClass('ghost')}>
                Đăng nhập
              </Link>
              <Link to="/register" className={buttonClass('primary')}>
                Đăng ký
              </Link>
            </>
          )}
        </div>

        {/* Mobile toggle */}
        <button
          type="button"
          className="btn btn-ghost btn-icon md:hidden"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-expanded={mobileOpen}
          aria-label="Menu"
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {/* Mobile menu */}
      <div className="md:hidden">
        <Collapse open={mobileOpen}>
        <div className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-slate-200 bg-white">
          <nav className="container-page space-y-1 py-3">
            {navLinks.map(({ label, href, icon: Icon, end, menu }) => (
              <div key={href}>
                <div className="flex items-center gap-1">
                  <NavLink
                    to={href}
                    end={end}
                    className={({ isActive }) =>
                      `flex flex-1 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive ? 'bg-primary-50 text-primary-700' : 'text-slate-700 hover:bg-slate-50'
                      }`
                    }
                  >
                    <Icon size={18} className="text-slate-400" />
                    {label}
                  </NavLink>
                  {menu && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={() => setExpanded(expanded === menu ? null : menu)}
                      aria-expanded={expanded === menu}
                      aria-label={`Mở thêm mục ${label}`}
                    >
                      <ChevronDown size={18} className={`transition-transform ${expanded === menu ? 'rotate-180' : ''}`} />
                    </button>
                  )}
                </div>
                {menu && (
                  <Collapse open={expanded === menu}>
                    <div className="ml-3 border-l border-slate-100 py-2 pl-3">
                      <MenuPanel menu={menu} wide={false} />
                    </div>
                  </Collapse>
                )}
              </div>
            ))}
          </nav>
          <div className="container-page border-t border-slate-100 py-4">
            {isAuthenticated && user ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Avatar name={user.name} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
                    <p className="truncate text-xs text-slate-500">{user.email}</p>
                  </div>
                </div>
                <div className="space-y-1">
                  {menuLinks.map(({ label, href, icon: Icon }) => (
                    <NavLink
                      key={href}
                      to={href}
                      // Không để "/employer" sáng cùng lúc với "/employer/company"
                      end
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                          isActive ? 'bg-primary-50 text-primary-700' : 'text-slate-700 hover:bg-slate-50'
                        }`
                      }
                    >
                      <Icon size={18} className="text-slate-400" /> {label}
                    </NavLink>
                  ))}
                </div>
                <button type="button" onClick={handleLogout} className={buttonClass('danger', 'md', 'w-full')}>
                  <LogOut size={16} /> Đăng xuất
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link to="/login" className={buttonClass('secondary')}>
                  Đăng nhập
                </Link>
                <Link to="/register" className={buttonClass('primary')}>
                  Đăng ký
                </Link>
              </div>
            )}
          </div>
        </div>
        </Collapse>
      </div>
    </header>
  );
}
