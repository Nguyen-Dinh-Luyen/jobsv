// src/services/crawlerUtils.ts
// Kiểu dữ liệu và hàm chuẩn hóa dùng chung cho các nguồn crawl.

export type JobType = 'full-time' | 'part-time' | 'remote' | 'contract' | 'internship';
export type Level = 'intern' | 'junior' | 'mid' | 'senior' | 'lead' | 'manager';

/** Tin đã chuẩn hóa theo schema của bảng jobs, độc lập với nguồn. */
export interface CrawledJob {
  externalId: string;
  url: string;
  title: string;
  company: string;
  companyLogo: string | null;
  companyDescription: string | null;
  location: string | null;
  description: string | null;
  requirements: string | null;
  benefits: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  type: JobType;
  level: Level | null;
  tags: string[];
  deadline: string | null;
}

export const USD_RATE = 25000; // tỉ giá ước lượng USD → VND
export const MAX_SALARY = 2_000_000_000; // giới hạn INTEGER của cột salary_*
export const USER_AGENT = 'Mozilla/5.0 (compatible; JobsVStudentCrawler/1.0)';

// ─── Tiện ích chuẩn hóa ──────────────────────────────────────────
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** HTML → text thuần, giữ xuống dòng ở <br>, <p>, <li>; giải mã &amp; &#43;... */
export function htmlToText(html: unknown): string | null {
  if (typeof html !== 'string' || !html.trim()) return null;
  const text = html
    .replace(/<\s*li[^>]*>/gi, '- ')
    .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/div>|<\/h\d>|<\/ul>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text || null;
}

export const norm = (s: string | null | undefined) =>
  (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

export function levelFrom(levelVi: string | undefined, title: string): Level | null {
  const s = norm(levelVi);
  const t = norm(title);
  if (/thuc tap|intern/.test(s) || /thuc tap|intern/.test(t)) return 'intern';
  if (/moi tot nghiep|fresher|junior/.test(s) || /fresher|junior/.test(t)) return 'junior';
  if (/truong nhom|giam sat|lead|supervisor/.test(s)) return 'lead';
  if (/truong phong|quan ly|giam doc|dieu hanh|manager|director|head/.test(s)) return 'manager';
  if (/senior|\bsr\b/.test(t) || /chuyen gia/.test(s)) return 'senior';
  if (/nhan vien/.test(s)) return 'mid';
  return null;
}

export function typeFrom(title: string): JobType {
  const t = norm(title);
  if (/thuc tap|intern/.test(t)) return 'internship';
  if (/remote|tu xa/.test(t)) return 'remote';
  if (/part.?time|ban thoi gian/.test(t)) return 'part-time';
  if (/freelance|cong tac vien|hop dong/.test(t)) return 'contract';
  return 'full-time';
}

export const toVnd = (n: unknown, currency: string | undefined): number | null => {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return null;
  const vnd = Math.round(/usd/i.test(currency ?? '') ? v * USD_RATE : v);
  return vnd <= MAX_SALARY ? vnd : null;
};
