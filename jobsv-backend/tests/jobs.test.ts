import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import type { FastifyInstance } from 'fastify';

vi.mock('../src/db/pool', () => ({ query: vi.fn(), queryOne: vi.fn() }));

vi.mock('../src/services/mlClient', () => ({ mlClient: { embedJob: vi.fn().mockResolvedValue(true) } }));

import { query, queryOne } from '../src/db/pool';
import { mlClient } from '../src/services/mlClient';
import { buildApp, authHeader, ID_A, ID_B } from './helpers/app';

const mockQuery = vi.mocked(query);
const mockQueryOne = vi.mocked(queryOne);
const mockEmbedJob = vi.mocked(mlClient.embedJob);

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp();
});
afterAll(() => app.close());
beforeEach(() => {
  mockQuery.mockReset();
  mockQueryOne.mockReset();
  mockEmbedJob.mockClear();
});

describe('GET /jobs', () => {
  it('trả danh sách kèm thông tin phân trang', async () => {
    mockQueryOne.mockResolvedValueOnce({ count: '25' });
    mockQuery.mockResolvedValueOnce([{ id: 'j1' }]);

    const res = await app.inject({ method: 'GET', url: '/jobs?page=2&limit=10' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ success: true, total: 25, page: 2, limit: 10, totalPages: 3 });
    // LIMIT 10 OFFSET 10 là hai tham số cuối
    expect(mockQuery.mock.calls[0][1]?.slice(-2)).toEqual([10, 10]);
  });

  it('giới hạn limit tối đa 50', async () => {
    mockQueryOne.mockResolvedValueOnce({ count: '0' });
    mockQuery.mockResolvedValueOnce([]);
    await app.inject({ method: 'GET', url: '/jobs?limit=1000' });
    expect(mockQuery.mock.calls[0][1]?.slice(-2)).toEqual([50, 0]);
  });

  it('keyword và location được truyền dưới dạng tham số, không nối vào câu SQL', async () => {
    mockQueryOne.mockResolvedValueOnce({ count: '0' });
    mockQuery.mockResolvedValueOnce([]);
    const evil = "x'; DROP TABLE jobs;--";

    await app.inject({ method: 'GET', url: `/jobs?keyword=${encodeURIComponent(evil)}&location=Hanoi` });

    const [sql, params] = mockQuery.mock.calls[0];
    expect(sql).not.toContain('DROP TABLE');
    expect(params).toContain(`%${evil}%`);
    // location được gộp theo bí danh thành phố và truyền dưới dạng một mảng tham số
    expect(params).toContainEqual(['%Hà Nội%', '%Ha Noi%', '%Hanoi%']);
    expect(sql).not.toContain('Hanoi');
  });

  it('location không có trong bảng bí danh dùng nguyên tên', async () => {
    mockQueryOne.mockResolvedValueOnce({ count: '0' });
    mockQuery.mockResolvedValueOnce([]);
    await app.inject({ method: 'GET', url: '/jobs?location=Hue' });
    expect(mockQuery.mock.calls[0][1]).toContainEqual(['%Hue%']);
  });

  it('chỉ lấy tin đang hoạt động', async () => {
    mockQueryOne.mockResolvedValueOnce({ count: '0' });
    mockQuery.mockResolvedValueOnce([]);
    await app.inject({ method: 'GET', url: '/jobs' });
    expect(mockQuery.mock.calls[0][0]).toContain('j.is_active = TRUE');
  });

  it('sortBy không hợp lệ thì dùng thứ tự mới nhất', async () => {
    mockQueryOne.mockResolvedValueOnce({ count: '0' });
    mockQuery.mockResolvedValueOnce([]);
    await app.inject({ method: 'GET', url: '/jobs?sortBy=id;DROP' });
    expect(mockQuery.mock.calls[0][0]).toContain('ORDER BY j.created_at DESC');
  });
});

describe('GET /jobs/:id', () => {
  it('trả 404 khi không có tin', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    const res = await app.inject({ method: 'GET', url: `/jobs/${ID_A}` });
    expect(res.statusCode).toBe(404);
  });
});

