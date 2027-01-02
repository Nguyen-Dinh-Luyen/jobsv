// src/services/accountStatus.ts
// Chặn tài khoản đã bị khóa: token còn hạn cũng không dùng tiếp được.

import { FastifyReply, FastifyRequest } from 'fastify';
import { queryOne } from '../db/pool';

/** Hook onRequest: chỉ xét request có token hợp lệ, còn lại để từng route tự xử lý */
export async function rejectLockedAccounts(request: FastifyRequest, reply: FastifyReply) {
  if (!request.headers.authorization) return;
  try {
    await request.jwtVerify();
  } catch {
    return;
  }

  const row = await queryOne<{ is_active: boolean }>('SELECT is_active FROM users WHERE id = $1', [
    request.user.userId,
  ]);
  if (!row || row.is_active === false) {
    return reply.status(401).send({ success: false, error: 'Tài khoản đã bị khóa hoặc không còn tồn tại.' });
  }
}
