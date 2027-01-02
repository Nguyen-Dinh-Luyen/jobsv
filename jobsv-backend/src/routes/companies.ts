// src/routes/companies.ts
// Company listing and detail endpoints

import { FastifyInstance, FastifyRequest } from 'fastify';
import { query, queryOne } from '../db/pool';
import { openJobSql } from '../db/jobFilters';
import { authenticate, requireRole } from '../middleware/auth';
import { Company } from '../types';
import { trimFields } from '../services/validation';

// Tên giữ chỗ cho nhà tuyển dụng giấu tên, không phải một công ty thật nên không liệt kê
// (tin tuyển của họ vẫn hiện ở trang Việc làm)
const ANONYMOUS_NAME = "(ẩn danh|confidential|(s['’]|['’]s) +client *$)";

export async function companyRoutes(fastify: FastifyInstance) {
  // GET /companies
  fastify.get<{ Querystring: { page?: string; keyword?: string; sort?: string } }>(
    '/',
    async (request, reply) => {
      const { page = '1', keyword, sort } = request.query;
      // sort=jobs: công ty đang tuyển nhiều nhất lên đầu
      const orderBy = sort === 'jobs' ? 'COUNT(j.id) DESC, c.name ASC' : 'c.name ASC';
      const limit = 12;
      const offset = (Math.max(1, parseInt(page, 10) || 1) - 1) * limit;

      const conditions: string[] = ['name !~* $1'];
      const params: unknown[] = [ANONYMOUS_NAME];

      if (keyword) {
        conditions.push(`(name ILIKE $${params.length + 1} OR industry ILIKE $${params.length + 1})`);
        params.push(`%${keyword}%`);
      }

      const whereClause = `WHERE ${conditions.join(' AND ')}`;

      const companies = await query<Company & { job_count: string }>(
        `SELECT c.*, COUNT(j.id) as job_count
         FROM companies c
         LEFT JOIN jobs j ON c.id = j.company_id AND ${openJobSql()}
         ${whereClause}
         GROUP BY c.id
         ORDER BY ${orderBy}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return reply.send({ success: true, data: companies });
    }
  );

  // GET /companies/:id
  fastify.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const company = await queryOne<Company>(
      'SELECT * FROM companies WHERE id = $1',
      [request.params.id]
    );

    if (!company) {
      return reply.status(404).send({ success: false, error: 'Company not found' });
    }

    // Get active jobs for this company
    const jobs = await query(
      `SELECT id, title, location, type, experience_level, salary_min, salary_max, tags, is_hot, is_new,
              source, source_site, deadline, created_at, COUNT(*) OVER()::int AS total_open
       FROM jobs j WHERE company_id = $1 AND ${openJobSql()}
       ORDER BY is_hot DESC, created_at DESC
       LIMIT 50`,
      [company.id]
    );

    // jobs chỉ gồm 50 tin đầu, open_jobs là tổng số tin đang tuyển
    const openJobs = (jobs[0] as { total_open?: number } | undefined)?.total_open ?? 0;
    return reply.send({ success: true, data: { ...company, open_jobs: openJobs, jobs } });
  });

  // POST /companies — create (admin only)
  fastify.post<{ Body: Partial<Company> }>(
    '/',
    // Nhà tuyển dụng tạo/sửa công ty của mình qua PUT /employer/company
    {
      preHandler: [authenticate, requireRole('admin')],
      preValidation: trimFields('name'),
      schema: {
        body: {
          type: 'object',
          required: ['name'],
          properties: { name: { type: 'string', minLength: 2, maxLength: 255 } },
        },
      },
    },
    async (request, reply) => {
      const { name, description, logo_url, website, location, industry, size, founded_year } = request.body;

      const company = await queryOne<Company>(
        `INSERT INTO companies (name, description, logo_url, website, location, industry, size, founded_year)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [name, description, logo_url, website, location, industry, size, founded_year]
      );

      return reply.status(201).send({ success: true, data: company });
    }
  );
}
