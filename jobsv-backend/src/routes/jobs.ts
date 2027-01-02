// src/routes/jobs.ts
// Job listing, detail, search, create, update endpoints

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { query, queryOne } from '../db/pool';
import { openJobSql } from '../db/jobFilters';
import { authenticate, requireRole } from '../middleware/auth';
import { Job, PaginatedResponse } from '../types';
import { canManageCompany, checkJobAccess } from '../services/ownership';
import { mlClient } from '../services/mlClient';
import { fieldOf, OTHER_FIELD } from '../services/jobFields';
import { trimFields, todayInVietnam } from '../services/validation';

interface JobQuery {
  page?: string;
  limit?: string;
  keyword?: string;
  location?: string;
  type?: string;
  level?: string;
  tags?: string;
  isHot?: string;
  sortBy?: 'newest' | 'salary_desc' | 'salary_asc';
  /** direct = tin nhà tuyển dụng đăng (nhận ứng tuyển), reference = tin tham khảo (dataset + crawl) */
  source?: 'direct' | 'reference';
  /** Mức lương tối thiểu (VND): giữ tin có lương cao nhất >= giá trị này */
  salaryFrom?: string;
  /** Ngành của công ty (companies.industry), khớp chính xác */
  industry?: string;
  /** Nhóm ngành suy ra từ tiêu đề và kỹ năng (xem services/jobFields.ts) */
  field?: string;
  /** Chức danh: chỉ khớp trong tiêu đề tin */
  position?: string;
  /** true = chỉ lấy tin có ghi lương */
  hasSalary?: string;
}

/** Bỏ dấu, viết thường, chỉ giữ chữ và số — để gộp "TP. HCM", "Hồ Chí Minh", "Ho Chi Minh" về một thành phố */
const plainText = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Tên thành phố chuẩn + các cách viết khác trong DB. Thành phố không có trong bảng dùng nguyên tên. */
const CITY_ALIASES: { name: string; patterns: string[] }[] = [
  { name: 'Hồ Chí Minh', patterns: ['Hồ Chí Minh', 'Ho Chi Minh', 'TP. HCM', 'TP.HCM', 'TPHCM', 'HCM', 'Sài Gòn', 'Saigon'] },
  { name: 'Hà Nội', patterns: ['Hà Nội', 'Ha Noi', 'Hanoi'] },
  { name: 'Đà Nẵng', patterns: ['Đà Nẵng', 'Da Nang', 'Danang'] },
];

function canonicalCity(raw: string): string {
  const p = plainText(raw);
  const hit = CITY_ALIASES.find((c) => c.patterns.some((x) => plainText(x) === p));
  return hit ? hit.name : raw.trim();
}

function locationPatterns(location: string): string[] {
  const name = canonicalCity(location);
  const alias = CITY_ALIASES.find((c) => c.name === name);
  return (alias ? alias.patterns : [name]).map((x) => `%${x}%`);
}

/** Tên ngành chuẩn + các cách ghi khác trong companies.industry. Ngành không có trong bảng dùng nguyên tên. */
const INDUSTRY_ALIASES: { name: string; patterns: string[] }[] = [
  {
    name: 'Công nghệ thông tin',
    patterns: ['Công nghệ thông tin', 'Technology', 'Information Technology', 'IT', 'CNTT', 'Software', 'Phần mềm'],
  },
  { name: 'Thương mại điện tử', patterns: ['Thương mại điện tử', 'E-commerce', 'Ecommerce', 'E commerce'] },
  { name: 'Fintech', patterns: ['Fintech', 'Tài chính công nghệ'] },
];

function canonicalIndustry(raw: string): string {
  const p = plainText(raw);
  const hit = INDUSTRY_ALIASES.find((i) => i.patterns.some((x) => plainText(x) === p));
  return hit ? hit.name : raw.trim();
}

/** Mọi cách ghi (viết thường) của một ngành, để so khớp với companies.industry */
function industryPatterns(industry: string): string[] {
  const name = canonicalIndustry(industry);
  const alias = INDUSTRY_ALIASES.find((i) => i.name === name);
  return (alias ? alias.patterns : [name]).map((x) => x.toLowerCase());
}

/** Mọi tin đang mở kèm nhóm ngành, dùng cho biểu đồ và bộ lọc theo nhóm */
async function openJobsWithField() {
  const rows = await query<{ id: string; title: string; tags: string[] | null }>(
    `SELECT j.id, j.title, j.tags FROM jobs j WHERE ${openJobSql()}`
  );
  return rows.map((r) => ({ id: r.id, field: fieldOf(r.title, r.tags) }));
}

