// src/services/jsonLdSources.ts
// Nguồn crawl đọc dữ liệu schema.org/JobPosting (JSON-LD) nhúng trong trang chi tiết tin.
// Chỉ dùng các đường dẫn mà robots.txt của trang cho phép. Trang trả về 403/429 thì dừng, không tìm cách vượt chặn.

import { htmlToText, levelFrom, typeFrom, toVnd, norm, sleep, USER_AGENT, type CrawledJob } from './crawlerUtils';

/** 'it' = chỉ ngành CNTT, '' = mọi ngành */
export type Category = 'it' | '';

interface JsonLdSource {
  listUrl: (page: number, category: Category) => string;
  jobLink: RegExp; // nhóm 1: đường dẫn tin, nhóm 2: mã tin
}

export const JSONLD_SOURCES = {
  careerviet: {
    listUrl: (page, category) =>
      `https://careerviet.vn/viec-lam/${category === 'it' ? 'cntt-phan-mem-c1' : 'tat-ca-viec-lam'}-trang-${page}-vi.html`,
    jobLink: /href="((?:https:\/\/careerviet\.vn)?\/vi\/tim-viec-lam\/[^"?#]+\.([0-9A-F]{6,})\.html)"/g,
  },
  careerlink: {
    listUrl: (page, category) =>
      `https://www.careerlink.vn/${category === 'it' ? 'viec-lam/cntt-phan-mem/19' : 'vieclam/list'}?page=${page}`,
    jobLink: /href="(\/tim-viec-lam\/[^"?#/]+\/(\d+))[^"]*"/g,
  },
  timviec365: {
    // Chỉ có danh mục CNTT: trang tìm kiếm chung bị robots.txt chặn
    listUrl: (page) => `https://timviec365.vn/viec-lam-it-phan-mem-c13v0?page=${page}`,
    jobLink: /href="((?:https:\/\/timviec365\.vn)?\/[^"?#]+-p(\d{5,})\.html)"/g,
  },
} satisfies Record<string, JsonLdSource>;

export type JsonLdSite = keyof typeof JSONLD_SOURCES;

class Blocked extends Error {}

