import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import type { FastifyInstance } from 'fastify';

vi.mock('../src/db/pool', () => ({ query: vi.fn(), queryOne: vi.fn() }));

import { query, queryOne } from '../src/db/pool';
import { buildApp, authHeader, ID_A } from './helpers/app';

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

describe('PUT /cv/:id/set-primary', () => {
  const setPrimary = (id: string, headers: Record<string, string> = authHeader(app)) =>
    app.inject({ method: 'PUT', url: `/cv/${id}/set-primary`, headers });

  it('không đăng nhập trả 401', async () => {
    const res = await app.inject({ method: 'PUT', url: `/cv/${ID_A}/set-primary` });
    expect(res.statusCode).toBe(401);
  });

  it('CV không tồn tại hoặc của người khác trả 404 và không đổi cờ primary', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    const res = await setPrimary(ID_A);
    expect(res.statusCode).toBe(404);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('id không phải UUID trả 404, không chạm DB', async () => {
    const res = await setPrimary('abc');
    expect(res.statusCode).toBe(404);
    expect(mockQueryOne).not.toHaveBeenCalled();
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('kiểm tra quyền sở hữu theo user trong JWT', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    await setPrimary(ID_A);
    expect(mockQueryOne.mock.calls[0][1]).toEqual([ID_A, 'user-1']);
  });

  it('CV hợp lệ: đổi primary bằng một câu UPDATE duy nhất', async () => {
    mockQueryOne.mockResolvedValueOnce({ id: ID_A });
    mockQuery.mockResolvedValueOnce([]);
    const res = await setPrimary(ID_A);
    expect(res.statusCode).toBe(200);
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery.mock.calls[0][1]).toEqual([ID_A, 'user-1']);
  });
});
