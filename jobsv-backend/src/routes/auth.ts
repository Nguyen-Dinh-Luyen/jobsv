// src/routes/auth.ts
// Authentication routes: register, login, me, refresh

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import bcrypt from 'bcryptjs';
import { query, queryOne } from '../db/pool';
import { authenticate } from '../middleware/auth';
import { User } from '../types';
import { trimFields } from '../services/validation';

interface RegisterBody {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  /** Chỉ cho đăng ký ứng viên hoặc nhà tuyển dụng, không bao giờ cho admin */
  role?: 'jobseeker' | 'employer';
}

interface LoginBody {
  email: string;
  password: string;
}

export async function authRoutes(fastify: FastifyInstance) {
  // POST /auth/register
  fastify.post<{ Body: RegisterBody }>(
    '/register',
    {
      preValidation: trimFields('fullName'),
      schema: {
        body: {
          type: 'object',
          required: ['email', 'password', 'fullName'],
          properties: {
            email: { type: 'string', format: 'email' },
            password: { type: 'string', minLength: 8 },
            fullName: { type: 'string', minLength: 2 },
            phone: { type: 'string' },
            role: { type: 'string', enum: ['jobseeker', 'employer'] },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: RegisterBody }>, reply: FastifyReply) => {
      const { email, password, fullName, phone, role = 'jobseeker' } = request.body;

      // Check if email already exists
      const existing = await queryOne<User>(
        'SELECT id FROM users WHERE email = $1',
        [email.toLowerCase()]
      );
      if (existing) {
        return reply.status(409).send({
          success: false,
          error: 'Email đã được đăng ký. Vui lòng dùng email khác.',
        });
      }

      // Hash password
      const passwordHash = await bcrypt.hash(password, 12);

      // Create user
      const user = await queryOne<User>(
        `INSERT INTO users (email, password_hash, full_name, phone, role)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, email, full_name, role, created_at`,
        [email.toLowerCase(), passwordHash, fullName, phone || null, role]
      );

      // Generate JWT
      const token = fastify.jwt.sign(
        { userId: user!.id, email: user!.email, role: user!.role },
        { expiresIn: '7d' }
      );

      return reply.status(201).send({
        success: true,
        message: 'Đăng ký thành công!',
        data: {
          token,
          user: {
            id: user!.id,
            email: user!.email,
            fullName: user!.full_name,
            role: user!.role,
          },
        },
      });
    }
  );

  // POST /auth/login
  fastify.post<{ Body: LoginBody }>(
    '/login',
    {
      schema: {
        body: {
          type: 'object',
          required: ['email', 'password'],
          properties: {
            email: { type: 'string', format: 'email' },
            password: { type: 'string' },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: LoginBody }>, reply: FastifyReply) => {
      const { email, password } = request.body;

      // Find user
      const user = await queryOne<User>(
        'SELECT * FROM users WHERE email = $1',
        [email.toLowerCase()]
      );

      if (!user) {
        return reply.status(401).send({
          success: false,
          error: 'Email hoặc mật khẩu không đúng.',
        });
      }

      // Verify password
      const isValid = await bcrypt.compare(password, user.password_hash);
      if (!isValid) {
        return reply.status(401).send({
          success: false,
          error: 'Email hoặc mật khẩu không đúng.',
        });
      }

      // Chỉ báo bị khóa sau khi đúng mật khẩu, để không lộ email nào đang tồn tại
      if (user.is_active === false) {
        return reply.status(403).send({
          success: false,
          error: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
        });
      }

      // Generate JWT
      const token = fastify.jwt.sign(
        { userId: user.id,email: user.email, role: user.role },
        { expiresIn: '7d' }
      );

      return reply.send({
        success: true,
        message: 'Đăng nhập thành công!',
        data: {
          token,
          user: {
            id: user.id,
            email: user.email,
            fullName: user.full_name,
            role: user.role,
            avatarUrl: user.avatar_url,
          },
        },
      });
    }
  );

  // GET /auth/me — get current user info (requires auth)
  fastify.get(
    '/me',
    { preHandler: [authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const user = await queryOne<User>(
        `SELECT id, email, full_name, phone, avatar_url, role, created_at
         FROM users WHERE id = $1`,
        [request.user!.userId]
      );

      if (!user) {
        return reply.status(404).send({ success: false, error: 'User not found' });
      }

      return reply.send({
        success: true,
        data: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          phone: user.phone,
          avatarUrl: user.avatar_url,
          role: user.role,
          createdAt: user.created_at,
        },
      });
    }
  );

  // PUT /auth/change-password
  fastify.put<{ Body: { currentPassword: string; newPassword: string } }>(
    '/change-password',
    {
      preHandler: [authenticate],
      schema: {
        body: {
          type: 'object',
          required: ['currentPassword', 'newPassword'],
          properties: {
            currentPassword: { type: 'string', minLength: 1 },
            newPassword: { type: 'string', minLength: 8 },
          },
        },
      },
    },
    async (request, reply) => {
      const { currentPassword, newPassword } = request.body;

      const user = await queryOne<User>(
        'SELECT * FROM users WHERE id = $1',
        [request.user!.userId]
      );

      const isValid = await bcrypt.compare(currentPassword, user!.password_hash);
      if (!isValid) {
        return reply.status(400).send({ success: false, error: 'Mật khẩu hiện tại không đúng.' });
      }

      const newHash = await bcrypt.hash(newPassword, 12);
      await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
        newHash,
        request.user!.userId,
      ]);

      return reply.send({ success: true, message: 'Đổi mật khẩu thành công!' });
    }
  );
}
