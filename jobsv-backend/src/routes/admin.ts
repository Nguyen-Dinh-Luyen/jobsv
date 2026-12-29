// src/routes/admin.ts
// Trang quản trị: thống kê tổng quan, danh sách người dùng, khóa / mở tài khoản

import { FastifyInstance } from 'fastify';
import { query, queryOne } from '../db/pool';
import { expiredJobSql, openJobSql } from '../db/jobFilters';
import { authenticate, requireRole } from '../middleware/auth';

const PAGE_SIZE = 20;

interface UsersQuery {
  page?: number;
  search?: string;
  role?: 'jobseeker' | 'employer' | 'admin';
  status?: 'active' | 'locked';
}

export async function adminRoutes(fastify: FastifyInstance) {
  const adminOnly = [authenticate, requireRole('admin')];

  // GET /admin/stats
  fastify.get('/stats', { preHandler: adminOnly }, async (_request, reply) => {
    const stats = await queryOne(
      `SELECT
         (SELECT COUNT(*) FROM users)::int AS users,
         (SELECT COUNT(*) FROM users WHERE role = 'jobseeker')::int AS jobseekers,
         (SELECT COUNT(*) FROM users WHERE role = 'employer')::int AS employers,
         (SELECT COUNT(*) FROM users WHERE is_active = FALSE)::int AS locked_users,
         (SELECT COUNT(*) FROM companies)::int AS companies,
         (SELECT COUNT(*) FROM jobs j WHERE ${openJobSql()})::int AS open_jobs,
         (SELECT COUNT(*) FROM jobs j WHERE j.is_active = TRUE AND ${expiredJobSql()})::int AS expired_jobs,
         (SELECT COUNT(*) FROM jobs WHERE is_active = FALSE)::int AS hidden_jobs,
         (SELECT COUNT(*) FROM applications)::int AS applications,
         (SELECT COUNT(*) FROM cvs)::int AS cvs`
    );
    return reply.send({ success: true, data: stats });
  });

  // GET /admin/users?page&search&role&status
  fastify.get<{ Querystring: UsersQuery }>(
    '/users',
    {
      preHandler: adminOnly,
      schema: {
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'integer', minimum: 1, maximum: 100000 },
            search: { type: 'string', maxLength: 100 },
            role: { type: 'string', enum: ['jobseeker', 'employer', 'admin'] },
            status: { type: 'string', enum: ['active', 'locked'] },
          },
        },
      },
    },
    async (request, reply) => {
      const { page = 1, search, role, status } = request.query;
      const where: string[] = [];
      const params: unknown[] = [];

      const keyword = search?.trim();
      if (keyword) {
        // Thoát % và _ để người dùng tìm đúng ký tự đó
        params.push(`%${keyword.replace(/[\\%_]/g, '\\$&')}%`);
        where.push(`(email ILIKE $${params.length} OR full_name ILIKE $${params.length})`);
      }
      if (role) {
        params.push(role);
        where.push(`role = $${params.length}`);
      }
      if (status) where.push(status === 'locked' ? 'is_active = FALSE' : 'is_active = TRUE');

      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const count = await queryOne<{ total: number }>(`SELECT COUNT(*)::int AS total FROM users ${whereSql}`, params);
      const users = await query(
        `SELECT id, email, full_name, role, is_active, created_at
         FROM users ${whereSql}
         ORDER BY created_at DESC, id
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, PAGE_SIZE, (page - 1) * PAGE_SIZE]
      );

      return reply.send({
        success: true,
        data: users,
        meta: { total: count?.total ?? 0, page, limit: PAGE_SIZE },
      });
    }
  );

  // PATCH /admin/users/:id — khóa hoặc mở tài khoản (không áp dụng cho tài khoản quản trị)
  fastify.patch<{ Params: { id: string }; Body: { isActive: boolean } }>(
    '/users/:id',
    {
      preHandler: adminOnly,
      schema: {
        params: { type: 'object', properties: { id: { type: 'string', format: 'uuid' } } },
        body: {
          type: 'object',
          required: ['isActive'],
          properties: { isActive: { type: 'boolean' } },
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const updated = await queryOne(
        `UPDATE users SET is_active = $1, updated_at = NOW()
         WHERE id = $2 AND role <> 'admin'
         RETURNING id, email, full_name, role, is_active, created_at`,
        [request.body.isActive, id]
      );
      if (updated) return reply.send({ success: true, data: updated });

      const exists = await queryOne('SELECT id FROM users WHERE id = $1', [id]);
      return exists
        ? reply.status(403).send({ success: false, error: 'Không thể khóa tài khoản quản trị.' })
        : reply.status(404).send({ success: false, error: 'Không tìm thấy người dùng.' });
    }
  );
}