async function getHtml(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(30000) });
  if (res.status === 403 || res.status === 429) throw new Blocked(`${new URL(url).host} trả về HTTP ${res.status}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return res.text();
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function findPosting(html: string): any {
  for (const [, raw] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    if (!raw.includes('JobPosting')) continue;
    try {
      // Một số trang để ký tự xuống dòng trần trong chuỗi JSON
      const data = JSON.parse(raw.replace(/[\u0000-\u001f]+/g, ' '));
      if (data['@type'] === 'JobPosting') return data;
    } catch { /* khối JSON hỏng thì bỏ qua */ }
  }
  return null;
}

/** Phần "Yêu cầu công việc" thường không nằm trong JSON-LD nên lấy từ HTML */
function requirementsFrom(html: string): string | null {
  const m = html.match(/<(h[23])[^>]*>\s*(?:<[^>]+>\s*)*(?:Yêu [Cc]ầu [Cc]ông [Vv]iệc|Yêu cầu ứng viên|Kinh nghiệm\s*\/\s*Kỹ năng chi tiết)[\s\S]*?<\/\1>([\s\S]*?)(?=<h[1-4][\s>]|<\/section>)/);
  return htmlToText(m?.[2])?.slice(0, 5000) ?? null;
}

function salaryFrom(base: any): [number | null, number | null] {
  const v = base?.value;
  const unit = String(v?.unitText ?? 'MONTH').toUpperCase();
  if (unit !== 'MONTH' && unit !== 'YEAR') return [null, null];
  const per = unit === 'YEAR' ? 12 : 1;
  const conv = (n: unknown) => toVnd(Number(n) / per, base?.currency);
  let min = conv(v?.minValue ?? v?.value);
  let max = conv(v?.maxValue ?? v?.value);
  if (min !== null && max !== null && min > max) [min, max] = [max, min];
  return [min, max];
}

function mapPosting(data: any, html: string, url: string, externalId: string): CrawledJob | null {
  const text = (v: unknown) => htmlToText(Array.isArray(v) ? v.join(', ') : v);
  const title = (text(data.title) ?? '').replace(/\n/g, ' ');
  const company = (text(data.hiringOrganization?.name) ?? '').replace(/\n/g, ' ');
  if (!title || !company) return null;

  const places: any[] = [data.jobLocation ?? []].flat();
  const location = [...new Set(places.map((p) => p?.address?.addressRegion).filter(Boolean))].join(', ');
  const industries = String(data.industry ?? '').split(',').map((s) => s.trim()).filter((s) => s && s.length <= 40);
  const [salaryMin, salaryMax] = salaryFrom(data.baseSalary);

  const months = Number(data.experienceRequirements?.monthsOfExperience);
  const fresher = /moi tot nghiep|thuc tap/.test(norm(String(data.industry ?? '')));
  const level = levelFrom(undefined, title)
    ?? (fresher ? 'junior' : Number.isFinite(months) ? (months >= 60 ? 'senior' : months >= 12 ? 'mid' : 'junior') : null);

  const logo = data.hiringOrganization?.logo;
  return {
    externalId,
    url,
    title: title.slice(0, 255),
    company: company.slice(0, 255),
    companyLogo: typeof logo === 'string' && logo.startsWith('http') ? logo.slice(0, 500) : null,
    companyDescription: text(data.hiringOrganization?.description),
    location: location ? location.slice(0, 255) : null,
    description: text(data.description),
    requirements: requirementsFrom(html),
    benefits: text(data.jobBenefits),
    salaryMin,
    salaryMax,
    type: typeFrom(title),
    level,
    tags: [...new Set(industries)].slice(0, 10),
    deadline: typeof data.validThrough === 'string' ? data.validThrough.slice(0, 10) : null,
  };
}

/** Duyệt các trang danh sách, chỉ tải chi tiết tin chưa có và trả về tin còn hạn. */
export async function* fetchJsonLd(
  site: JsonLdSite,
  opts: { category: Category; maxJobs: number; delayMs: number; knownIds: Set<string> },
) {
  const source = JSONLD_SOURCES[site];
  const today = new Date().toISOString().slice(0, 10);
  const seen = new Set(opts.knownIds);
  let yielded = 0;
  let emptyPages = 0;

  // Dừng khi 15 trang liên tiếp không có tin mới (hết danh sách hoặc toàn tin đã lấy/hết hạn)
  for (let page = 1; yielded < opts.maxJobs && emptyPages < 15; page++) {
    const listUrl = source.listUrl(page, opts.category);
    let links: RegExpMatchArray[];
    try {
      links = [...(await getHtml(listUrl)).matchAll(source.jobLink)];
    } catch (err) {
      if (err instanceof Blocked || page === 1) throw err;
      console.warn(`[Crawl] Bỏ qua trang: ${(err as Error).message}`);
      emptyPages++;
      continue;
    }

    let added = 0;
    for (const [, href, id] of links) {
      if (yielded >= opts.maxJobs) break;
      if (seen.has(id)) continue;
      seen.add(id);
      await sleep(opts.delayMs);
      const url = new URL(href, listUrl).href;
      try {
        const html = await getHtml(url);
        const data = findPosting(html);
        const job = data && mapPosting(data, html, url, id);
        if (!job || (job.deadline && job.deadline < today)) continue;
        added++;
        yielded++;
        yield job;
      } catch (err) {
        if (err instanceof Blocked) {
          console.warn(`[Crawl] Dừng: ${err.message}`);
          return; // giữ lại các tin đã lấy được
        }
        console.warn(`[Crawl] Bỏ qua tin: ${(err as Error).message}`);
      }
    }
    emptyPages = added ? 0 : emptyPages + 1;
    await sleep(opts.delayMs);
  }
}
