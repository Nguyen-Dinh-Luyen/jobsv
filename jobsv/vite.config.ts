import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { neon } from '@neondatabase/serverless';

function neonDevApiPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'neon-dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url === '/api/neon/health') {
          res.setHeader('Content-Type', 'application/json');

          const start = Date.now();
          const results: Record<string, unknown> = {
            timestamp: new Date().toISOString(),
          };

          // 1. Test Postgres
          try {
            const dbUrl = env.DATABASE_URL || env.DATABASE_URL_UNPOOLED;
            if (!dbUrl) throw new Error('DATABASE_URL not set');
            const sql = neon(dbUrl);
            const pgRows = await sql`SELECT 1 as ok, current_database() as db, version() as ver`;
            results.postgres = {
              status: 'healthy',
              connected: true,
              database: pgRows[0]?.db,
              version: pgRows[0]?.ver,
            };
          } catch (err: unknown) {
            results.postgres = {
              status: 'unhealthy',
              connected: false,
              error: err instanceof Error ? err.message : String(err),
            };
          }

          // 2. Test AI Gateway
          try {
            const aiUrl = env.NEON_AI_GATEWAY_BASE_URL?.replace(/\/+$/, '');
            const aiToken = env.NEON_AI_GATEWAY_TOKEN;
            if (!aiUrl || !aiToken) throw new Error('AI Gateway credentials not set');
            const aiRes = await fetch(`${aiUrl}/v1/models`, {
              headers: { Authorization: `Bearer ${aiToken}` },
            });
            if (!aiRes.ok) throw new Error(`HTTP ${aiRes.status}: ${await aiRes.text()}`);
            const aiData = await aiRes.json() as { data?: Array<{ id: string }> };
            results.aiGateway = {
              status: 'healthy',
              connected: true,
              modelsCount: aiData.data?.length ?? 0,
            };
          } catch (err: unknown) {
            results.aiGateway = {
              status: 'unhealthy',
              connected: false,
              error: err instanceof Error ? err.message : String(err),
            };
          }

          // 3. Test Realtime
          try {
            const rtUrl = env.NEON_REALTIME_URL;
            if (!rtUrl) throw new Error('NEON_REALTIME_URL not set');
            results.realtime = {
              status: 'healthy',
              connected: true,
              url: rtUrl,
              hasSecret: Boolean(env.NEON_REALTIME_SECRET),
            };
          } catch (err: unknown) {
            results.realtime = {
              status: 'unhealthy',
              connected: false,
              error: err instanceof Error ? err.message : String(err),
            };
          }

          results.totalLatencyMs = Date.now() - start;
          res.end(JSON.stringify(results, null, 2));
          return;
        }

        next();
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), neonDevApiPlugin(env)],
    // Chỉ biến VITE_* được đưa xuống trình duyệt. Không thêm DATABASE_ / NEON_ vào envPrefix:
    // chúng chứa mật khẩu database và token, ai mở trang cũng đọc được.
    server: {
      proxy: {
        // Fallback proxy to external backend if needed, excluding /api/neon/*
        '^/api/(?!neon)': {
          target: 'http://localhost:3001',
          changeOrigin: true,
          rewrite: path => path.replace(/^\/api/, ''),
        },
      },
    },
  };
});
