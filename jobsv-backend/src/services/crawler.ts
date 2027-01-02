// src/services/crawler.ts
// Crawl tin tuyển dụng từ trang ngoài vào bảng companies + jobs (source = 'crawled').
//
// Hỗ trợ: VietnamWorks (API tìm kiếm JSON công khai mà chính trang web đang gọi),
// CareerViet, CareerLink, timviec365 (dữ liệu JobPosting trong trang, xem jsonLdSources.ts).
// ITviec, TopCV, Vieclam24h chưa hỗ trợ: các trang này chặn client tự động (HTTP 403).

import { pool } from '../db/pool';
import { mlClient } from './mlClient';
import { canonicalCompanyName } from './companyAlias';
import { htmlToText, levelFrom, typeFrom, toVnd, sleep, USER_AGENT, type CrawledJob } from './crawlerUtils';
import { fetchJsonLd, JSONLD_SOURCES, type JsonLdSite } from './jsonLdSources';

export interface CrawlOptions {
  query?: string;       // VietnamWorks: từ khóa; trang khác: 'it' = chỉ CNTT; rỗng = mọi tin
  maxJobs?: number;     // tối đa số tin lấy về
  delayMs?: number;     // nghỉ giữa các trang để không làm quá tải máy chủ nguồn
  embed?: boolean;      // gọi ML service tạo embedding cho tin mới/đổi
  dryRun?: boolean;     // chỉ lấy và chuẩn hóa, không ghi DB
}

export interface CrawlResult {
  site: string;
  fetched: number;
  inserted: number;
  updated: number;
  deactivated: number;
  embedded: number;
}

// ─── VietnamWorks ────────────────────────────────────────────────
const VW_API = 'https://ms.vietnamworks.com/job-search/v1.0/search';
const VW_PAGE_SIZE = 50;

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapVietnamWorks(raw: any): CrawledJob | null {
  const title = String(raw.jobTitle ?? '').trim();
  const company = String(raw.companyName ?? '').trim();
  if (!raw.jobId || !title || !company) return null;

  let salaryMin = toVnd(raw.salaryMin, raw.salaryCurrency);
  let salaryMax = toVnd(raw.salaryMax, raw.salaryCurrency);
  if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) [salaryMin, salaryMax] = [salaryMax, salaryMin];

  const benefits = (raw.benefits ?? [])
    .map((b: any) => {
      const value = htmlToText(b.benefitValue);
      return value ? `- ${b.benefitNameVI ?? b.benefitName}: ${value.replace(/\n+/g, '; ')}` : null;
    })
    .filter(Boolean)
    .join('\n');

  const cities: string[] = [...new Set<string>((raw.workingLocations ?? []).map((l: any) => l.cityNameVI).filter(Boolean))];
  const tags: string[] = [...new Set<string>((raw.skills ?? []).map((s: any) => String(s.skillName ?? '').trim()).filter((s: string) => s && s.length <= 40))].slice(0, 10);
  const deadline = typeof raw.expiredOn === 'string' ? raw.expiredOn.slice(0, 10) : null;

  return {
    externalId: String(raw.jobId),
    url: String(raw.jobUrl ?? ''),
    title: title.slice(0, 255),
    company: company.slice(0, 255),
    companyLogo: raw.companyLogo ? String(raw.companyLogo).slice(0, 500) : null,
    companyDescription: htmlToText(raw.companyProfile),
    location: cities.length ? cities.join(', ').slice(0, 255) : null,
    description: htmlToText(raw.jobDescription),
    requirements: htmlToText(raw.jobRequirement),
    benefits: benefits || null,
    salaryMin,
    salaryMax,
    type: typeFrom(title),
    level: levelFrom(raw.jobLevelVI, title),
    tags,
    deadline,
  };
}