interface CreateJobBody {
  companyId: string;
  title: string;
  description: string;
  requirements: string;
  benefits?: string;
  location: string;
  salaryMin?: number;
  salaryMax?: number;
  type: Job['type'];
  experienceLevel: Job['experience_level'];
  tags?: string[];
  deadline?: string;
}

/** Khi sửa tin: không gửi = giữ nguyên, gửi null = xóa trống (chỉ với các trường không bắt buộc) */
type UpdateJobBody = Partial<Omit<CreateJobBody, 'companyId' | 'benefits' | 'salaryMin' | 'salaryMax' | 'deadline'>> & {
  benefits?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  deadline?: string | null;
};

const UPDATE_COLUMNS: Record<keyof UpdateJobBody, string> = {
  title: 'title',
  description: 'description',
  requirements: 'requirements',
  benefits: 'benefits',
  location: 'location',
  salaryMin: 'salary_min',
  salaryMax: 'salary_max',
  type: 'type',
  experienceLevel: 'experience_level',
  tags: 'tags',
  deadline: 'deadline',
};

// Database đang chạy không có CHECK cho type / experience_level nên phải chặn ở đây
const jobProperties = {
  title: { type: 'string', minLength: 3, maxLength: 255 },
  description: { type: 'string', minLength: 10 },
  requirements: { type: 'string', minLength: 1 },
  benefits: { type: ['string', 'null'] },
  location: { type: 'string', minLength: 1, maxLength: 255 },
  salaryMin: { type: ['number', 'null'], minimum: 0, maximum: 2_000_000_000 },
  salaryMax: { type: ['number', 'null'], minimum: 0, maximum: 2_000_000_000 },
  type: { type: 'string', enum: ['full-time', 'part-time', 'remote', 'contract', 'internship'] },
  experienceLevel: { type: 'string', enum: ['intern', 'junior', 'mid', 'senior', 'lead', 'manager'] },
  tags: { type: 'array', items: { type: 'string' } },
  deadline: { type: ['string', 'null'], format: 'date' },
};

const trimJobText = trimFields('title', 'description', 'requirements', 'benefits', 'location');

const SALARY_ORDER_ERROR = 'Lương tối thiểu không được lớn hơn lương tối đa.';
const PAST_DEADLINE_ERROR = 'Hạn nộp hồ sơ không được ở trong quá khứ.';

const salaryOutOfOrder = (min?: number | null, max?: number | null) => !!min && !!max && min > max;

