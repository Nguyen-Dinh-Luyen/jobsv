import { api } from './api';
import { cleanReason } from '../utils/format';
import type { Job } from '../data/jobs';
import type { Company } from '../data/companies';
import type { RecommendedJob } from './cvService';

// ─── Types từ backend ────────────────────────────────────────────────────────

export interface SearchParams {
  keyword?: string;
  location?: string;
  type?: string;
  /** experience_level: intern | junior | mid | senior… */
  level?: string;
  sortBy?: 'newest' | 'salary_desc' | 'salary_asc';
  /** direct = tin nhà tuyển dụng đăng, reference = tin tham khảo; 'all' = không lọc */
  source?: string;
  /** Số triệu VND/tháng tối thiểu, hoặc 'any' = chỉ tin có ghi lương; 'all' = không lọc */
  salary?: string;
  /** Ngành của công ty, khớp chính xác với tên trả về từ getIndustries */
  industry?: string;
  /** Nhóm ngành trong biểu đồ trang chủ */
  field?: string;
  /** Chức danh, khớp trong tiêu đề tin */
  position?: string;
  /** Chỉ lấy tin tuyển gấp */
  isHot?: boolean;
  page?: number;
  limit?: number;
}

export interface JobFacets {
  total: number;
  type: Record<string, number>;
  level: Record<string, number>;
  source: { direct: number; reference: number };
  hasSalary: number;
}

export interface JobsPage {
  jobs: Job[];
  total: number;
  page: number;
  totalPages: number;
}

