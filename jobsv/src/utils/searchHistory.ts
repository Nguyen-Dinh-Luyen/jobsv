// Lịch sử từ khóa tìm kiếm, lưu ở localStorage của trình duyệt
import { isString, readList, writeList } from './storage';

const KEY ='jobsv_search_history';
const MAX = 8;

export function getSearchHistory(): string[] {
  return readList(KEY, isString);
}

export function addSearchHistory(keyword: string) {
  const k = keyword.trim();
  if (!k) return;
  writeList(KEY, [k, ...getSearchHistory().filter(x => x.toLowerCase() !== k.toLowerCase())].slice(0, MAX));
}
