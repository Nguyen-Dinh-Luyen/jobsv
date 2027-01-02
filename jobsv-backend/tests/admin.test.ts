import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';

vi.mock('../src/db/pool', () => ({ query: vi.fn(), queryOne: vi.fn() }));

import { query, queryOne } from '../src/db/pool';
import { config } from '../src/config/env';
import { adminRoutes } from '../src/routes/admin';
import { rejectLockedAccounts } from '../src/services/accountStatus';
import { authHeader, ID_A } from './helpers/app';

const mockQuery = vi.mocked(query);
const mockQueryOne = vi.mocked(queryOne);

let app: FastifyInstance;
beforeAll(async () => {
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: config.jwt.secret });
  await app.register(adminRoutes, { prefix: '/admin' });
  app.get('/public', async () => ({ success: true }));
  await app.ready();
});
afterAll(() => app.close());
beforeEach(() => {
  mockQuery.mockReset();
  mockQueryOne.mockReset();
});

const asAdmin = () => authHeader(app, { role: 'admin' });
const lock = (id: string = ID_A) =>
  app.inject({ method: 'PATCH', url: `/admin/users/${id}`, payload: { isActive: false }, headers: asAdmin() });

describe('quyền truy cập /admin', () => {
  it.each(['/admin/stats', '/admin/users'])('%s: ứng viên và nhà tuyển dụng bị từ chối', async url => {
    for (const role of ['jobseeker', 'employer'] as const) {
      const res = await app.inject({ method: 'GET', url, headers: authHeader(app, { role }) });
      expect(res.statusCode).toBe(403);
    }
    expect(mockQueryOne).not.toHaveBeenCalled();
    expect(mockQuery).not.toHaveBeenCalled();
  });
});

describe('GET /admin/users', () => {
  it('lọc theo từ khóa, vai trò, trạng thái và thoát ký tự đại diện', async () => {
    mockQueryOne.mockResolvedValueOnce({ total: 1 });
    mockQuery.mockResolvedValueOnce([{ id: ID_A }]);

    const res = await app.inject({
      method: 'GET',
      url: '/admin/users?search=a_b&role=employer&status=locked&page=2',
      headers: asAdmin(),
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().meta).toEqual({ total: 1, page: 2, limit: 20 });
    expect(mockQuery.mock.calls[0][0]).toContain('is_active = FALSE');
    expect(mockQuery.mock.calls[0][1]).toEqual(['%a\\_b%', 'employer', 20, 20]);
  });
});

describe('PATCH /admin/users/:id', () => {
  it('khóa được tài khoản thường', async () => {
    mockQueryOne.mockResolvedValueOnce({ id: ID_A, is_active: false });
    const res = await lock();
    expect(res.statusCode).toBe(200);
    expect(res.json().data.is_active).toBe(false);
  });

  it('không khóa được tài khoản quản trị', async () => {
    mockQueryOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: ID_A });
    expect((await lock()).statusCode).toBe(403);
  });

  it('người dùng không tồn tại trả 404', async () => {
    mockQueryOne.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    expect((await lock()).statusCode).toBe(404);
  });

  it('id không phải UUID trả 400, không chạm DB', async () => {
    expect((await lock('abc')).statusCode).toBe(400);
    expect(mockQueryOne).not.toHaveBeenCalled();
  });
});

describe('hook chặn tài khoản bị khóa', () => {
  let guarded: FastifyInstance;
  beforeAll(async () => {
    guarded = Fastify({ logger: false });
    await guarded.register(jwt, { secret: config.jwt.secret });
    guarded.addHook('onRequest', rejectLockedAccounts);
    guarded.get('/public', async () => ({ success: true }));
    await guarded.ready();
  });
  afterAll(() => guarded.close());

  const get = (headers: Record<string, string> = {}) => guarded.inject({ method: 'GET', url: '/public', headers });

  it('token của tài khoản bị khóa trả 401', async () => {
    mockQueryOne.mockResolvedValueOnce({ is_active: false });
    expect((await get(authHeader(guarded))).statusCode).toBe(401);
  });

  it('tài khoản đang hoạt động đi tiếp', async () => {
    mockQueryOne.mockResolvedValueOnce({ is_active: true });
    expect((await get(authHeader(guarded))).statusCode).toBe(200);
  });

  it('khách không có token không bị kiểm tra', async () => {
    expect((await get()).statusCode).toBe(200);
    expect(mockQueryOne).not.toHaveBeenCalled();
  });
});
