import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { mkdirSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';

vi.mock('../src/db/pool', () => ({ query: vi.fn(), queryOne: vi.fn() }));

import { queryOne } from '../src/db/pool';
import { config } from '../src/config/env';
import { buildApp, authHeader, ID_A } from './helpers/app';

const mockQueryOne = vi.mocked(queryOne);
const FILE = 'test-cv-download.pdf';

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp();
  mkdirSync(config.upload.dir, { recursive: true });
  writeFileSync(join(config.upload.dir, FILE), '%PDF-test');
});
afterAll(async () => {
  rmSync(join(config.upload.dir, FILE), { force: true });
  await app.close();
});
beforeEach(() => mockQueryOne.mockReset());

const download = (id: string = ID_A, headers: Record<string, string> = authHeader(app)) =>
  app.inject({ method: 'GET', url: `/cv/${id}/file`, headers });
const row = { file_name: 'CV của tôi.pdf', file_url: `/uploads/${FILE}`, file_type: 'application/pdf' };

describe('GET /cv/:id/file', () => {
  it('không đăng nhập trả 401, không chạm DB', async () => {
    expect((await download(ID_A, {})).statusCode).toBe(401);
    expect(mockQueryOne).not.toHaveBeenCalled();
  });

  it('không có quyền trả 404', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    expect((await download()).statusCode).toBe(404);
  });

  it('truyền đúng người dùng và quyền admin vào truy vấn', async () => {
    mockQueryOne.mockResolvedValue(null);
    await download();
    await download(ID_A, authHeader(app, { role: 'admin' }));
    expect(mockQueryOne.mock.calls[0][1]).toEqual([ID_A, 'user-1', false]);
    expect(mockQueryOne.mock.calls[1][1]).toEqual([ID_A, 'user-1', true]);
  });

  it('có quyền thì trả đúng file, không cho cache', async () => {
    mockQueryOne.mockResolvedValueOnce(row);
    const res = await download();
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('%PDF-test');
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['cache-control']).toBe('private, no-store');
  });

  it('id không phải UUID trả 404, không chạm DB', async () => {
    expect((await download('abc')).statusCode).toBe(404);
    expect(mockQueryOne).not.toHaveBeenCalled();
  });
});
