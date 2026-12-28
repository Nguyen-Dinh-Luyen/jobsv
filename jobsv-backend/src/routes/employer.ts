// src/routes/employer.ts
// Các API dành cho nhà tuyển dụng: hồ sơ công ty, tin đăng của mình, ứng viên đã nộp

import { FastifyInstance } from 'fastify';
import { query, queryOne } from '../db/pool';
import { authenticate, requireRole } from '../middleware/auth';
import { checkJobAccess } from '../services/ownership';
import { trimFields } from '../services/validation';
import { expiredJobSql } from '../db/jobFilters';
import { Company } from '../types';

interface CompanyBody {
  name: string;
  description?: string;
  logo_url?: string;
  website?: string;
  location?: string;
  industry?: string;
  size?: string;
  founded_year?: number;
}

const idParams = {
  type: 'object',
  properties: { id: { type: 'string', format: 'uuid' } },
};

// Chỉ nhà tuyển dụng đổi được các trạng thái này ('withdrawn' là do ứng viên tự rút)
const EMPLOYER_STATUSES = ['pending', 'reviewing', 'interview', 'offer', 'rejected'];

export async function employerRoutes(fastify: FastifyInstance) {
  const guard = { preHandler: [authenticate, requireRole('employer', 'admin')] };

  // GET /employer/company — công ty của tôi (data = null nếu chưa tạo)
  fastify.get('/company', guard, async (request, reply) => {
    const company = await queryOne<Company>('SELECT * FROM companies WHERE owner_id = $1', [request.user!.userId]);
    return reply.send({ success: true, data: company ?? null });
  });

  // PUT /employer/company — tạo mới hoặc cập nhật công ty của tôi
  fastify.put<{ Body: CompanyBody }>(
    '/company',
    {
      ...guard,
      preValidation: trimFields('name'),
      schema: {
        body: {
          type: 'object',
          required: ['name'],
          properties: {
            name: { type: 'string', minLength: 2, maxLength: 255 },
            description: { type: 'string' },
            logo_url: { type: 'string', maxLength: 500 },
            website: { type: 'string', maxLength: 500 },
            location: { type: 'string', maxLength: 255 },
            industry: { type: 'string', maxLength: 255 },
            size: { type: 'string', maxLength: 100 },
            founded_year: { type: 'integer', minimum: 1800, maximum: 2100 },
          },
        },
      },
    },
    async (request, reply) => {
      const b = request.body;
      const userId = request.user!.userId;
      const values = [
        b.name,
        b.description || null,
        b.logo_url || null,
        b.website || null,
        b.location || null,
        b.industry || null,
        b.size || null,
        b.founded_year ?? null,
      ];

      const existing = await queryOne<{ id: string }>('SELECT id FROM companies WHERE owner_id = $1', [userId]);

      if (existing) {
        const company = await queryOne<Company>(
          `UPDATE companies SET name = $1, description = $2, logo_url = $3, website = $4,
                  location = $5, industry = $6, size = $7, founded_year = $8
           WHERE id = $9 RETURNING *`,
          [...values, existing.id]
        );
        return reply.send({ success: true, data: company });
      }

      const company = await queryOne<Company>(
        `INSERT INTO companies (name, description, logo_url, website, location, industry, size, founded_year, owner_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [...values, userId]
      );
      return reply.status(201).send({ success: true, data: company });
    }
  );

  // GET /employer/jobs — tin đăng của công ty tôi, kèm số ứng viên
  fastify.get('/jobs', guard, async (request, reply) => {
    const jobs = await query(
      `SELECT j.id, j.title, j.location, j.type, j.experience_level, j.is_active, j.deadline, j.created_at,
              ${expiredJobSql()} AS is_expired,
              COUNT(a.id)::int AS applicant_count,
              COUNT(a.id) FILTER (WHERE a.status = 'pending')::int AS pending_count
       FROM jobs j
       JOIN companies c ON j.company_id = c.id
       LEFT JOIN applications a ON a.job_id = j.id
       WHERE c.owner_id = $1
       GROUP BY j.id
       ORDER BY j.created_at DESC`,
      [request.user!.userId]
    );
    return reply.send({ success: true, data: jobs });
  });

  // GET /employer/jobs/:id — chi tiết tin (kể cả tin đã gỡ) để sửa
  fastify.get<{ Params: { id: string } }>(
    '/jobs/:id',
    { ...guard, schema: { params: idParams } },
    async (request, reply) => {
      const access = await checkJobAccess(request.user!, request.params.id);
      if (access === 'not_found') return reply.status(404).send({ success: false, error: 'Không tìm thấy tin.' });
      if (access === 'forbidden') return reply.status(403).send({ success: false, error: 'Bạn không có quyền xem tin này.' });

      const job = await queryOne('SELECT * FROM jobs WHERE id = $1', [request.params.id]);
      return reply.send({ success: true, data: job });
    }
  );

  // PUT /employer/jobs/:id/active — gỡ tin hoặc đăng lại
  fastify.put<{ Params: { id: string }; Body: { isActive: boolean } }>(
    '/jobs/:id/active',
    {
      ...guard,
      schema: {
        params: idParams,
        body: { type: 'object', required: ['isActive'], properties: { isActive: { type: 'boolean' } } },
      },
    },
    async (request, reply) => {
      const access = await checkJobAccess(request.user!, request.params.id);
      if (access === 'not_found') return reply.status(404).send({ success: false, error: 'Không tìm thấy tin.' });
      if (access === 'forbidden') return reply.status(403).send({ success: false, error: 'Bạn không có quyền sửa tin này.' });

      await query('UPDATE jobs SET is_active = $1, updated_at = NOW() WHERE id = $2', [
        request.body.isActive,
        request.params.id,
      ]);
      return reply.send({ success: true });
    }
  );

  // GET /employer/jobs/:id/applications — danh sách ứng viên của một tin
  fastify.get<{ Params: { id: string } }>(
    '/jobs/:id/applications',
    { ...guard, schema: { params: idParams } },
    async (request, reply) => {
      const access = await checkJobAccess(request.user!, request.params.id);
      if (access === 'not_found') return reply.status(404).send({ success: false, error: 'Không tìm thấy tin.' });
      if (access === 'forbidden') return reply.status(403).send({ success: false, error: 'Bạn không có quyền xem ứng viên của tin này.' });

      const job = await queryOne<{ id: string; title: string }>('SELECT id, title FROM jobs WHERE id = $1', [
        request.params.id,
      ]);
      const applications = await query(
        `SELECT a.id, a.status, a.applied_at, a.cover_letter,
                u.full_name, u.email, u.phone,
                cv.id AS cv_id, cv.file_name AS cv_file_name, cv.file_url AS cv_file_url
         FROM applications a
         JOIN users u ON a.user_id = u.id
         LEFT JOIN cvs cv ON a.cv_id = cv.id
         WHERE a.job_id = $1
         ORDER BY a.applied_at DESC`,
        [request.params.id]
      );
      return reply.send({ success: true, data: { job, applications } });
    }
  );

  // PUT /employer/applications/:id/status — đổi trạng thái đơn ứng tuyển
  fastify.put<{ Params: { id: string }; Body: { status: string } }>(
    '/applications/:id/status',
    {
      ...guard,
      schema: {
        params: idParams,
        body: {
          type: 'object',
          required: ['status'],
          properties: { status: { type: 'string', enum: EMPLOYER_STATUSES } },
        },
      },
    },
    async (request, reply) => {
      const app = await queryOne<{ job_id: string; status: string }>(
        'SELECT job_id, status FROM applications WHERE id = $1',
        [request.params.id]
      );
      if (!app) return reply.status(404).send({ success: false, error: 'Không tìm thấy đơn ứng tuyển.' });

      const access = await checkJobAccess(request.user!, app.job_id);
      if (access !== 'ok') return reply.status(403).send({ success: false, error: 'Bạn không có quyền xử lý đơn này.' });

      if (app.status === 'withdrawn') {
        return reply.status(400).send({ success: false, error: 'Ứng viên đã rút hồ sơ, không thể đổi trạng thái.' });
      }

      await query('UPDATE applications SET status = $1, updated_at = NOW() WHERE id = $2', [
        request.body.status,
        request.params.id,
      ]);
      return reply.send({ success: true });
    }
  );
}
