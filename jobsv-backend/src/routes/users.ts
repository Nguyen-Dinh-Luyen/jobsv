// src/routes/users.ts
// User profile management

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { query, queryOne } from '../db/pool';
import { openJobSql } from '../db/jobFilters';
import { authenticate, requireRole } from '../middleware/auth';
import { User } from '../types';
import { trimFields } from '../services/validation';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface UpdateProfileBody {
  fullName?: string;
  phone?: string;
  avatarUrl?: string;
}

interface PreferencesBody {
  locations?: string[];
  industries?: string[];
  salaryMin?: number | null;
  weights?: { content?: number; location?: number; salary?: number; industry?: number };
}

interface PreferencesRow {
  locations: string[];
  industries: string[];
  salary_min: number | null;
  w_content: number;
  w_location: number;
  w_salary: number;
  w_industry: number;
}

// Khớp với giá trị mặc định của cột trong migration 013
const DEFAULT_PREFERENCES = {
  locations: [] as string[],
  industries: [] as string[],
  salaryMin: null as number | null,
  weights: { content: 60, location: 15, salary: 15, industry: 10 },
};

function toPreferences(r: PreferencesRow) {
  return {
    locations: r.locations,
    industries: r.industries,
    salaryMin: r.salary_min,
    weights: { content: r.w_content, location: r.w_location, salary: r.w_salary, industry: r.w_industry },
  };
}

