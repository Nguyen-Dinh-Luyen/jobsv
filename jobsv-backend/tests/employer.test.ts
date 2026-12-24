import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import type { FastifyInstance } from 'fastify';

vi.mock('../src/db/pool', () => ({ query: vi.fn(), queryOne: vi.fn() }));

import { query, queryOne } from '../src/db/pool';
import { buildApp, authHeader, ID_A, ID_B } from './helpers/app';

const mockQuery = vi.mocked(query);
const mockQueryOne = vi.mocked(queryOne);

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp();
});
afterAll(() => app.close());
beforeEach(() => {
  mockQuery.mockReset();
  mockQueryOne.mockReset();
});

const employer = () => authHeader(app, { userId: 'emp-1', role: 'employer' });

describe('phân quyền /employer', () => {
  it('không đăng nhập trả 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/employer/jobs' });
    expect(res.statusCode).toBe(401);
  });

  it('ứng viên trả 403', async () => {
    const res = await app.inject({ method: 'GET', url: '/employer/jobs', headers: authHeader(app) });
    expect(res.statusCode).toBe(403);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});

describe('/employer/company', () => {
  it('GET trả null khi chưa có công ty', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    const res = await app.inject({ method: 'GET', url: '/employer/company', headers: employer() });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toBeNull();
  });

  it('PUT lần đầu tạo công ty gắn owner_id là người dùng hiện tại (201)', async () => {
    mockQueryOne
      .mockResolvedValueOnce(null) // chưa có công ty
      .mockResolvedValueOnce({ id: ID_A, name: 'ACME' });
    const res = await app.inject({
      method: 'PUT',
      url: '/employer/company',
      payload: { name: 'ACME' },
      headers: employer(),
    });
    expect(res.statusCode).toBe(201);
    const [sql, params] = mockQueryOne.mock.calls[1];
    expect(sql).toContain('INSERT INTO companies');
    expect(params?.at(-1)).toBe('emp-1');
  });

  it('PUT khi đã có công ty thì cập nhật đúng công ty đó (200)', async () => {
    mockQueryOne
      .mockResolvedValueOnce({ id: ID_A })
      .mockResolvedValueOnce({ id: ID_A, name: 'ACME 2' });
    const res = await app.inject({
      method: 'PUT',
      url: '/employer/company',
      payload: { name: 'ACME 2', founded_year: 2015 },
      headers: employer(),
    });
    expect(res.statusCode).toBe(200);
    const [sql, params] = mockQueryOne.mock.calls[1];
    expect(sql).toContain('UPDATE companies');
    expect(params?.at(-1)).toBe(ID_A);
  });

  it.each([
    ['thiếu tên', {}],
    ['tên quá ngắn', { name: 'A' }],
    ['năm thành lập không hợp lệ', { name: 'ACME', founded_year: 1500 }],
  ])('PUT trả 400 khi %s', async (_n, payload) => {
    const res = await app.inject({ method: 'PUT', url: '/employer/company', payload, headers: employer() });
    expect(res.statusCode).toBe(400);
  });
});

describe('GET /employer/jobs/:id/applications', () => {
  it('id không phải UUID trả 400', async () => {
    const res = await app.inject({ method: 'GET', url: '/employer/jobs/abc/applications', headers: employer() });
    expect(res.statusCode).toBe(400);
  });

  it('tin của công ty khác trả 403 và không đọc ứng viên', async () => {
    mockQueryOne.mockResolvedValueOnce({ company_id: ID_B }).mockResolvedValueOnce(null);
    const res = await app.inject({
      method: 'GET',
      url: `/employer/jobs/${ID_A}/applications`,
      headers: employer(),
    });
    expect(res.statusCode).toBe(403);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('chủ tin nhận danh sách ứng viên', async () => {
    mockQueryOne
      .mockResolvedValueOnce({ company_id: ID_B })
      .mockResolvedValueOnce({ id: ID_B })
      .mockResolvedValueOnce({ id: ID_A, title: 'Dev' });
    mockQuery.mockResolvedValueOnce([{ id: 'app-1', status: 'pending', email: 'cand@x.com' }]);

    const res = await app.inject({
      method: 'GET',
      url: `/employer/jobs/${ID_A}/applications`,
      headers: employer(),
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().data.applications).toHaveLength(1);
    expect(res.json().data.job.title).toBe('Dev');
  });
});

describe('PUT /employer/applications/:id/status', () => {
  const put = (status: string, id = ID_A) =>
    app.inject({
      method: 'PUT',
      url: `/employer/applications/${id}/status`,
      payload: { status },
      headers: employer(),
    });

  it('trạng thái không hợp lệ trả 400', async () => {
    expect((await put('hired')).statusCode).toBe(400);
  });

  it('nhà tuyển dụng không được tự đặt trạng thái withdrawn', async () => {
    expect((await put('withdrawn')).statusCode).toBe(400);
  });

  it('không tìm thấy đơn trả 404', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    expect((await put('reviewing')).statusCode).toBe(404);
  });

  it('đơn thuộc tin của công ty khác trả 403 và không UPDATE', async () => {
    mockQueryOne
      .mockResolvedValueOnce({ job_id: ID_B, status: 'pending' })
      .mockResolvedValueOnce({ company_id: ID_B })
      .mockResolvedValueOnce(null);
    expect((await put('reviewing')).statusCode).toBe(403);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('đơn ứng viên đã rút thì không đổi được', async () => {
    mockQueryOne
      .mockResolvedValueOnce({ job_id: ID_B, status: 'withdrawn' })
      .mockResolvedValueOnce({ company_id: ID_B })
      .mockResolvedValueOnce({ id: ID_B });
    expect((await put('interview')).statusCode).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('chủ tin đổi trạng thái thành công', async () => {
    mockQueryOne
      .mockResolvedValueOnce({ job_id: ID_B, status: 'pending' })
      .mockResolvedValueOnce({ company_id: ID_B })
      .mockResolvedValueOnce({ id: ID_B });
    mockQuery.mockResolvedValueOnce([]);

    const res = await put('interview');

    expect(res.statusCode).toBe(200);
    expect(mockQuery.mock.calls[0][1]).toEqual(['interview', ID_A]);
  });
});
