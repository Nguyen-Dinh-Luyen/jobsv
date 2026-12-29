// src/server.ts
// Main Fastify server entry point

import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import staticFiles from '@fastify/static';
import helmet from '@fastify/helmet';
import path from 'path';
import { config } from './config/env';
import { checkDbConnection } from './db/pool';
import { authRoutes } from './routes/auth';
import { jobRoutes } from './routes/jobs';
import { cvRoutes } from './routes/cv';
import { userRoutes } from './routes/users';
import { companyRoutes } from './routes/companies';
import { employerRoutes } from './routes/employer';
import { crawlRoutes } from './routes/crawl';
import { adminRoutes } from './routes/admin';
import { rejectLockedAccounts } from './services/accountStatus';

const server = Fastify({
  logger: config.isDev
    ? { transport: { target: 'pino-pretty', options: { colorize: true } } }
    : true,
});

async function bootstrap() {
  // ── Plugins ───────────────────────────────────────────────────────────────
  await server.register(helmet, { contentSecurityPolicy: false });

  await server.register(cors, {
    origin: config.isDev
      ? // Khi dev: cho phép mọi port trên localhost/127.0.0.1 (Vite có thể tự nhảy sang 5174, 5175...)
        /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
      : process.env.ALLOWED_ORIGINS?.split(',') || [],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  });

  await server.register(jwt, {
    secret: config.jwt.secret,
  });

  await server.register(multipart, {
    limits: {
      fileSize: config.upload.maxFileSize,
      files: 1,
    },
  });

  // Serve uploaded files statically
  await server.register(staticFiles, {
    root: path.resolve(config.upload.dir),
    prefix: '/uploads/',
  });

  // ── Health check ──────────────────────────────────────────────────────────
  server.get('/health', async () => ({
    status: 'ok',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    service: 'jobsv-backend',
  }));

  // ── Error handler ─────────────────────────────────────────────────────────
  // Phải đặt trước khi đăng ký route, nếu không các route sẽ không dùng error handler này
  server.setErrorHandler((rawError, _request, reply) => {
    const error = rawError as Error & { validation?: unknown[]; statusCode?: number; code?: string };
    server.log.error(error);

    // PostgreSQL 22P02: giá trị sai kiểu, thường là id trên URL không phải UUID
    if (error.code === '22P02') {
      return reply.status(404).send({ success: false, error: 'Không tìm thấy dữ liệu.' });
    }

    // Các lỗi PostgreSQL khác do dữ liệu gửi lên: thiếu giá trị, khóa ngoại không tồn tại,
    // quá dài, ngoài khoảng, sai định dạng ngày. Không trả thông báo của database ra ngoài.
    if (error.code && ['23502', '23503', '23514', '22001', '22003', '22007', '22008'].includes(error.code)) {
      return reply.status(400).send({ success: false, error: 'Dữ liệu gửi lên không hợp lệ.' });
    }

    // Fastify validation errors
    if (error.validation) {
      return reply.status(400).send({
        success: false,
        error: 'Dữ liệu gửi lên không hợp lệ.',
        details: error.validation,
      });
    }

    // JWT errors
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return reply.status(401).send({ success: false, error: 'Invalid or expired token.' });
    }

    const statusCode = error.statusCode || 500;

    reply.status(statusCode).send({
      success: false,
      error: config.isDev ? error.message : 'Internal server error',
    });
  });

  // Phải đặt trước khi đăng ký route thì hook mới áp dụng cho các route
  server.addHook('onRequest', rejectLockedAccounts);

  // ── Routes ────────────────────────────────────────────────────────────────
  await server.register(authRoutes, { prefix: '/auth' });
  await server.register(jobRoutes, { prefix: '/jobs' });
  await server.register(cvRoutes, { prefix: '/cv' });
  await server.register(userRoutes, { prefix: '/users' });
  await server.register(companyRoutes, { prefix: '/companies' });
  await server.register(employerRoutes, { prefix: '/employer' });
  await server.register(crawlRoutes, { prefix: '/admin' });
  await server.register(adminRoutes, { prefix: '/admin' });

  // ── 404 handler ───────────────────────────────────────────────────────────
  server.setNotFoundHandler((_request, reply) => {
    reply.status(404).send({ success: false, error: 'Route not found' });
  });

  // ── Start ─────────────────────────────────────────────────────────────────
  await checkDbConnection();

  const address = await server.listen({ port: config.port, host: '0.0.0.0' });
  console.log(`\n🚀 JobsV Backend running at ${address}`);
  console.log(`📦 Environment: ${config.nodeEnv}`);
  console.log(`\n📋 Available routes:`);
  console.log(`   GET  /health`);
  console.log(`   POST /auth/register`);
  console.log(`   POST /auth/login`);
  console.log(`   GET  /auth/me`);
  console.log(`   GET  /jobs`);
  console.log(`   GET  /jobs/featured`);
  console.log(`   GET  /jobs/:id`);
  console.log(`   POST /cv/upload`);
  console.log(`   GET  /cv/:id/recommendations`);
  console.log(`   GET  /companies`);
  console.log(`   GET  /users/profile`);
}

bootstrap().catch((err) => {
  console.error('[Bootstrap] Fatal error:', err);
  process.exit(1);
});
