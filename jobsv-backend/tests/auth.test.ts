import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';
import type { FastifyInstance } from 'fastify';

vi.mock('../src/db/pool', () => ({ query: vi.fn(), queryOne: vi.fn() }));

import { query, queryOne } from '../src/db/pool';
import { buildApp, authHeader } from './helpers/app';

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

const validBody = { email: 'New@Example.com', password: 'Password123!', fullName: 'Nguyễn Văn A' };

describe('POST /auth/register', () => {
  it('đăng ký thành công, mặc định vai trò jobseeker, email được chuyển về chữ thường', async () => {
    mockQueryOne
      .mockResolvedValueOnce(null) // chưa có email này
      .mockResolvedValueOnce({ id: 'u1', email: 'new@example.com', full_name: 'Nguyễn Văn A', role: 'jobseeker' });

    const res = await app.inject({ method: 'POST', url: '/auth/register', payload: validBody });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.data.token).toEqual(expect.any(String));
    expect(body.data.user.role).toBe('jobseeker');
    expect(mockQueryOne.mock.calls[0][1]).toEqual(['new@example.com']);
    // tham số cuối của INSERT là role
    expect(mockQueryOne.mock.calls[1][1]?.[4]).toBe('jobseeker');
  });

  it('cho phép đăng ký vai trò employer', async () => {
    mockQueryOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'u2', email: 'hr@x.com', full_name: 'HR', role: 'employer' });

    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { ...validBody, role: 'employer' },
    });

    expect(res.statusCode).toBe(201);
    expect(mockQueryOne.mock.calls[1][1]?.[4]).toBe('employer');
  });

  it('từ chối tự đăng ký vai trò admin', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { ...validBody, role: 'admin' },
    });
    expect(res.statusCode).toBe(400);
    expect(mockQueryOne).not.toHaveBeenCalled();
  });

  it('trả 409 khi email đã tồn tại', async () => {
    mockQueryOne.mockResolvedValueOnce({ id: 'existing' });
    const res = await app.inject({ method: 'POST', url: '/auth/register', payload: validBody });
    expect(res.statusCode).toBe(409);
  });

  it.each([
    ['mật khẩu quá ngắn', { password: '1234567' }],
    ['email sai định dạng', { email: 'not-an-email' }],
    ['tên quá ngắn', { fullName: 'A' }],
  ])('trả 400 khi %s', async (_name, override) => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { ...validBody, ...override },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('POST /auth/login', () => {
  const hash = bcrypt.hashSync('Password123!', 4);
  const dbUser = { id: 'u1', email: 'a@x.com', full_name: 'A', role: 'employer', password_hash: hash, avatar_url: null };

  it('đăng nhập đúng trả token và thông tin người dùng, không lộ password_hash', async () => {
    mockQueryOne.mockResolvedValueOnce(dbUser);
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'A@X.com', password: 'Password123!' },
    });

    expect(res.statusCode).toBe(200);
    const { data } = res.json();
    expect(data.token).toEqual(expect.any(String));
    expect(data.user).toMatchObject({ id: 'u1', role: 'employer', fullName: 'A' });
    expect(JSON.stringify(data)).not.toContain('password_hash');
    expect(mockQueryOne.mock.calls[0][1]).toEqual(['a@x.com']);
  });

  it('sai mật khẩu trả 401', async () => {
    mockQueryOne.mockResolvedValueOnce(dbUser);
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'a@x.com', password: 'wrong-password' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('email không tồn tại trả 401 cùng thông báo với sai mật khẩu', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'nobody@x.com', password: 'whatever123' },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().error).toBe('Email hoặc mật khẩu không đúng.');
  });
});

describe('PUT /auth/change-password', () => {
  const hash = bcrypt.hashSync('OldPassword1', 4);
  const change = (payload: object) =>
    app.inject({ method: 'PUT', url: '/auth/change-password', payload, headers: authHeader(app) });

  it('mật khẩu mới ngắn hơn 8 ký tự trả 400 và không đụng DB', async () => {
    const res = await change({ currentPassword: 'OldPassword1', newPassword: '123' });
    expect(res.statusCode).toBe(400);
    expect(mockQueryOne).not.toHaveBeenCalled();
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('thiếu mật khẩu hiện tại trả 400', async () => {
    expect((await change({ newPassword: 'NewPassword1' })).statusCode).toBe(400);
  });

  it('mật khẩu hiện tại sai trả 400', async () => {
    mockQueryOne.mockResolvedValueOnce({ id: 'user-1', password_hash: hash });
    const res = await change({ currentPassword: 'WrongPassword', newPassword: 'NewPassword1' });
    expect(res.statusCode).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('đổi thành công và lưu hash mới, không lưu mật khẩu thô', async () => {
    mockQueryOne.mockResolvedValueOnce({ id: 'user-1', password_hash: hash });
    mockQuery.mockResolvedValueOnce([]);
    const res = await change({ currentPassword: 'OldPassword1', newPassword: 'NewPassword1' });
    expect(res.statusCode).toBe(200);
    const saved = mockQuery.mock.calls[0][1]?.[0] as string;
    expect(saved).not.toBe('NewPassword1');
    expect(bcrypt.compareSync('NewPassword1', saved)).toBe(true);
  });
});

describe('GET /auth/me', () => {
  it('không có token trả 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/auth/me' });
    expect(res.statusCode).toBe(401);
  });

  it('token giả trả 401', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: 'Bearer not.a.token' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('có token hợp lệ trả thông tin người dùng', async () => {
    mockQueryOne.mockResolvedValueOnce({ id: 'user-1', email: 'user@example.com', full_name: 'U', role: 'jobseeker' });
    const res = await app.inject({ method: 'GET', url: '/auth/me', headers: authHeader(app) });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toMatchObject({ id: 'user-1', fullName: 'U' });
  });
});
