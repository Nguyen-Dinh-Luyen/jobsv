import { useNavigate } from 'react-router-dom';
import { EvilBarChart } from './evilcharts/charts/recharts-bar-chart';
import type { ChartConfig } from './evilcharts/ui/recharts-chart';

const CONFIG = {
  count: { label: 'Số việc', colors: { light: ['#14b8a6', '#0f766e'] } },
} satisfies ChartConfig;

export interface ChartRow extends Record<string, unknown> {
  name: string;
  /** Tên rút gọn cho trục ngang */
  short: string;
  count: number;
}

/** Cột dọc (evilcharts); tải riêng vì thư viện biểu đồ khá nặng */
export default function JobMarketChart({ rows }: { rows: ChartRow[] }) {
  const navigate = useNavigate();

  return (
    <EvilBarChart
      data={rows}
      config={CONFIG}
      barRadius={8}
      className="aspect-auto h-72 [&_.recharts-cartesian-axis-tick_text]:fill-slate-600 [&_.recharts-label-list_text]:fill-slate-900"
      chartProps={{
        margin: { top: 24, right: 4, left: 4, bottom: 0 },
        style: { cursor: 'pointer' },
        // Bấm vào bất kỳ đâu trong khoảng của một cột, kể cả cột thấp, đều mở được ngành đó
        onClick: state => {
          const row = rows[Number(state.activeTooltipIndex ?? -1)];
          if (row) navigate(`/jobs?field=${encodeURIComponent(row.name)}`);
        },
      }}
    >
      <EvilBarChart.Grid />
      <EvilBarChart.XAxis dataKey="short" interval={0} />
      <EvilBarChart.Tooltip />
      <EvilBarChart.Bar
        dataKey="count"
        enableHoverHighlight
        barProps={{
          maxBarSize: 72,
          label: { position: 'top', fontSize: 13, fontWeight: 600 },
        }}
      />
    </EvilBarChart>
  );
}
