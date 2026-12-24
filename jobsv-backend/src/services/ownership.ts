// src/services/ownership.ts
// Kiểm tra quyền sở hữu: nhà tuyển dụng chỉ được thao tác trên công ty / tin của chính mình

import { queryOne } from '../db/pool';
import { JwtPayload } from '../types';

/** Admin được qua mọi kiểm tra; employer phải là chủ của công ty đăng tin */
export async function canManageCompany(user: JwtPayload, companyId: string): Promise<boolean> {
  if (user.role === 'admin') return true;
  const row = await queryOne<{ id: string }>(
    'SELECT id FROM companies WHERE id = $1 AND owner_id = $2',
    [companyId, user.userId]
  );
  return !!row;
}

/** Trả về 'ok' | 'not_found' | 'forbidden' cho một tin tuyển dụng */
export async function checkJobAccess(
  user: JwtPayload,
  jobId: string
): Promise<'ok' | 'not_found' | 'forbidden'> {
  const job = await queryOne<{ company_id: string }>('SELECT company_id FROM jobs WHERE id = $1', [jobId]);
  if (!job) return 'not_found';
  return (await canManageCompany(user, job.company_id)) ? 'ok' : 'forbidden';
}
