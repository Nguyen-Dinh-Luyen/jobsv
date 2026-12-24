// Đọc/ghi mảng JSON ở localStorage; lỗi (bị chặn, đầy, JSON hỏng) thì bỏ qua

export function readList<T>(key: string, isItem: (x: unknown) => x is T): T[] {
  try {
    const raw = localStorage.getItem(key);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(isItem) : [];
  } catch {
    return [];
  }
}

export function writeList(key: string, list: unknown[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // localStorage bị chặn hoặc đầy: bỏ qua
  }
}

export const isString = (x: unknown): x is string => typeof x === 'string';