// Backend GET /jobs trả { success, data, total, page, limit, totalPages }
interface ApiJobsResponse {
  data: Job[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
}

interface ApiJobResponse {
  data: Job;
}

interface ApiCompaniesResponse {
  data: Company[];
}

interface ApiCompanyResponse {
  data: Company;
}

// ─── Helpers: map response từ backend sang frontend shape ────────────────────

export function formatSalary(min?: number, max?: number, currency = 'VND'): string {
  if (!min && !max) return 'Thỏa thuận';
  const formatNum = (n: number) => {
    if (n >= 1000000) return `${(n / 1000000).toFixed(0)} triệu`;
    if (n >= 1000) return `${(n / 1000).toFixed(0)}k`;
    return `${n}`;
  };
  const unit = currency === 'VND' ? 'tháng' : currency;
  if (min && max) return `${formatNum(min)} - ${formatNum(max)}/${unit}`;
  if (min) return `Từ ${formatNum(min)}/${unit}`;
  return `Lên đến ${formatNum(max!)}/${unit}`;
}

export function normalizeType(t?: string): Job['type'] {
  const lower = (t || '').toLowerCase();
  if (lower.includes('intern') || lower.includes('thực tập')) return 'Thực tập';
  if (lower.includes('part')) return 'Part-time';
  if (lower.includes('freelance') || lower.includes('contract')) return 'Freelance';
  return 'Full-time';
}

function parseTags(rawTags: unknown): string[] {
  if (Array.isArray(rawTags)) return rawTags as string[];
  if (typeof rawTags === 'string') {
    if (rawTags.startsWith('{') && rawTags.endsWith('}')) {
      return rawTags.slice(1, -1).split(',').map(s => s.trim().replace(/^"|"$/g, '')).filter(Boolean);
    }
    return rawTags.split(/[\s,]+/).filter(Boolean);
  }
  return [];
}

/** Text nhiều dòng (requirements, benefits) → mảng, bỏ ký tự gạch đầu dòng */
function parseLines(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw as string[];
  if (typeof raw === 'string') {
    return raw
      .split('\n')
      .map(s => s.replace(/^\s*[-•*+]\s*/, '').trim())
      .filter(Boolean);
  }
  return [];
}

export function mapJob(raw: Record<string, unknown>): Job {
  const salaryStr = (raw.salary_range ?? raw.salary) as string | undefined;
  const computedSalary = salaryStr || formatSalary(
    raw.salary_min as number | undefined,
    raw.salary_max as number | undefined,
    (raw.salary_currency as string | undefined) || 'VND'
  );

  const hasCompanyInfo =
    raw.company_description !== undefined || raw.company_size !== undefined || raw.industry !== undefined;

  return {
    id: String(raw.id),
    title: (raw.title as string) || '',
    company: (raw.company_name ?? raw.company ?? 'Công ty ẩn danh') as string,
    companyId: (raw.company_id ?? raw.companyId ?? '') as string,
    logo: (raw.company_logo ?? raw.logo ?? '') as string,
    location: (raw.location as string) || 'Toàn quốc',
    type: normalizeType(raw.type as string | undefined),
    salary: computedSalary,
    tags: parseTags(raw.tags),
    description: (raw.description as string) || '',
    requirements: parseLines(raw.requirements),
    benefits: parseLines(raw.benefits),
    experienceLevel: (raw.experience_level ?? raw.experienceLevel ?? undefined) as string | undefined,
    postedAt: (raw.created_at ?? raw.postedAt ?? '') as string,
    deadline: (raw.deadline ?? '') as string,
    isHot: Boolean(raw.is_hot ?? raw.isHot),
    isNew: Boolean(raw.is_new ?? raw.isNew),
    isReference: (typeof raw.source === 'string' && raw.source !== 'employer') || raw.isReference === true,
    sourceSite: (raw.source_site ?? raw.sourceSite ?? undefined) as string | undefined,
    sourceUrl: (raw.source_url ?? raw.sourceUrl ?? undefined) as string | undefined,
    applicants: raw.applicants as number | undefined,
    companyInfo: hasCompanyInfo
      ? {
          description: (raw.company_description as string | undefined) ?? undefined,
          website: (raw.company_website as string | undefined) ?? undefined,
          industry: (raw.industry as string | undefined) ?? undefined,
          size: (raw.company_size as string | undefined) ?? undefined,
          location: (raw.company_location as string | undefined) ?? undefined,
        }
      : undefined,
    relatedJobs: Array.isArray(raw.relatedJobs)
      ? (raw.relatedJobs as Record<string, unknown>[]).map(mapJob)
      : undefined,
  };
}

/**
 * Job gợi ý từ GET /cv/:id/recommendations.
 * Nhánh ML trả camelCase + salary đã định dạng; nhánh dự phòng trả dòng DB snake_case.
 */
export function mapRecommendedJob(j: RecommendedJob): Job {
  const base = mapJob(j as unknown as Record<string, unknown>);
  // Điểm tương đồng: ML trả match_percent / similarity_score, cache trả matchScore (0–1).
  // Nhánh so khớp từ khóa (keyword_v1) không có điểm tương đồng → để undefined.
  const fraction = j.similarity_score ?? j.matchScore;
  const percent =
    j.match_percent ??
    (typeof fraction === 'number' ? Math.round((fraction <= 1 ? fraction * 100 : fraction)) : undefined);
  return {
    ...base,
    company: j.company || j.company_name || base.company,
    salary: j.salary || formatSalary(j.salary_min, j.salary_max),
    matchScore: j.similarity_score ?? j.matchScore,
    matchPercent: percent,
    matchReason: cleanReason(j.match_reason),
    criteria: j.criteria,
    skillAnalysis: j.skillAnalysis,
  };
}

function mapCompany(raw: Record<string, unknown>): Company {
  return {
    id: raw.id as string,
    name: raw.name as string,
    logo: (raw.logo_url ?? raw.logo ?? '') as string,
    industry: (raw.industry ?? '') as string,
    size: (raw.size ?? '') as string,
    location: (raw.location ?? '') as string,
    openJobs: Number(raw.open_jobs ?? raw.openJobs ?? raw.job_count ?? 0),
    description: (raw.description ?? '') as string,
    rating: (raw.rating ?? 0) as number,
    isVerified: Boolean(raw.is_verified ?? raw.isVerified),
    color: (raw.color ?? '#2563eb') as string,
    website: (raw.website as string | null | undefined) || undefined,
    foundedYear: (raw.founded_year as number | null | undefined) || undefined,
  };
}

// ─── jobService ───────────────────────────────────────────────────────────────

export const TYPE_MAP: Record<string, string> = {
  'Thực tập': 'internship',
  'Part-time': 'part-time',
  'Full-time': 'full-time',
  'Freelance': 'contract',
};

function buildQuery(params?: SearchParams): string {
  const qs = new URLSearchParams();
  if (params?.keyword) qs.set('keyword', params.keyword);
  if (params?.location && params.location !== 'all') qs.set('location', params.location);
  if (params?.type && params.type !== 'all') qs.set('type', TYPE_MAP[params.type] || params.type);
  if (params?.level && params.level !== 'all') qs.set('level', params.level);
  if (params?.source && params.source !== 'all') qs.set('source', params.source);
  if (params?.salary === 'any') qs.set('hasSalary', 'true');
  else if (params?.salary && params.salary !== 'all' && Number(params.salary) > 0) {
    qs.set('salaryFrom', String(Number(params.salary) * 1_000_000));
  }
  if (params?.industry) qs.set('industry', params.industry);
  if (params?.field) qs.set('field', params.field);
  if (params?.position) qs.set('position', params.position);
  if (params?.isHot) qs.set('isHot', 'true');
  if (params?.sortBy) qs.set('sortBy', params.sortBy);
  if (params?.page) qs.set('page', String(params.page));
  if (params?.limit) qs.set('limit', String(params.limit));
  return qs.toString();
}

export interface JobMarket {
  total: number;
  /** Số tin chưa xếp được nhóm */
  other: number;
  fields: { name: string; count: number }[];
}

export const jobService = {
  /** Số việc đang mở theo nhóm ngành */
  async getMarket(): Promise<JobMarket> {
    const res = await api.get<{ data: JobMarket }>('/jobs/market');
    return res.data;
  },

  /** Danh sách việc làm có phân trang. Ném lỗi nếu không gọi được backend. */
  async getJobsPaged(params?: SearchParams): Promise<JobsPage> {
    const res = await api.get<ApiJobsResponse>(`/jobs?${buildQuery(params)}`);
    const jobs = Array.isArray(res.data)
      ? res.data.map(j => mapJob(j as unknown as Record<string, unknown>))
      : [];
    return {
      jobs,
      total: res.total ?? jobs.length,
      page: res.page ?? params?.page ?? 1,
      totalPages: Math.max(1, res.totalPages ?? 1),
    };
  },

  /** Các địa điểm đang có tin kèm số tin, sắp theo số tin giảm dần */
  async getLocations(): Promise<{ name: string; count: number }[]> {
    const res = await api.get<{ data: { name: string; count: number }[] }>('/jobs/locations');
    return res.data;
  },

  /** Số tin theo hình thức, kinh nghiệm, nguồn tin (key của type/level là giá trị lưu trong DB) */
  async getFacets(): Promise<JobFacets> {
    const res = await api.get<{ data: JobFacets }>('/jobs/facets');
    return res.data;
  },

  /** Các ngành đang có tin kèm số tin, nhiều tin nhất trước */
  async getIndustries(): Promise<{ name: string; count: number }[]> {
    const res = await api.get<{ data: { name: string; count: number }[] }>('/jobs/industries');
    return res.data;
  },

  async getJobs(params?: SearchParams): Promise<Job[]> {
    return (await this.getJobsPaged(params)).jobs;
  },

  async getJobById(id: string): Promise<Job | undefined> {
    try {
      const res = await api.get<ApiJobResponse>(`/jobs/${id}`);
      return mapJob(res.data as unknown as Record<string, unknown>);
    } catch {
      return undefined;
    }
  },

  async getFeaturedJobs(): Promise<Job[]> {
    try {
      const res = await api.get<ApiJobsResponse>('/jobs/featured');
      return res.data.map(j => mapJob(j as unknown as Record<string, unknown>));
    } catch {
      return [];
    }
  },

  async getHotJobs(): Promise<Job[]> {
    try {
      const res = await api.get<ApiJobsResponse>('/jobs?isHot=true&limit=6');
      return res.data.map(j => mapJob(j as unknown as Record<string, unknown>));
    } catch {
      return [];
    }
  },
};

// ─── companyService ───────────────────────────────────────────────────────────

export const companyService = {
  async getCompanies(): Promise<Company[]> {
    const res = await api.get<ApiCompaniesResponse>('/companies');
    return res.data.map(c =>
      mapCompany(c as unknown as Record<string, unknown>),
    );
  },

  async getTopCompanies(): Promise<Company[]> {
    const res = await api.get<ApiCompaniesResponse>('/companies?limit=6');
    return res.data.map(c =>
      mapCompany(c as unknown as Record<string, unknown>),
    );
  },

  /** Các công ty đang có nhiều tin tuyển nhất */
  async getHiringCompanies(limit = 6): Promise<Company[]> {
    const res = await api.get<ApiCompaniesResponse>('/companies?sort=jobs');
    return res.data
      .map(c => mapCompany(c as unknown as Record<string, unknown>))
      .filter(c => c.openJobs > 0)
      .slice(0, limit);
  },

  async getCompanyById(id: string): Promise<Company | undefined> {
    try {
      const res = await api.get<ApiCompanyResponse>(`/companies/${id}`);
      return mapCompany(res.data as unknown as Record<string, unknown>);
    } catch {
      return undefined;
    }
  },

  /** Danh sách công ty theo trang (backend trả tối đa COMPANIES_PAGE_SIZE công ty mỗi trang, không có tổng) */
  async getCompaniesPage(page = 1, keyword?: string): Promise<Company[]> {
    const qs = new URLSearchParams({ page: String(page) });
    if (keyword) qs.set('keyword', keyword);
    const res = await api.get<ApiCompaniesResponse>(`/companies?${qs.toString()}`);
    return res.data.map(c => mapCompany(c as unknown as Record<string, unknown>));
  },

  /** Chi tiết công ty kèm các việc làm đang tuyển. Trả undefined nếu không tìm thấy. */
  async getCompanyDetail(id: string): Promise<{ company: Company; jobs: Job[] } | undefined> {
    try {
      const res = await api.get<{ data: Record<string, unknown> & { jobs?: Record<string, unknown>[] } }>(
        `/companies/${id}`,
      );
      const company = mapCompany(res.data);
      // API chi tiết công ty chỉ trả các cột cơ bản của job, nên gắn thêm thông tin công ty vào
      const jobs = (res.data.jobs ?? []).map(j =>
        mapJob({ ...j, company_id: company.id, company_name: company.name, company_logo: company.logo }),
      );
      return { company, jobs };
    } catch {
      return undefined;
    }
  },
};

export const COMPANIES_PAGE_SIZE = 12;
