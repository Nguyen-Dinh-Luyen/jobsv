import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  /** center: hộp thoại giữa màn hình; sheet: trượt từ đáy trên điện thoại, giữa màn hình từ sm trở lên */
  variant?: 'center' | 'sheet';
  /** false: đang xử lý, không cho đóng */
  dismissible?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Hộp thoại / bottom sheet: giữ focus bên trong, đóng bằng Esc, trả focus về chỗ cũ khi đóng */
export default function Dialog(props: DialogProps) {
  const [mounted, setMounted] = useState(props.open);
  if (props.open && !mounted) setMounted(true);

  // Đóng: giữ lại thêm một nhịp cho hiệu ứng mờ dần rồi mới gỡ khỏi trang
  useEffect(() => {
    if (props.open) return;
    const timer = setTimeout(() => setMounted(false), 200);
    return () => clearTimeout(timer);
  }, [props.open]);

  return mounted ? <DialogContent {...props} /> : null;
}

function DialogContent({ open, onClose, title, description, variant = 'center', dismissible = true, footer, children }: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // Giữ giá trị mới nhất để effect bên dưới chỉ chạy một lần, không giành lại focus khi cha render lại
  const latest = useRef({ onClose, dismissible });
  useEffect(() => {
    latest.current = { onClose, dismissible };
  });

  useEffect(() => {
    const panel = panelRef.current!;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (latest.current.dismissible) latest.current.onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.getClientRects().length > 0);
      const first = items[0] ?? panel;
      const last = items[items.length - 1] ?? panel;
      const current = document.activeElement;
      const outside = !panel.contains(current) || current === panel;
      if (e.shiftKey ? outside || current === first : !panel.contains(current) || current === last) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    }

    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);

  const sheet = variant === 'sheet';

  const closing = !open;

  return createPortal(
    <div className={`fixed inset-0 z-50 flex justify-center ${closing ? 'pointer-events-none' : ''} ${sheet ? 'items-end sm:items-center sm:p-4' : 'items-center p-4'}`}>
      <div className={`absolute inset-0 bg-slate-900/50 ${closing ? 'animate-overlay-out' : 'animate-overlay-in'}`} aria-hidden="true" onClick={() => dismissible && onClose()} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative flex w-full flex-col overflow-hidden bg-white shadow-soft-lg focus:outline-none ${
          sheet ? 'max-h-[85vh] rounded-t-xl sm:max-w-lg sm:rounded-xl' : 'max-h-[90vh] max-w-xl rounded-xl'
        } ${sheet ? (closing ? 'animate-sheet-out' : 'animate-sheet-in') : closing ? 'animate-dialog-out' : 'animate-dialog-in'}`}
      >
        <div className="h-1.5 shrink-0 bg-gradient-to-r from-primary-600 via-emerald-500 to-orange-500" aria-hidden="true" />
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-gradient-to-r from-primary-50 to-white px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-bold text-slate-900">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-slate-600">{description}</p>}
          </div>
          <button type="button" onClick={onClose} disabled={!dismissible} className="btn btn-ghost btn-icon -mr-2 -mt-1 shrink-0 hover:bg-primary-100 hover:text-primary-900" aria-label="Đóng">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-5">{children}</div>
        {footer && <div className="border-t border-slate-200 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
