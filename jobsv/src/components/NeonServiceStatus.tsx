import { useEffect, useState } from 'react';
import { Database, Bot, Zap, CheckCircle2, XCircle, RefreshCw, X } from 'lucide-react';
import type { ReactNode } from 'react';

interface ServiceHealth {
  connected: boolean;
  error?: string;
}

/** Kết quả của GET /api/neon/health (vite.config.ts). Việc kiểm tra chạy phía Node nên khóa bí mật không xuống trình duyệt. */
interface NeonSuiteHealth {
  postgres: ServiceHealth;
  aiGateway: ServiceHealth & { modelsCount?: number };
  realtime: ServiceHealth;
  totalLatencyMs: number;
}

interface ServiceRowProps {
  icon: ReactNode;
  name: string;
  ok: boolean;
  detail: string;
}

// Một dòng trạng thái của dịch vụ
function ServiceRow({ icon, name, ok, detail }: ServiceRowProps) {
  return (
    <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="text-slate-400">{icon}</span>
        <div>
          <div className="font-medium text-slate-900">{name}</div>
          <div className="text-xs text-slate-500">{detail}</div>
        </div>
      </div>
      {ok ? (
        <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
      ) : (
        <XCircle size={16} className="shrink-0 text-red-500" />
      )}
    </div>
  );
}

// Hộp kiểm tra kết nối Neon, chỉ hiển thị khi chạy dev
export default function NeonServiceStatus() {
  const [suite, setSuite] = useState<NeonSuiteHealth | null>(null);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const runTest = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/neon/health');
      setSuite((await res.json()) as NeonSuiteHealth);
    } catch {
      setSuite(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runTest();
  }, []);

  const allOk = !!suite && suite.postgres.connected && suite.aiGateway.connected && suite.realtime.connected;

  return (
    <div className="fixed bottom-[calc(var(--compare-h,0px)+var(--action-h,0px)+1rem)] left-4 z-30">
      {isOpen ? (
        <div className="w-80 rounded-lg border border-slate-200 bg-white p-4 shadow-md">
          <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-3">
            <span className="text-sm font-semibold text-slate-900">Trạng thái dịch vụ Neon</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={runTest}
                disabled={loading}
                title="Kiểm tra lại"
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Đóng"
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="space-y-2 text-sm">
            <ServiceRow
              icon={<Database size={16} />}
              name="Postgres"
              ok={!!suite?.postgres.connected}
              detail={suite?.postgres.connected ? 'Đã kết nối' : suite?.postgres.error ?? 'Chưa kết nối'}
            />
            <ServiceRow
              icon={<Bot size={16} />}
              name="AI Gateway"
              ok={!!suite?.aiGateway.connected}
              detail={suite?.aiGateway.connected ? `${suite.aiGateway.modelsCount} model` : suite?.aiGateway.error ?? 'Lỗi'}
            />
            <ServiceRow
              icon={<Zap size={16} />}
              name="Realtime"
              ok={!!suite?.realtime.connected}
              detail={suite?.realtime.connected ? 'Đã khởi tạo' : suite?.realtime.error ?? 'Lỗi'}
            />
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <span className={`h-2 w-2 rounded-full ${allOk ? 'bg-emerald-500' : 'bg-red-500'}`} />
          Neon
        </button>
      )}
    </div>
  );
}
