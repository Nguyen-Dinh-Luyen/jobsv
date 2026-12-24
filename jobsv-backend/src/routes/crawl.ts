// src/routes/crawl.ts
// Kích hoạt crawl tin tuyển dụng từ trang ngoài (chỉ admin)

import { FastifyInstance } from 'fastify';
import { authenticate, requireRole } from '../middleware/auth';
import { crawlSite, CRAWL_SITES, type CrawlSite } from '../services/crawler';

let running = false; // chỉ cho một lượt crawl chạy cùng lúc

export async function crawlRoutes(fastify: FastifyInstance) {
  // POST /admin/crawl — chạy nền, trả về 202 ngay; kết quả ghi vào log của server
  fastify.post<{ Body: { site?: string; query?: string; maxJobs?: number } }>(
    '/crawl',
    { preHandler: [authenticate, requireRole('admin')] },
    async (request, reply) => {
      const { site = 'vietnamworks', query, maxJobs } = request.body ?? {};
      if (!CRAWL_SITES.includes(site as CrawlSite)) {
        return reply.status(400).send({
          success: false,
          error: `Trang chưa được hỗ trợ. Hỗ trợ: ${CRAWL_SITES.join(', ')}`,
        });
      }
      if (running) {
        return reply.status(409).send({ success: false, error: 'Đang có một lượt crawl chạy, vui lòng chờ.' });
      }

      running = true;
      crawlSite(site as CrawlSite, { query, maxJobs })
        .then((r) => fastify.log.info({ crawl: r }, '[Crawl] Hoàn tất'))
        .catch((err) => fastify.log.error(err, '[Crawl] Thất bại'))
        .finally(() => { running = false; });

      return reply.status(202).send({ success: true, data: { message: 'Đã bắt đầu crawl, xem kết quả trong log server.' } });
    }
  );
}
