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

describe('POST /users/apply/:jobId', () => {
  const apply = (payload: object = {}) =>
    app.inject({ method: 'POST', url: `/users/apply/${ID_A}`, payload, headers: authHeader(app) });

  it('không đăng nhập trả 401', async () => {
    const res = await app.inject({ method: 'POST', url: `/users/apply/${ID_A}`, payload: {} });
    expect(res.statusCode).toBe(401);
  });

  it('tin không tồn tại hoặc đã gỡ trả 404', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    expect((await apply()).statusCode).toBe(404);
  });

  it('tin tham khảo (dataset) không nhận ứng tuyển', async () => {
    mockQueryOne.mockResolvedValueOnce({ source: 'dataset' });
    const res = await apply();
    expect(res.statusCode).toBe(400);
    expect(mockQueryOne).toHaveBeenCalledTimes(1);
  });

  it('đã ứng tuyển rồi trả 409', async () => {
    mockQueryOne.mockResolvedValueOnce({ source: 'employer' }).mockResolvedValueOnce({ id: 'existing' });
    expect((await apply()).statusCode).toBe(409);
  });

  it('ứng tuyển thành công trả 201', async () => {
    mockQueryOne
      .mockResolvedValueOnce({ source: 'employer' })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'app-1', status: 'pending' });

    const res = await apply({ coverLetter: 'Xin chào' });

    expect(res.statusCode).toBe(201);
    expect(res.json().data.status).toBe('pending');
    // INSERT dùng user từ JWT, không lấy từ body
    expect(mockQueryOne.mock.calls[2][1]?.[0]).toBe('user-1');
  });

  it('jobId không phải UUID trả 404, không chạm DB', async () => {
    const res = await app.inject({ method: 'POST', url: '/users/apply/abc', payload: {}, headers: authHeader(app) });
    expect(res.statusCode).toBe(404);
    expect(mockQueryOne).not.toHaveBeenCalled();
  });

  it('cvId của người khác trả 400 và không tạo đơn', async () => {
    mockQueryOne
      .mockResolvedValueOnce({ source: 'employer' })
      .mockResolvedValueOnce(null); // CV không thuộc user
    const res = await apply({ cvId: ID_B });
    expect(res.statusCode).toBe(400);
    expect(mockQueryOne.mock.calls[1][1]).toEqual([ID_B, 'user-1']);
    expect(mockQueryOne).toHaveBeenCalledTimes(2);
  });

  it('cvId không phải UUID trả 400', async () => {
    mockQueryOne.mockResolvedValueOnce({ source: 'employer' });
    const res = await apply({ cvId: 'abc' });
    expect(res.statusCode).toBe(400);
    expect(mockQueryOne).toHaveBeenCalledTimes(1);
  });

  it('cvId của chính user thì ứng tuyển thành công', async () => {
    mockQueryOne
      .mockResolvedValueOnce({ source: 'employer' })
      .mockResolvedValueOnce({ id: ID_B }) // CV thuộc user
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'app-1', status: 'pending' });
    const res = await apply({ cvId: ID_B });
    expect(res.statusCode).toBe(201);
    expect(mockQueryOne.mock.calls[3][1]?.[2]).toBe(ID_B);
  });
});

describe('POST /users/saved-jobs/:jobId', () => {
  const save = (id: string) =>
    app.inject({ method: 'POST', url: `/users/saved-jobs/${id}`, headers: authHeader(app) });

  it('không đăng nhập trả 401', async () => {
    const res = await app.inject({ method: 'POST', url: `/users/saved-jobs/${ID_A}` });
    expect(res.statusCode).toBe(401);
  });

  it('job không tồn tại trả 404, không INSERT', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    expect((await save(ID_A)).statusCode).toBe(404);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('jobId không phải UUID trả 404, không chạm DB', async () => {
    expect((await save('abc')).statusCode).toBe(404);
    expect(mockQueryOne).not.toHaveBeenCalled();
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('job tồn tại thì lưu cho user trong JWT', async () => {
    mockQueryOne.mockResolvedValueOnce({ id: ID_A });
    mockQuery.mockResolvedValueOnce([]);
    expect((await save(ID_A)).statusCode).toBe(200);
    expect(mockQuery.mock.calls[0][1]).toEqual(['user-1', ID_A]);
  });
});

describe('saved-jobs', () => {
  it('GET cần đăng nhập', async () => {
    const res = await app.inject({ method: 'GET', url: '/users/saved-jobs' });
    expect(res.statusCode).toBe(401);
  });

  it('GET chỉ truy vấn theo user trong JWT', async () => {
    mockQuery.mockResolvedValueOnce([]);
    const res = await app.inject({ method: 'GET', url: '/users/saved-jobs', headers: authHeader(app) });
    expect(res.statusCode).toBe(200);
    expect(mockQuery.mock.calls[0][1]).toEqual(['user-1']);
  });
});

describe('GET /users/all', () => {
  it('ứng viên và employer đều bị 403, chỉ admin được xem', async () => {
    const a = await app.inject({ method: 'GET', url: '/users/all', headers: authHeader(app) });
    const b = await app.inject({ method: 'GET', url: '/users/all', headers: authHeader(app, { role: 'employer' }) });
    expect([a.statusCode, b.statusCode]).toEqual([403, 403]);

    mockQuery.mockResolvedValueOnce([]);
    const c = await app.inject({ method: 'GET', url: '/users/all', headers: authHeader(app, { role: 'admin' }) });
    expect(c.statusCode).toBe(200);
  });
});