async function* fetchVietnamWorks(opts: Required<Pick<CrawlOptions, 'query' | 'maxJobs' | 'delayMs'>>) {
  let yielded = 0;
  for (let page = 0; yielded < opts.maxJobs; page++) {
    const res = await fetch(VW_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
      body: JSON.stringify({
        userId: 0, query: opts.query, filter: [], ranges: [], order: [],
        hitsPerPage: VW_PAGE_SIZE, page, retrieveFields: [], summaryVersion: '',
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`VietnamWorks trả về HTTP ${res.status}`);

    const body = (await res.json()) as { data?: unknown[] };
    const hits = body.data ?? [];
    for (const raw of hits) {
      const job = mapVietnamWorks(raw);
      if (job) { yield job; if (++yielded >= opts.maxJobs) return; }
    }
    if (hits.length < VW_PAGE_SIZE) return; // trang cuối
    await sleep(opts.delayMs);
  }
}

// ─── Ghi vào DB ──────────────────────────────────────────────────
async function saveJobs(site: string, jobs: CrawledJob[]) {
  const client = await pool.connect();
  const companyCache = new Map<string, string>();
  const touched: { id: string; job: CrawledJob }[] = [];
  let inserted = 0;
  let updated = 0;

  try {
    await client.query('BEGIN');
    for (const j of jobs) {
      const companyName = canonicalCompanyName(j.company);
      const key = companyName.toLowerCase();
      let companyId = companyCache.get(key);
      if (!companyId) {
        const found = await client.query<{ id: string }>(
          'SELECT id FROM companies WHERE LOWER(name) = $1 LIMIT 1', [key]
        );
        companyId = found.rows[0]?.id ?? (await client.query<{ id: string }>(
          'INSERT INTO companies (name, description, logo_url, location) VALUES ($1, $2, $3, $4) RETURNING id',
          [companyName, j.companyDescription, j.companyLogo, j.location]
        )).rows[0].id;
        companyCache.set(key, companyId);
      }

      // Cùng công ty, cùng tiêu đề đã có từ trang khác thì bỏ qua
      const dup = await client.query(
        `SELECT 1 FROM jobs WHERE company_id = $1 AND LOWER(title) = LOWER($2)
            AND source = 'crawled' AND source_site <> $3 AND is_active = TRUE LIMIT 1`,
        [companyId, j.title, site]
      );
      if (dup.rowCount) continue;

      // xmax = 0 nghĩa là dòng vừa được INSERT, ngược lại là UPDATE do trùng (source_site, external_id).
      // Nếu tiêu đề/mô tả/yêu cầu đổi thì xóa embedding để ML tính lại.
      const res = await client.query<{ id: string; inserted: boolean }>(
        `INSERT INTO jobs (company_id, title, description, requirements, benefits, location,
                           salary_min, salary_max, type, experience_level, tags, deadline,
                           is_hot, is_new, is_active, source, source_site, source_url, external_id, crawled_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, FALSE, TRUE, TRUE, 'crawled', $13, $14, $15, NOW())
         ON CONFLICT (source_site, external_id) DO UPDATE SET
           company_id = EXCLUDED.company_id, title = EXCLUDED.title, description = EXCLUDED.description,
           requirements = EXCLUDED.requirements, benefits = EXCLUDED.benefits, location = EXCLUDED.location,
           salary_min = EXCLUDED.salary_min, salary_max = EXCLUDED.salary_max, type = EXCLUDED.type,
           experience_level = EXCLUDED.experience_level, tags = EXCLUDED.tags, deadline = EXCLUDED.deadline,
           source_url = EXCLUDED.source_url, is_active = TRUE, crawled_at = NOW(), updated_at = NOW(),
           embedding = CASE WHEN jobs.title IS DISTINCT FROM EXCLUDED.title
                              OR jobs.description IS DISTINCT FROM EXCLUDED.description
                              OR jobs.requirements IS DISTINCT FROM EXCLUDED.requirements
                              OR jobs.tags IS DISTINCT FROM EXCLUDED.tags
                            THEN NULL ELSE jobs.embedding END
         RETURNING id, (xmax = 0) AS inserted`,
        [companyId, j.title, j.description, j.requirements, j.benefits, j.location,
         j.salaryMin, j.salaryMax, j.type, j.level, j.tags, j.deadline,
         site, j.url || null, j.externalId]
      );
      if (res.rows[0].inserted) inserted++; else updated++;
      touched.push({ id: res.rows[0].id, job: j });
    }

    // Tin crawl đã quá hạn nộp thì ẩn đi
    const expired = await client.query(
      `UPDATE jobs SET is_active = FALSE
        WHERE source = 'crawled' AND source_site = $1 AND is_active = TRUE AND deadline < CURRENT_DATE`,
      [site]
    );
    await client.query('COMMIT');
    return { inserted, updated, deactivated: expired.rowCount ?? 0, touched };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// ─── Điểm vào ────────────────────────────────────────────────────
export const CRAWL_SITES = ['vietnamworks', ...(Object.keys(JSONLD_SOURCES) as JsonLdSite[])] as const;
export type CrawlSite = (typeof CRAWL_SITES)[number];

export async function crawlSite(site: CrawlSite, options: CrawlOptions = {}): Promise<CrawlResult> {
  const opts = {
    query: options.query ?? '',
    maxJobs: Math.min(Math.max(options.maxJobs ?? 100, 1), 1000),
    delayMs: options.delayMs ?? 1000,
  };

  const jobs: CrawledJob[] = [];
  const seen = new Set<string>();
  let source: AsyncIterable<CrawledJob>;
  if (site === 'vietnamworks') {
    source = fetchVietnamWorks(opts);
  } else {
    // Tin đã có thì không tải lại trang chi tiết, maxJobs chỉ tính tin mới
    const { rows } = await pool.query<{ external_id: string }>(
      'SELECT external_id FROM jobs WHERE source_site = $1', [site]
    );
    source = fetchJsonLd(site, {
      category: opts.query === 'it' ? 'it' : '',
      maxJobs: opts.maxJobs,
      delayMs: opts.delayMs,
      knownIds: new Set(rows.map((r) => r.external_id)),
    });
  }
  for await (const job of source) {
    if (seen.has(job.externalId)) continue;
    seen.add(job.externalId);
    jobs.push(job);
  }

  const result: CrawlResult = { site, fetched: jobs.length, inserted: 0, updated: 0, deactivated: 0, embedded: 0 };
  if (options.dryRun) {
    console.dir(jobs.slice(0, 3), { depth: null });
    return result;
  }

  const saved = await saveJobs(site, jobs);
  Object.assign(result, { inserted: saved.inserted, updated: saved.updated, deactivated: saved.deactivated });

  if (options.embed !== false && (await mlClient.checkHealth())) {
    // Chỉ embed tin còn thiếu embedding (tin mới hoặc nội dung đã đổi)
    const { rows } = await pool.query<{ id: string }>(
      'SELECT id FROM jobs WHERE id = ANY($1::uuid[]) AND embedding IS NULL',
      [saved.touched.map((t) => t.id)]
    );
    const byId = new Map(saved.touched.map((t) => [t.id, t.job]));
    for (const { id } of rows) {
      const j = byId.get(id)!;
      if (await mlClient.embedJob(id, { title: j.title, description: j.description, requirements: j.requirements, tags: j.tags })) {
        result.embedded++;
      }
    }
  }
  return result;
}