describe('POST /jobs', () => {
  const body = {
    companyId: ID_A,
    title: 'Lập trình viên React',
    description: 'Mô tả công việc đủ dài',
    requirements: 'Biết React',
    location: 'Hà Nội',
    type: 'full-time',
    experienceLevel: 'junior',
  };

  it('không đăng nhập trả 401', async () => {
    const res = await app.inject({ method: 'POST', url: '/jobs', payload: body });
    expect(res.statusCode).toBe(401);
  });

  it('ứng viên (jobseeker) trả 403', async () => {
    const res = await app.inject({ method: 'POST', url: '/jobs', payload: body, headers: authHeader(app) });
    expect(res.statusCode).toBe(403);
    expect(mockQueryOne).not.toHaveBeenCalled();
  });

  it('employer đăng cho công ty không phải của mình trả 403 và không ghi DB', async () => {
    mockQueryOne.mockResolvedValueOnce(null); // không phải chủ công ty
    const res = await app.inject({
      method: 'POST',
      url: '/jobs',
      payload: body,
      headers: authHeader(app, { role: 'employer' }),
    });
    expect(res.statusCode).toBe(403);
    expect(mockQueryOne).toHaveBeenCalledTimes(1);
  });

  it('employer là chủ công ty đăng tin thành công trả 201', async () => {
    mockQueryOne
      .mockResolvedValueOnce({ id: ID_A }) // sở hữu công ty
      .mockResolvedValueOnce({ id: 'new-job', title: body.title });
    const res = await app.inject({
      method: 'POST',
      url: '/jobs',
      payload: body,
      headers: authHeader(app, { role: 'employer' }),
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().data.id).toBe('new-job');
    // Tin mới được gửi sang ML service để embed
    expect(mockEmbedJob).toHaveBeenCalledWith('new-job', expect.objectContaining({ title: body.title }));
  });

  it('đăng tin vẫn thành công khi ML service lỗi', async () => {
    mockEmbedJob.mockResolvedValueOnce(false); // embedJob không bao giờ throw, chỉ trả false
    mockQueryOne.mockResolvedValueOnce({ id: ID_A }).mockResolvedValueOnce({ id: 'new-job' });
    const res = await app.inject({
      method: 'POST',
      url: '/jobs',
      payload: body,
      headers: authHeader(app, { role: 'employer' }),
    });
    expect(res.statusCode).toBe(201);
  });

  it('từ chối đăng khi không phải chủ công ty thì không gọi ML', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    await app.inject({ method: 'POST', url: '/jobs', payload: body, headers: authHeader(app, { role: 'employer' }) });
    expect(mockEmbedJob).not.toHaveBeenCalled();
  });

  it('admin đăng được cho mọi công ty', async () => {
    mockQueryOne.mockResolvedValueOnce({ id: 'new-job' });
    const res = await app.inject({
      method: 'POST',
      url: '/jobs',
      payload: body,
      headers: authHeader(app, { role: 'admin' }),
    });
    expect(res.statusCode).toBe(201);
  });

  it.each([
    ['type sai', { type: 'weekend' }],
    ['experienceLevel sai', { experienceLevel: 'god' }],
    ['tiêu đề quá ngắn', { title: 'ab' }],
    ['lương âm', { salaryMin: -1 }],
  ])('trả 400 khi %s', async (_n, override) => {
    const res = await app.inject({
      method: 'POST',
      url: '/jobs',
      payload: { ...body, ...override },
      headers: authHeader(app, { role: 'employer' }),
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('PUT /jobs/:id', () => {
  it('employer sửa tin của công ty khác trả 403 và không UPDATE', async () => {
    mockQueryOne.mockResolvedValueOnce({ company_id: ID_B }).mockResolvedValueOnce(null);
    const res = await app.inject({
      method: 'PUT',
      url: `/jobs/${ID_A}`,
      payload: { title: 'Tiêu đề mới' },
      headers: authHeader(app, { role: 'employer' }),
    });
    expect(res.statusCode).toBe(403);
    expect(mockQueryOne).toHaveBeenCalledTimes(2);
  });

  it('chủ tin sửa được', async () => {
    mockQueryOne
      .mockResolvedValueOnce({ company_id: ID_B })
      .mockResolvedValueOnce({ id: ID_B })
      .mockResolvedValueOnce({ id: ID_A, title: 'Tiêu đề mới' });
    const res = await app.inject({
      method: 'PUT',
      url: `/jobs/${ID_A}`,
      payload: { title: 'Tiêu đề mới' },
      headers: authHeader(app, { role: 'employer' }),
    });
    expect(res.statusCode).toBe(200);
    // Nội dung đổi nên phải embed lại
    expect(mockEmbedJob).toHaveBeenCalledWith(ID_A, expect.objectContaining({ title: 'Tiêu đề mới' }));
  });
});

describe('DELETE /jobs/:id', () => {
  const headers = () => authHeader(app, { role: 'employer' });

  it('tin không tồn tại trả 404', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    const res = await app.inject({ method: 'DELETE', url: `/jobs/${ID_A}`, headers: headers() });
    expect(res.statusCode).toBe(404);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('không phải chủ tin trả 403 và không gỡ tin', async () => {
    mockQueryOne.mockResolvedValueOnce({ company_id: ID_B }).mockResolvedValueOnce(null);
    const res = await app.inject({ method: 'DELETE', url: `/jobs/${ID_A}`, headers: headers() });
    expect(res.statusCode).toBe(403);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('chủ tin gỡ tin (soft delete)', async () => {
    mockQueryOne.mockResolvedValueOnce({ company_id: ID_B }).mockResolvedValueOnce({ id: ID_B });
    mockQuery.mockResolvedValueOnce([]);
    const res = await app.inject({ method: 'DELETE', url: `/jobs/${ID_A}`, headers: headers() });
    expect(res.statusCode).toBe(200);
    expect(mockQuery.mock.calls[0][0]).toContain('is_active = FALSE');
  });
});