export async function userRoutes(fastify: FastifyInstance) {
  // GET /users/profile
  fastify.get(
    '/profile',
    { preHandler: [authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const user = await queryOne<User>(
        `SELECT id, email, full_name, phone, avatar_url, role, created_at, updated_at
         FROM users WHERE id = $1`,
        [request.user!.userId]
      );

      if (!user) {
        return reply.status(404).send({ success: false, error: 'User not found' });
      }

      return reply.send({
        success: true,
        data: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          phone: user.phone,
          avatarUrl: user.avatar_url,
          role: user.role,
          createdAt: user.created_at,
        },
      });
    }
  );

  // PUT /users/profile
  fastify.put<{ Body: UpdateProfileBody }>(
    '/profile',
    {
      preHandler: [authenticate],
      preValidation: trimFields('fullName', 'phone'),
      schema: {
        body: {
          type: 'object',
          properties: {
            fullName: { type: ['string', 'null'], minLength: 2, maxLength: 255 },
            phone: { type: ['string', 'null'], maxLength: 50 },
            avatarUrl: { type: ['string', 'null'], maxLength: 500 },
          },
        },
      },
    },
    async (request, reply) => {
      const { fullName, phone, avatarUrl } = request.body;

      const user = await queryOne<User>(
        `UPDATE users SET
           full_name = COALESCE($1, full_name),
           phone = COALESCE($2, phone),
           avatar_url = COALESCE($3, avatar_url),
           updated_at = NOW()
         WHERE id = $4
         RETURNING id, email, full_name, phone, avatar_url, role`,
        [fullName, phone, avatarUrl, request.user!.userId]
      );

      return reply.send({
        success: true,
        message: 'Profile updated successfully',
        data: user,
      });
    }
  );

  // GET /users/preferences — sở thích tìm việc + trọng số (chưa lưu thì trả mặc định)
  fastify.get(
    '/preferences',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const row = await queryOne<PreferencesRow>(
        `SELECT locations, industries, salary_min, w_content, w_location, w_salary, w_industry
           FROM user_preferences WHERE user_id = $1`,
        [request.user!.userId]
      );
      return reply.send({ success: true, data: row ? toPreferences(row) : DEFAULT_PREFERENCES });
    }
  );

  // PUT /users/preferences
  fastify.put<{ Body: PreferencesBody }>(
    '/preferences',
    {
      preHandler: [authenticate],
      schema: {
        body: {
          type: 'object',
          properties: {
            locations: { type: 'array', items: { type: 'string', maxLength: 100 }, maxItems: 10 },
            industries: { type: 'array', items: { type: 'string', maxLength: 255 }, maxItems: 10 },
            salaryMin: { type: ['integer', 'null'], minimum: 0, maximum: 1_000_000_000 },
            weights: {
              type: 'object',
              properties: {
                content: { type: 'integer', minimum: 0, maximum: 100 },
                location: { type: 'integer', minimum: 0, maximum: 100 },
                salary: { type: 'integer', minimum: 0, maximum: 100 },
                industry: { type: 'integer', minimum: 0, maximum: 100 },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const b = request.body ?? {};
      const w = { ...DEFAULT_PREFERENCES.weights, ...(b.weights ?? {}) };
      const row = await queryOne<PreferencesRow>(
        `INSERT INTO user_preferences
           (user_id, locations, industries, salary_min, w_content, w_location, w_salary, w_industry)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (user_id) DO UPDATE SET
           locations = EXCLUDED.locations, industries = EXCLUDED.industries,
           salary_min = EXCLUDED.salary_min, w_content = EXCLUDED.w_content,
           w_location = EXCLUDED.w_location, w_salary = EXCLUDED.w_salary,
           w_industry = EXCLUDED.w_industry, updated_at = NOW()
         RETURNING locations, industries, salary_min, w_content, w_location, w_salary, w_industry`,
        [
          request.user!.userId,
          b.locations ?? [],
          b.industries ?? [],
          b.salaryMin ?? null,
          w.content, w.location, w.salary, w.industry,
        ]
      );
      return reply.send({ success: true, data: toPreferences(row!) });
    }
  );

  // GET /users/saved-jobs
  fastify.get(
    '/saved-jobs',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const savedJobs = await query(
        `SELECT j.id, j.title, j.location, j.type, j.experience_level,
                j.salary_min, j.salary_max, j.salary_currency,
                j.tags, j.is_hot, j.is_new, j.deadline, j.created_at, j.source, j.source_site,
                c.id as company_id, c.name as company_name, c.logo_url as company_logo,
                sj.saved_at
         FROM saved_jobs sj
         JOIN jobs j ON sj.job_id = j.id
         JOIN companies c ON j.company_id = c.id
         WHERE sj.user_id = $1 AND ${openJobSql()}
         ORDER BY sj.saved_at DESC`,
        [request.user!.userId]
      );

      return reply.send({ success: true, data: savedJobs });
    }
  );

  // POST /users/saved-jobs/:jobId
  fastify.post<{ Params: { jobId: string } }>(
    '/saved-jobs/:jobId',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { jobId } = request.params;
      const job = UUID_RE.test(jobId)
        ? await queryOne('SELECT id FROM jobs WHERE id = $1', [jobId])
        : null;
      if (!job) {
        return reply.status(404).send({ success: false, error: 'Không tìm thấy việc làm.' });
      }
      await query(
        'INSERT INTO saved_jobs (user_id, job_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [request.user!.userId, jobId]
      );
      return reply.send({ success: true, message: 'Job saved!' });
    }
  );

  // DELETE /users/saved-jobs/:jobId
  fastify.delete<{ Params: { jobId: string } }>(
    '/saved-jobs/:jobId',
    { preHandler: [authenticate] },
    async (request, reply) => {
      await query(
        'DELETE FROM saved_jobs WHERE user_id = $1 AND job_id = $2',
        [request.user!.userId, request.params.jobId]
      );
      return reply.send({ success: true, message: 'Job unsaved.' });
    }
  );

  // GET /users/applications — user's job applications
  fastify.get(
    '/applications',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const apps = await query(
        `SELECT a.id, a.status, a.applied_at, a.cover_letter,
                j.id as job_id, j.title, j.location, j.type,
                c.name as company_name, c.logo_url as company_logo
         FROM applications a
         JOIN jobs j ON a.job_id = j.id
         JOIN companies c ON j.company_id = c.id
         WHERE a.user_id = $1
         ORDER BY a.applied_at DESC`,
        [request.user!.userId]
      );

      return reply.send({ success: true, data: apps });
    }
  );

  // POST /users/apply/:jobId — apply for a job
  fastify.post<{ Params: { jobId: string }; Body: { cvId?: string; coverLetter?: string } }>(
    '/apply/:jobId',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { jobId } = request.params;
      const { cvId, coverLetter } = request.body;

      const job = UUID_RE.test(jobId)
        ? await queryOne<{ source: string }>(
            `SELECT source FROM jobs j WHERE id = $1 AND ${openJobSql()}`,
            [jobId]
          )
        : null;
      if (!job) {
        return reply.status(404).send({ success: false, error: 'Không tìm thấy việc làm.' });
      }
      if (job.source !== 'employer') {
        return reply.status(400).send({
          success: false,
          error: 'Đây là tin tham khảo, chưa có nhà tuyển dụng nhận hồ sơ. Bạn có thể lưu tin để theo dõi.',
        });
      }

      // CV đính kèm phải thuộc về người ứng tuyển
      if (cvId) {
        const ownCv = UUID_RE.test(cvId)
          ? await queryOne('SELECT id FROM cvs WHERE id = $1 AND user_id = $2', [cvId, request.user!.userId])
          : null;
        if (!ownCv) {
          return reply.status(400).send({ success: false, error: 'CV không hợp lệ.' });
        }
      }

      const existing = await queryOne(
        'SELECT id FROM applications WHERE user_id = $1 AND job_id = $2',
        [request.user!.userId, jobId]
      );

      if (existing) {
        return reply.status(409).send({
          success: false,
          error: 'Bạn đã ứng tuyển vị trí này rồi.',
        });
      }

      const app = await queryOne(
        `INSERT INTO applications (user_id, job_id, cv_id, cover_letter)
         VALUES ($1, $2, $3, $4)
         RETURNING id, status, applied_at`,
        [request.user!.userId, jobId, cvId || null, coverLetter || null]
      );

      return reply.status(201).send({
        success: true,
        message: 'Ứng tuyển thành công!',
        data: app,
      });
    }
  );

  // GET /users/all — admin only: list all users
  fastify.get(
    '/all',
    { preHandler: [authenticate, requireRole('admin')] },
    async (request, reply) => {
      const page = Math.max(1, parseInt((request.query as { page?: string }).page || '1', 10) || 1);
      const limit = 20;
      const offset = (page - 1) * limit;

      const users = await query<User>(
        `SELECT id, email, full_name, role, is_active, created_at
         FROM users ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
        [limit, offset]
      );
      return reply.send({ success: true, data: users });
    }
  );
}
