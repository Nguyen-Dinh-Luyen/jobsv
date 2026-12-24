import { useSyncExternalStore } from 'react';
import { isString, readList, writeList } from '../utils/storage';

// Danh sách id việc làm đang chọn để so sánh (tối đa 3), lưu ở localStorage
const KEY = 'jobsv_compare_jobs';
export const COMPARE_MAX = 3;

let cache: string[] | null = null;
const listeners = new Set<() => void>();

function getSnapshot(): string[] {
  if (cache === null) cache = readList(KEY, isString).slice(0, COMPARE_MAX);
  return cache;
}

function write(next: string[]) {
  cache = next; // vẫn giữ trong bộ nhớ dù localStorage bị chặn
  writeList(KEY, next);
  listeners.forEach(l => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useCompare() {
  const ids = useSyncExternalStore(subscribe, getSnapshot, () => []);

  /** Trả về false nếu đã đủ số lượng tối đa */
  function toggle(id: string): boolean {
    const sid = String(id);
    const cur = getSnapshot();
    if (cur.includes(sid)) {
      write(cur.filter(x => x !== sid));
      return true;
    }
    if (cur.length >= COMPARE_MAX) return false;
    write([...cur, sid]);
    return true;
  }

  return {
    ids,
    has: (id: string) => ids.includes(String(id)),
    toggle,
    remove: (id: string) => write(getSnapshot().filter(x => x !== String(id))),
    clear: () => write([]),
  };
}