export async function jobRoutes(fastify: FastifyInstance) {
  // GET /jobs — list jobs with filters & pagination
  // GET /jobs/market — số việc đang mở theo nhóm ngành, nhiều nhất trước
  fastify.get('/market', async (_request, reply) => {
    const open = await openJobsWithField();
    const counts = new Map<string, number>();
    for (const j of open) counts.set(j.field, (counts.get(j.field) ?? 0) + 1);
    const other = counts.get(OTHER_FIELD) ?? 0;
    counts.delete(OTHER_FIELD);
    const fields = [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
    return reply.send({ success: true, data: { total: open.length, other, fields } });
  });

  fastify.get<{ Querystring: JobQuery }>(
    '/',
    async (request: FastifyRequest<{ Querystring: JobQuery }>, reply: FastifyReply) => {
      const {
        page = '1',
        limit = '10',
        keyword,
        location,
        type,
        level,
        tags,
        isHot,
        sortBy = 'newest',
        source,
        salaryFrom,
        hasSalary,
        industry,
        field,
        position,
      } = request.query;

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
      const offset = (pageNum - 1) * limitNum;

      const conditions: string[] = [openJobSql()];
      const params: unknown[] = [];
      let paramIdx = 1;

      if (keyword) {
        conditions.push(
          `(j.title ILIKE $${paramIdx} OR j.description ILIKE $${paramIdx} OR c.name ILIKE $${paramIdx} OR $${paramIdx + 1} = ANY(j.tags))`
        );
        params.push(`%${keyword}%`, keyword);
        paramIdx += 2;
      }

      if (location) {
        conditions.push(`j.location ILIKE ANY($${paramIdx}::text[])`);
        params.push(locationPatterns(location));
        paramIdx++;
      }

      if (industry) {
        conditions.push(`LOWER(TRIM(c.industry)) = ANY($${paramIdx}::text[])`);
        params.push(industryPatterns(industry));
        paramIdx++;
      }

      if (position) {
        conditions.push(`j.title ILIKE $${paramIdx}`);
        params.push(`%${position}%`);
        paramIdx++;
      }

      if (field) {
        const open = await openJobsWithField();
        conditions.push(`j.id = ANY($${paramIdx}::uuid[])`);
        params.push(open.filter((j) => j.field === field).map((j) => j.id));
        paramIdx++;
      }

      if (source === 'direct') {
        conditions.push(`j.source = 'employer'`);
      } else if (source === 'reference') {
        conditions.push(`j.source <> 'employer'`);
      }

      const salaryFromNum = Number(salaryFrom);
      if (salaryFrom && Number.isFinite(salaryFromNum) && salaryFromNum > 0) {
        conditions.push(`COALESCE(j.salary_max, j.salary_min) >= $${paramIdx}`);
        params.push(salaryFromNum);
        paramIdx++;
      } else if (hasSalary === 'true') {
        conditions.push('(j.salary_min IS NOT NULL OR j.salary_max IS NOT NULL)');
      }

      if (type) {
        conditions.push(`j.type = $${paramIdx}`);
        params.push(type);
        paramIdx++;
      }

      if (level) {
        conditions.push(`j.experience_level = $${paramIdx}`);
        params.push(level);
        paramIdx++;
      }

      if (isHot === 'true') {
        conditions.push('j.is_hot = TRUE');
      }

      if (tags) {
        const tagList = tags.split(',').map((t) => t.trim());
        conditions.push(`j.tags && $${paramIdx}::text[]`);
        params.push(tagList);
        paramIdx++;
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      const sortMap: Record<string, string> = {
        newest: 'j.created_at DESC',
        salary_desc: 'j.salary_max DESC NULLS LAST',
        salary_asc: 'j.salary_min ASC NULLS LAST',
      };
      const orderBy = sortMap[sortBy] || 'j.created_at DESC';

      const countResult = await queryOne<{ count: string }>(
        `SELECT COUNT(*) as count
         FROM jobs j
         JOIN companies c ON j.company_id = c.id
         ${whereClause}`,
        params
      );
      const total = parseInt(countResult?.count || '0', 10);

      const jobs = await query<Job>(
        `SELECT
           j.id, j.title, j.location, j.type, j.experience_level,
           j.salary_min, j.salary_max, j.salary_currency,
           j.tags, j.is_hot, j.is_new, j.deadline, j.created_at, j.source, j.source_site,
           c.id as company_id, c.name as company_name, c.logo_url as company_logo,
           c.industry, c.location as company_location
         FROM jobs j
         JOIN companies c ON j.company_id = c.id
         ${whereClause}
         ORDER BY ${orderBy}
         LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`,
        [...params, limitNum, offset]
      );

      const response: PaginatedResponse<Job> = {
        data: jobs,
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      };

      return reply.send({ success: true, ...response });
    }
  );

  // GET /jobs/locations — các địa điểm đang có tin kèm số tin (đã gộp cách viết khác nhau của một thành phố)
  fastify.get('/locations', async (_request, reply) => {
    const rows = await query<{ loc: string; n: number }>(
      `SELECT TRIM(l) AS loc, COUNT(*)::int AS n
         FROM jobs j, unnest(string_to_array(j.location, ',')) AS l
        WHERE ${openJobSql()} AND TRIM(l) <> ''
        GROUP BY 1`
    );
    const merged = new Map<string, number>();
    for (const { loc, n } of rows) {
      const name = canonicalCity(loc);
      merged.set(name, (merged.get(name) ?? 0) + n);
    }
    const data = [...merged.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 40);
    return reply.send({ success: true, data });
  });

  // GET /jobs/industries — các ngành (theo công ty) đang có tin kèm số tin, nhiều tin nhất trước
  fastify.get('/industries', async (_request, reply) => {
    const rows = await query<{ name: string; n: number }>(
      `SELECT TRIM(c.industry) AS name, COUNT(*)::int AS n
         FROM jobs j
         JOIN companies c ON j.company_id = c.id
        WHERE ${openJobSql()} AND c.industry IS NOT NULL AND TRIM(c.industry) <> ''
        GROUP BY 1`
    );
    const merged = new Map<string, number>();
    for (const { name, n } of rows) {
      const canon = canonicalIndustry(name);
      merged.set(canon, (merged.get(canon) ?? 0) + n);
    }
    const data = [...merged.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'))
      .slice(0, 12);
    return reply.send({ success: true, data });
  });

  // GET /jobs/facets — số tin còn mở theo hình thức, kinh nghiệm, nguồn tin (đếm trên toàn bộ tin, chưa áp bộ lọc)
  fastify.get('/facets', async (_request, reply) => {
    const countBy = async (column: string) => {
      const rows = await query<{ k: string | null; n: number }>(
        `SELECT j.${column} AS k, COUNT(*)::int AS n FROM jobs j WHERE ${openJobSql()} GROUP BY 1`
      );
      return Object.fromEntries(rows.filter((r) => r.k).map((r) => [r.k as string, r.n]));
    };
    const [type, level, summary] = await Promise.all([
      countBy('type'),
      countBy('experience_level'),
      queryOne<{ total: number; direct: number; has_salary: number }>(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE j.source = 'employer')::int AS direct,
                COUNT(*) FILTER (WHERE j.salary_min IS NOT NULL OR j.salary_max IS NOT NULL)::int AS has_salary
           FROM jobs j WHERE ${openJobSql()}`
      ),
    ]);
    const total = summary?.total ?? 0;
    const direct = summary?.direct ?? 0;
    return reply.send({
      success: true,
      data: {
        total,
        type,
        level,
        source: { direct, reference: total - direct },
        hasSalary: summary?.has_salary ?? 0,
      },
    });
  });

  // GET /jobs/featured — hot & new jobs for homepage
  fastify.get('/featured', async (_request, reply) => {
    const jobs = await query<Job>(
      `SELECT
         j.id, j.title, j.location, j.type, j.experience_level,
         j.salary_min, j.salary_max, j.salary_currency,
         j.tags, j.is_hot, j.is_new, j.deadline, j.created_at, j.source, j.source_site,
         c.id as company_id, c.name as company_name, c.logo_url as company_logo
       FROM jobs j
       JOIN companies c ON j.company_id = c.id
       WHERE ${openJobSql()} AND (j.is_hot = TRUE OR j.is_new = TRUE)
       ORDER BY j.is_hot DESC, j.created_at DESC
       LIMIT 8`
    );
    return reply.send({ success: true, data: jobs });
  });

  // GET /jobs/:id — job detail
  fastify.get<{ Params: { id: string } }>(
    '/:id',
    async (request, reply) => {
      const job = await queryOne<Job>(
        `SELECT
           j.*,
           c.name as company_name, c.logo_url as company_logo,
           c.description as company_description, c.website as company_website,
           c.industry, c.size as company_size, c.location as company_location
         FROM jobs j
         JOIN companies c ON j.company_id = c.id
         WHERE j.id = $1 AND ${openJobSql()}`,
        [request.params.id]
      );

      if (!job) {
        return reply.status(404).send({ success: false, error: 'Job not found' });
      }

      // Get related jobs (same tags/company)
      const related = await query<Job>(
        `SELECT j.id, j.title, j.location, j.type, j.salary_min, j.salary_max, j.source, j.source_site,
                c.name as company_name, c.logo_url as company_logo
         FROM jobs j
         JOIN companies c ON j.company_id = c.id
         WHERE ${openJobSql()} AND j.id != $1
           AND (j.company_id = $2 OR j.tags && $3::text[])
         ORDER BY j.created_at DESC
         LIMIT 4`,
        [job.id, job.company_id, job.tags]
      );

      return reply.send({ success: true, data: { ...job, relatedJobs: related } });
    }
  );

  // POST /jobs — create job (employer/admin only)
  fastify.post<{ Body: CreateJobBody }>(
    '/',
    {
      preHandler: [authenticate, requireRole('employer', 'admin')],
      preValidation: trimJobText,
      schema: {
        body: {
          type: 'object',
          required: ['companyId', 'title', 'description', 'requirements', 'location', 'type', 'experienceLevel'],
          properties: { companyId: { type: 'string', format: 'uuid' }, ...jobProperties },
        },
      },
    },
    async (request, reply) => {
      const { companyId, title, description, requirements, benefits, location, salaryMin, salaryMax, type, experienceLevel, tags, deadline } = request.body;

      if (!(await canManageCompany(request.user!, companyId))) {
        return reply.status(403).send({ success: false, error: 'Bạn không có quyền đăng tin cho công ty này.' });
      }

      if (salaryOutOfOrder(salaryMin, salaryMax)) {
        return reply.status(400).send({ success: false, error: SALARY_ORDER_ERROR });
      }
      if (deadline && deadline < todayInVietnam()) {
        return reply.status(400).send({ success: false, error: PAST_DEADLINE_ERROR });
      }

      const job = await queryOne<Job>(
        `INSERT INTO jobs (company_id, title, description, requirements, benefits, location, salary_min, salary_max, type, experience_level, tags, deadline)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING id, title, type, location, created_at`,
        [companyId, title, description, requirements, benefits || null, location, salaryMin || null, salaryMax || null, type, experienceLevel, tags || [], deadline || null]
      );

      // Embed ngay để tin mới vào được gợi ý theo CV (không chờ kết quả)
      if (job) void mlClient.embedJob(job.id, { title, description, requirements, tags });

      return reply.status(201).send({
        success: true,
        message: 'Job created successfully',
        data: job,
      });
    }
  );

  // PUT /jobs/:id — update job
  fastify.put<{ Params: { id: string }; Body: UpdateJobBody }>(
    '/:id',
    {
      preHandler: [authenticate, requireRole('employer', 'admin')],
      preValidation: trimJobText,
      schema: { body: { type: 'object', properties: jobProperties } },
    },
    async (request, reply) => {
      const { id } = request.params;
      const body = request.body;

      const access = await checkJobAccess(request.user!, id);
      if (access === 'not_found') {
        return reply.status(404).send({ success: false, error: 'Job not found' });
      }
      if (access === 'forbidden') {
        return reply.status(403).send({ success: false, error: 'Bạn không có quyền sửa tin này.' });
      }

      // Lương và hạn nộp phải so với giá trị đang lưu, vì có thể chỉ gửi lên một phần
      const { salaryMin, salaryMax, deadline } = body;
      if (salaryMin != null || salaryMax != null || deadline) {
        const current = await queryOne<{ salary_min: number | null; salary_max: number | null; deadline: string | null }>(
          'SELECT salary_min, salary_max, deadline::text AS deadline FROM jobs WHERE id = $1',
          [id]
        );
        const min = salaryMin !== undefined ? salaryMin : current?.salary_min;
        const max = salaryMax !== undefined ? salaryMax : current?.salary_max;
        if (salaryOutOfOrder(min, max)) {
          return reply.status(400).send({ success: false, error: SALARY_ORDER_ERROR });
        }
        // Tin đã quá hạn vẫn sửa được nội dung nếu giữ nguyên hạn cũ
        if (deadline && deadline !== current?.deadline && deadline < todayInVietnam()) {
          return reply.status(400).send({ success: false, error: PAST_DEADLINE_ERROR });
        }
      }

      const sets: string[] = [];
      const values: unknown[] = [];
      for (const [key, column] of Object.entries(UPDATE_COLUMNS)) {
        const value = body[key as keyof UpdateJobBody];
        if (value === undefined) continue;
        values.push(value === '' ? null : value);
        sets.push(`${column} = $${values.length}`);
      }
      sets.push('updated_at = NOW()');

      const job = await queryOne<Job>(
        `UPDATE jobs SET ${sets.join(', ')} WHERE id = $${values.length + 1} RETURNING *`,
        [...values, id]
      );

      if (!job) {
        return reply.status(404).send({ success: false, error: 'Job not found' });
      }

      // Nội dung đổi thì vector cũ không còn đúng
      void mlClient.embedJob(job.id, {
        title: job.title,
        description: job.description,
        requirements: job.requirements,
        tags: job.tags,
      });

      return reply.send({ success: true, data: job });
    }
  );

  // DELETE /jobs/:id — soft delete
  fastify.delete<{ Params: { id: string } }>(
    '/:id',
    { preHandler: [authenticate, requireRole('employer', 'admin')] },
    async (request, reply) => {
      const access = await checkJobAccess(request.user!, request.params.id);
      if (access === 'not_found') {
        return reply.status(404).send({ success: false, error: 'Job not found' });
      }
      if (access === 'forbidden') {
        return reply.status(403).send({ success: false, error: 'Bạn không có quyền xóa tin này.' });
      }
      await query('UPDATE jobs SET is_active = FALSE WHERE id = $1', [request.params.id]);
      return reply.send({ success: true, message: 'Job removed' });
    }
  );
}
