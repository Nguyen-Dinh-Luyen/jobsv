// src/routes/cv.ts
// CV upload, parsing (placeholder), and recommendation endpoints

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { createReadStream, createWriteStream, mkdirSync, existsSync } from 'fs';
import { join, extname, basename } from 'path';
import { pipeline } from 'stream/promises';
import { v4 as uuidv4 } from 'uuid';
import { query, queryOne } from '../db/pool';
import { openJobSql } from '../db/jobFilters';
import { authenticate } from '../middleware/auth';
import { config } from '../config/env';
import { CV, Job } from '../types';
import { mlClient } from '../services/mlClient';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  // Không nhận application/msword (.doc): ML service (python-docx) không đọc được định dạng này
] as const;
type AllowedMime = typeof ALLOWED_MIME_TYPES[number];

// Ensure upload directory exists
if (!existsSync(config.upload.dir)) {
  mkdirSync(config.upload.dir, { recursive: true });
}

/**
 * Gửi CV sang ML service, không chờ kết quả. Nếu thất bại (ML chưa chạy, file hỏng)
 * thì đánh dấu 'error' để người dùng bấm "Phân tích lại", thay vì chờ mãi.
 */
function startProcessing(cvId: string, filePath: string, fileName: string, mimeType: string) {
  mlClient
    .parseAndEmbed(cvId, filePath, fileName, mimeType)
    .then(async (ok) => {
      if (!ok) {
        await query(`UPDATE cvs SET status = 'error' WHERE id = $1 AND status <> 'parsed'`, [cvId]);
      }
    })
    .catch((err) => console.error('[CV] Lỗi xử lý CV:', err));
}

