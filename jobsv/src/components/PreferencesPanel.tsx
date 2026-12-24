// Form sở thích tìm việc: địa điểm, lương mong muốn, ngành + mức quan trọng của từng tiêu chí.
// Lưu xong thì báo trang cha tải lại gợi ý.
import { useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { preferencesService, type JobPreferences, type PreferenceWeights } from '../services/preferencesService';
import { jobService } from '../services/jobService';
import { useLocations } from '../hooks/useLocations';
import { useToast } from '../context/ToastContext';
import type { AppliedPreferences } from '../services/cvService';
import Button from './ui/Button';
import Skeleton from './ui/Skeleton';

const WEIGHT_LABELS: [keyof PreferenceWeights, string][] = [
  ['content', 'Nội dung CV (kỹ năng, kinh nghiệm)'],
  ['location', 'Địa điểm'],
  ['salary', 'Mức lương'],
  ['industry', 'Ngành nghề'],
];

const MILLION = 1_000_000;
/** Số địa điểm hiện sẵn (danh sách đã xếp theo số tin giảm dần); còn lại nằm sau "Xem thêm" */
const VISIBLE_LOCATIONS = 8;

interface PreferencesPanelProps {
  /** Sở thích ML đã áp dụng ở lần gợi ý gần nhất, dùng để hiện giá trị tự suy ra từ CV */
  applied?: AppliedPreferences;
  onSaved: () => void;
  /** true: bỏ khung và tiêu đề (khi nơi chứa đã có tiêu đề) */
  bare?: boolean;
}

export default function PreferencesPanel({ applied, onSaved, bare = false }: PreferencesPanelProps) {
  const toast = useToast();
  const locationOptions = useLocations().filter(o => o.value !== 'all');
  const [industryOptions, setIndustryOptions] = useState<string[]>([]);
  const [prefs, setPrefs] = useState<JobPreferences | null>(null);
  const [salaryText, setSalaryText] = useState('');
  const [saving, setSaving] = useState(false);
  const [showAllLocations, setShowAllLocations] = useState(false);

  useEffect(() => {
    preferencesService
      .get()
      .then(p => {
        setPrefs(p);
        setSalaryText(p.salaryMin ? String(p.salaryMin / MILLION) : '');
      })
      .catch(() => toast.error('Không tải được sở thích tìm việc.'));
    jobService.getIndustries().then(list => setIndustryOptions(list.map(i => i.name))).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải một lần khi mở trang
  }, []);

  if (!prefs) return <Skeleton className="h-64 w-full rounded-lg" />;

  const update = (patch: Partial<JobPreferences>) => setPrefs({ ...prefs, ...patch });
  const toggle = (key: 'locations' | 'industries', value: string) => {
    const list = prefs[key];
    update({ [key]: list.includes(value) ? list.filter(v => v !== value) : [...list, value] });
  };

  // Tiêu chí nào chưa chọn giá trị thì không tính, nên phần trăm chia lại cho các tiêu chí đang bật
  const active: Record<keyof PreferenceWeights, boolean> = {
    content: true,
    location: prefs.locations.length > 0 || (applied?.sources.location === 'cv'),
    salary: Number(salaryText) > 0,
    industry: prefs.industries.length > 0 || (applied?.sources.industry === 'cv'),
  };
  const totalActive = WEIGHT_LABELS.reduce((s, [k]) => s + (active[k] ? prefs.weights[k] : 0), 0);
  const share = (k: keyof PreferenceWeights) =>
    active[k] && totalActive > 0 ? Math.round((prefs.weights[k] / totalActive) * 100) : 0;

  async function handleSave() {
    if (!prefs) return;
    const salary = Number(salaryText.replace(',', '.'));
    if (salaryText && (!Number.isFinite(salary) || salary < 0)) {
      toast.error('Mức lương mong muốn không hợp lệ.');
      return;
    }
    setSaving(true);
    try {
      const saved = await preferencesService.save({
        ...prefs,
        salaryMin: salary > 0 ? Math.round(salary * MILLION) : null,
      });
      setPrefs(saved);
      toast.success('Đã lưu. Đang cập nhật gợi ý…');
      onSaved();
    } catch {
      toast.error('Không lưu được sở thích. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  const chip = (on: boolean) => `chip ${on ? 'chip-on' : 'chip-off'}`;

  return (
    <div className={bare ? 'space-y-4' : 'card space-y-4 p-4'}>
      {!bare && (
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <SlidersHorizontal size={16} className="text-primary-600" /> Ưu tiên của bạn
        </h2>
      )}

      <div>
        <p className="label">Địa điểm</p>
        <div className="flex flex-wrap gap-1.5">
          {(showAllLocations
            ? locationOptions
            : locationOptions.filter((o, i) => i < VISIBLE_LOCATIONS || prefs.locations.includes(o.value))
          ).map(o => (
            <button key={o.value} type="button" aria-pressed={prefs.locations.includes(o.value)} onClick={() => toggle('locations', o.value)} className={chip(prefs.locations.includes(o.value))}>
              {o.value}
            </button>
          ))}
          {locationOptions.length > VISIBLE_LOCATIONS && (
            <button type="button" onClick={() => setShowAllLocations(v => !v)} className="px-1 text-xs font-medium text-primary-600 hover:underline">
              {showAllLocations ? 'Thu gọn' : `Xem thêm (${locationOptions.length - VISIBLE_LOCATIONS})`}
            </button>
          )}
        </div>
        {prefs.locations.length === 0 && applied?.sources.location === 'cv' && (
          <p className="mt-1.5 text-xs text-slate-500">Đang dùng &quot;{applied.locations.join(', ')}&quot; theo CV. Chọn để thay đổi.</p>
        )}
      </div>

      <div>
        <label htmlFor="pref-salary" className="label">Lương tối thiểu mong muốn (triệu/tháng)</label>
        <input
          id="pref-salary"
          type="number"
          min={0}
          step="0.5"
          inputMode="decimal"
          className="input"
          placeholder="Ví dụ: 10"
          value={salaryText}
          onChange={e => setSalaryText(e.target.value)}
        />
      </div>

      <div>
        <p className="label">Ngành nghề</p>
        <div className="flex flex-wrap gap-1.5">
          {industryOptions.map(name => (
            <button key={name} type="button" aria-pressed={prefs.industries.includes(name)} onClick={() => toggle('industries', name)} className={chip(prefs.industries.includes(name))}>
              {name}
            </button>
          ))}
        </div>
        {prefs.industries.length === 0 && applied?.sources.industry === 'cv' && (
          <p className="mt-1.5 text-xs text-slate-500">Đang dùng &quot;{applied.industries.join(', ')}&quot; theo CV. Chọn để thay đổi.</p>
        )}
      </div>

      <div>
        <p className="label">Mức quan trọng</p>
        <div className="space-y-3">
          {WEIGHT_LABELS.map(([key, label]) => (
            <div key={key}>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <label htmlFor={`pref-w-${key}`} className={active[key] ? 'text-slate-700' : 'text-slate-500'}>{label}</label>
                <span className="tabular-nums text-slate-500">{active[key] ? `${share(key)}%` : 'chưa đặt'}</span>
              </div>
              <input
                id={`pref-w-${key}`}
                type="range"
                min={0}
                max={100}
                step={5}
                className="w-full accent-primary-600"
                value={prefs.weights[key]}
                onChange={e => update({ weights: { ...prefs.weights, [key]: Number(e.target.value) } })}
              />
            </div>
          ))}
        </div>
        <p className="mt-1 text-sm text-slate-500">Tiêu chí chưa đặt giá trị sẽ không được tính.</p>
      </div>

      <Button className="w-full" loading={saving} onClick={handleSave}>Lưu và cập nhật gợi ý</Button>
    </div>
  );
}
