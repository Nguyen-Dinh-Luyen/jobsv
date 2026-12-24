import { useEffect, useState } from 'react';
import { jobService } from '../services/jobService';
import { LOCATIONS, type FilterOption } from '../data/filters';

// Cache theo phiên để các component dùng chung không gọi API lặp lại
let cached: FilterOption[] | null = null;
let pending: Promise<FilterOption[]> | null = null;

function loadLocations(): Promise<FilterOption[]> {
  pending ??= jobService
    .getLocations()
    .then(list => {
      cached = [
        LOCATIONS[0],
        ...list.map(l => ({ value: l.name, label: `${l.name} (${l.count.toLocaleString('vi-VN')})` })),
      ];
      return cached;
    })
    .catch(() => {
      pending = null; // lần sau thử lại
      return LOCATIONS;
    });
  return pending;
}

/** Danh sách địa điểm lấy từ DB (kèm số tin); lỗi hoặc đang tải thì dùng danh sách tĩnh. */
export function useLocations(): FilterOption[] {
  const [options, setOptions] = useState<FilterOption[]>(cached ?? LOCATIONS);

  useEffect(() => {
    let alive = true;
    loadLocations().then(list => alive && setOptions(list));
    return () => {
      alive = false;
    };
  }, []);

  return options;
}