export async function cvRoutes(fastify: FastifyInstance) {
  // POST /cv/upload — upload CV file (PDF/DOCX)
  fastify.post(
    '/upload',
    { preHandler: [authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const data = await request.file();

      if (!data) {
        return reply.status(400).send({ success: false, error: 'No file uploaded.' });
      }

      // Validate file type
      if (!ALLOWED_MIME_TYPES.includes(data.mimetype as AllowedMime)) {
        return reply.status(400).send({
          success: false,
          error: 'Invalid file type. Only PDF and DOCX are supported.',
        });
      }

      // Validate file size
      const chunks: Buffer[] = [];
      let totalSize = 0;
      for await (const chunk of data.file) {
        totalSize += chunk.length;
        if (totalSize > config.upload.maxFileSize) {
          return reply.status(413).send({ success: false, error: 'File too large (max 10MB).' });
        }
        chunks.push(chunk);
      }

      // Save file
      const ext = extname(data.filename) || (data.mimetype === 'application/pdf' ? '.pdf' : '.docx');
      const fileId = uuidv4();
      const fileName = `${fileId}${ext}`;
      const filePath = join(config.upload.dir, fileName);
      const fileUrl = `/uploads/${fileName}`;

      const fileBuffer = Buffer.concat(chunks);
      await pipeline(
        (async function* () { yield fileBuffer; })(),
        createWriteStream(filePath)
      );

      // Save CV record to DB
      const cv = await queryOne<CV>(
        `INSERT INTO cvs (user_id, file_name, file_url, file_type, file_size, status)
         VALUES ($1, $2, $3, $4, $5, 'uploaded')
         RETURNING id, file_name, file_url, file_type, file_size, status, created_at`,
        [request.user!.userId, data.filename, fileUrl, data.mimetype, totalSize]
      );

      // Trigger ML service async to parse and embed CV
      if (cv) {
        startProcessing(cv.id, filePath, data.filename, data.mimetype);
      }

      return reply.status(201).send({
        success: true,
        message: 'CV uploaded successfully!',
        data: cv,
      });
    }
  );

  // GET /cv — list user's CVs
  fastify.get(
    '/',
    { preHandler: [authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const cvs = await query<CV>(
        `SELECT id, file_name, file_url, file_type, file_size, is_primary, status, parsed_data, created_at
         FROM cvs
         WHERE user_id = $1
         ORDER BY is_primary DESC, created_at DESC`,
        [request.user!.userId]
      );

      return reply.send({ success: true, data: cvs });
    }
  );

  // GET /cv/:id — single CV detail
  fastify.get<{ Params: { id: string } }>(
    '/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const cv = await queryOne<CV>(
        'SELECT * FROM cvs WHERE id = $1 AND user_id = $2',
        [request.params.id, request.user!.userId]
      );

      if (!cv) {
        return reply.status(404).send({ success: false, error: 'CV not found.' });
      }

      return reply.send({ success: true, data: cv });
    }
  );

  // GET /cv/:id/file — tải file CV. Chỉ chủ CV, admin, hoặc nhà tuyển dụng đã nhận đơn kèm CV này.
  // Không phục vụ thư mục uploads công khai vì CV chứa thông tin cá nhân.
  fastify.get<{ Params: { id: string } }>(
    '/:id/file',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { id } = request.params;
      const cv = UUID_RE.test(id)
        ? await queryOne<CV>(
            `SELECT c.file_name, c.file_url, c.file_type FROM cvs c
             WHERE c.id = $1 AND ($3::boolean OR c.user_id = $2 OR EXISTS (
               SELECT 1 FROM applications a
               JOIN jobs j ON j.id = a.job_id
               JOIN companies co ON co.id = j.company_id
               WHERE a.cv_id = c.id AND co.owner_id = $2
             ))`,
            [id, request.user!.userId, request.user!.role === 'admin']
          )
        : null;
      // Không có quyền cũng trả 404 để không lộ CV nào đang tồn tại
      if (!cv) {
        return reply.status(404).send({ success: false, error: 'CV not found.' });
      }

      const filePath = join(config.upload.dir, basename(cv.file_url));
      if (!existsSync(filePath)) {
        return reply.status(410).send({ success: false, error: 'File CV không còn trên máy chủ.' });
      }

      const name = encodeURIComponent(cv.file_name).replace(/['()*]/g, ch => `%${ch.charCodeAt(0).toString(16)}`);
      return reply
        .header('Content-Type', cv.file_type ?? 'application/octet-stream')
        .header('Content-Disposition', `inline; filename*=UTF-8''${name}`)
        .header('Cache-Control', 'private, no-store')
        .header('X-Content-Type-Options', 'nosniff')
        .send(createReadStream(filePath));
    }
  );

  // PUT /cv/:id/set-primary — set as primary CV
  fastify.put<{ Params: { id: string } }>(
    '/:id/set-primary',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const userId = request.user!.userId;
      const cvId = request.params.id;

      // Kiểm tra CV tồn tại và thuộc user trước khi bỏ cờ primary cũ
      const cv = UUID_RE.test(cvId)
        ? await queryOne<{ id: string }>('SELECT id FROM cvs WHERE id = $1 AND user_id = $2', [cvId, userId])
        : null;
      if (!cv) {
        return reply.status(404).send({ success: false, error: 'CV not found.' });
      }

      // Một câu lệnh duy nhất: chỉ CV được chọn là primary
      await query('UPDATE cvs SET is_primary = (id = $1) WHERE user_id = $2', [cvId, userId]);
      return reply.send({ success: true, message: 'Primary CV updated.' });
    }
  );

  // POST /cv/:id/reprocess — phân tích lại CV bị lỗi hoặc bị kẹt
  fastify.post<{ Params: { id: string } }>(
    '/:id/reprocess',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const cv = await queryOne<CV>(
        'SELECT id, file_name, file_url, file_type FROM cvs WHERE id = $1 AND user_id = $2',
        [request.params.id, request.user!.userId]
      );
      if (!cv) {
        return reply.status(404).send({ success: false, error: 'CV not found.' });
      }

      const filePath = join(config.upload.dir, basename(cv.file_url));
      if (!existsSync(filePath)) {
        return reply.status(410).send({ success: false, error: 'File CV không còn trên máy chủ. Vui lòng tải lên lại.' });
      }

      await query(`UPDATE cvs SET status = 'uploaded' WHERE id = $1`, [cv.id]);
      startProcessing(cv.id, filePath, cv.file_name, cv.file_type ?? 'application/pdf');
      return reply.send({ success: true, message: 'Đang phân tích lại CV.' });
    }
  );

  // DELETE /cv/:id
  fastify.delete<{ Params: { id: string } }>(
    '/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      // CV đã nộp kèm đơn ứng tuyển thì phải giữ lại để nhà tuyển dụng còn xem được
      const used = await queryOne(
        'SELECT 1 FROM applications WHERE cv_id = $1 AND user_id = $2 LIMIT 1',
        [request.params.id, request.user!.userId]
      );
      if (used) {
        return reply.status(409).send({
          success: false,
          error: 'CV này đã được dùng để ứng tuyển nên không xóa được.',
        });
      }

      const cv = await queryOne<CV>(
        'DELETE FROM cvs WHERE id = $1 AND user_id = $2 RETURNING id',
        [request.params.id, request.user!.userId]
      );

      if (!cv) {
        return reply.status(404).send({ success: false, error: 'CV not found.' });
      }

      return reply.send({ success: true, message: 'CV deleted.' });
    }
  );

  // GET /cv/:id/recommendations — get job recommendations for a CV
  // Thử lần lượt: ML (pgvector) -> cache bảng recommendations -> so khớp từ khóa
  fastify.get<{ Params: { id: string }; Querystring: { limit?: string } }>(
    '/:id/recommendations',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { id } = request.params;
      const limit = Math.min(20, parseInt(request.query.limit || '10', 10));

      const cv = await queryOne<CV>(
        'SELECT * FROM cvs WHERE id = $1 AND user_id = $2',
        [id, request.user!.userId]
      );

      if (!cv) {
        return reply.status(404).send({ success: false, error: 'CV not found.' });
      }

      // 1. Try Deep Learning ML Recommendation Service
      const mlRecs = await mlClient.getRecommendations(id, limit);
      if (mlRecs && mlRecs.jobs && mlRecs.jobs.length > 0) {
        return reply.send({
          success: true,
          data: mlRecs.jobs,
          meta: {
            model: mlRecs.model,
            engine: 'deep_learning_vector_pgvector',
            total: mlRecs.total,
            preferences: mlRecs.preferences,
          },
        });
      }

      // 2. Check if we have cached recommendations
      const cached = await query<{ job_id: string; score: number }>(
        `SELECT job_id, score FROM recommendations
         WHERE cv_id = $1
         ORDER BY score DESC
         LIMIT $2`,
        [id, limit]
      );

      if (cached.length > 0) {
        // Fetch job details
        const jobIds = cached.map((r) => r.job_id);
        const scoreMap = Object.fromEntries(cached.map((r) => [r.job_id, r.score]));

        const jobs = await query<Job>(
          `SELECT j.id, j.title, j.location, j.type, j.experience_level,
                  j.salary_min, j.salary_max, j.tags, j.is_hot, j.source, j.source_site,
                  c.name as company_name, c.logo_url as company_logo
           FROM jobs j
           JOIN companies c ON j.company_id = c.id
           WHERE j.id = ANY($1::uuid[]) AND ${openJobSql()}`,
          [jobIds]
        );

        const result = jobs
          .map((j) => ({ ...j, matchScore: scoreMap[j.id] }))
          .sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));

        return reply.send({
          success: true,
          data: result,
          meta: { model: 'cosine_v1', fromCache: true },
        });
      }

      // Fallback: simple keyword-based matching using parsed_data skills
      const skills: string[] = cv.parsed_data?.skills || [];

      let jobs: Job[];
      if (skills.length > 0) {
        jobs = await query<Job>(
          `SELECT j.id, j.title, j.location, j.type, j.experience_level,
                  j.salary_min, j.salary_max, j.tags, j.is_hot, j.source, j.source_site,
                  c.name as company_name, c.logo_url as company_logo,
                  (
                    SELECT COUNT(*) FROM unnest(j.tags) t
                    WHERE LOWER(t) = ANY($1::text[])
                  )::float / GREATEST(array_length(j.tags, 1), 1) as match_score
           FROM jobs j
           JOIN companies c ON j.company_id = c.id
           WHERE ${openJobSql()}
           ORDER BY match_score DESC, j.is_hot DESC, j.created_at DESC
           LIMIT $2`,
          [skills.map((s) => s.toLowerCase()), limit]
        );
      } else {
        // No skills yet — return featured jobs
        jobs = await query<Job>(
          `SELECT j.id, j.title, j.location, j.type, j.experience_level,
                  j.salary_min, j.salary_max, j.tags, j.is_hot, j.source, j.source_site,
                  c.name as company_name, c.logo_url as company_logo
           FROM jobs j
           JOIN companies c ON j.company_id = c.id
           WHERE ${openJobSql()}
           ORDER BY j.is_hot DESC, j.created_at DESC
           LIMIT $1`,
          [limit]
        );
      }

      return reply.send({
        success: true,
        data: jobs,
        meta: {
          model: 'keyword_v1',
          fromCache: false,
          note: cv.status !== 'parsed'
            ? 'CV đang được xử lý. Gợi ý sẽ chính xác hơn sau khi phân tích xong.'
            : undefined,
        },
      });
    }
  );
}
