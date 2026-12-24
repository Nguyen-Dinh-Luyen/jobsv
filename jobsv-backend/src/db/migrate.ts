// src/db/migrate.ts
// Run this with: npm run migrate

import { pool } from './pool';

const migrations = [
  // Migration 001: Enable pgvector + base tables
  `
  CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
  CREATE EXTENSION IF NOT EXISTS vector;

  CREATE TABLE IF NOT EXISTS users (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email       VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name   VARCHAR(255),
    phone       VARCHAR(50),
    avatar_url  VARCHAR(500),
    role        VARCHAR(50) DEFAULT 'jobseeker' CHECK (role IN ('jobseeker', 'employer', 'admin')),
    is_active   BOOLEAN DEFAULT TRUE,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
  );
  `,

  // Migration 002: Companies
  `
  CREATE TABLE IF NOT EXISTS companies (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name        VARCHAR(255) NOT NULL,
    description TEXT,
    logo_url    VARCHAR(500),
    website     VARCHAR(500),
    location    VARCHAR(255),
    industry    VARCHAR(255),
    size        VARCHAR(100),
    founded_year INTEGER,
    created_at  TIMESTAMPTZ DEFAULT NOW()
  );
  `,

  // Migration 003: Jobs
  `
  CREATE TABLE IF NOT EXISTS jobs (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id  UUID REFERENCES companies(id) ON DELETE CASCADE,
    title       VARCHAR(255) NOT NULL,
    description TEXT,
    requirements TEXT,
    benefits    TEXT,
    location    VARCHAR(255),
    salary_min  INTEGER,
    salary_max  INTEGER,
    salary_currency VARCHAR(10) DEFAULT 'VND',
    type        VARCHAR(50) CHECK (type IN ('full-time', 'part-time', 'remote', 'contract', 'internship')),
    experience_level VARCHAR(50) CHECK (experience_level IN ('intern', 'junior', 'mid', 'senior', 'lead', 'manager')),
    tags        TEXT[] DEFAULT '{}',
    is_hot      BOOLEAN DEFAULT FALSE,
    is_new      BOOLEAN DEFAULT TRUE,
    is_active   BOOLEAN DEFAULT TRUE,
    deadline    DATE,
    embedding   vector(768),
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
  );

  ALTER TABLE jobs ADD COLUMN IF NOT EXISTS embedding vector(768);

  CREATE INDEX IF NOT EXISTS idx_jobs_company ON jobs(company_id);
  CREATE INDEX IF NOT EXISTS idx_jobs_active ON jobs(is_active);
  CREATE INDEX IF NOT EXISTS idx_jobs_type ON jobs(type);
  CREATE INDEX IF NOT EXISTS idx_jobs_tags ON jobs USING GIN(tags);
  `,

  // Migration 004: CVs
  `
  CREATE TABLE IF NOT EXISTS cvs (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID REFERENCES users(id) ON DELETE CASCADE,
    file_name   VARCHAR(255) NOT NULL,
    file_url    VARCHAR(500) NOT NULL,
    file_type   VARCHAR(50),
    file_size   INTEGER,
    raw_text    TEXT,
    parsed_data JSONB DEFAULT '{}',
    embedding   vector(768),
    is_primary  BOOLEAN DEFAULT FALSE,
    status      VARCHAR(50) DEFAULT 'uploaded' CHECK (status IN ('uploaded', 'parsing', 'parsed', 'error')),
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
  );

  ALTER TABLE cvs ADD COLUMN IF NOT EXISTS embedding vector(768);

  CREATE INDEX IF NOT EXISTS idx_cvs_user ON cvs(user_id);
  `,

  // Migration 005: Job Applications
  `
  CREATE TABLE IF NOT EXISTS applications (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID REFERENCES users(id) ON DELETE CASCADE,
    job_id      UUID REFERENCES jobs(id) ON DELETE CASCADE,
    cv_id       UUID REFERENCES cvs(id),
    cover_letter TEXT,
    status      VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'reviewing', 'interview', 'offer', 'rejected', 'withdrawn')),
    applied_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, job_id)
  );

  CREATE INDEX IF NOT EXISTS idx_applications_user ON applications(user_id);
  CREATE INDEX IF NOT EXISTS idx_applications_job ON applications(job_id);
  `,

  // Migration 006: Recommendations cache
  `
  CREATE TABLE IF NOT EXISTS recommendations (
    id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    cv_id         UUID REFERENCES cvs(id) ON DELETE CASCADE,
    job_id        UUID REFERENCES jobs(id) ON DELETE CASCADE,
    score         FLOAT NOT NULL CHECK (score >= 0 AND score <= 1),
    model_version VARCHAR(50) DEFAULT 'cosine_v1',
    reasoning     JSONB DEFAULT '{}',
    created_at    TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(cv_id, job_id)
  );

  CREATE INDEX IF NOT EXISTS idx_recs_cv ON recommendations(cv_id);
  CREATE INDEX IF NOT EXISTS idx_recs_score ON recommendations(score DESC);
  `,

  // Migration 007: Saved jobs (bookmarks)
  `
  CREATE TABLE IF NOT EXISTS saved_jobs (
    id      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    job_id  UUID REFERENCES jobs(id) ON DELETE CASCADE,
    saved_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, job_id)
  );
  `,

  // Migration 008: Vector index (after pgvector is set up)
  `
  CREATE INDEX IF NOT EXISTS idx_jobs_embedding
    ON jobs USING ivfflat (embedding vector_cosine_ops)
    WITH (lists = 100);

  CREATE INDEX IF NOT EXISTS idx_cvs_embedding
    ON cvs USING ivfflat (embedding vector_cosine_ops)
    WITH (lists = 100);
  `,

  // Migration 009: cvs.file_type lưu MIME type — MIME của DOCX dài 71 ký tự, vượt VARCHAR(50)
  `
  ALTER TABLE cvs ALTER COLUMN file_type TYPE VARCHAR(255);
  `,

  // Migration 010: jobs.source — phân biệt tin do nhà tuyển dụng đăng ('employer')
  // với tin tham khảo nhập từ dataset công khai ('dataset', không nhận ứng tuyển)
  `
  ALTER TABLE jobs ADD COLUMN IF NOT EXISTS source VARCHAR(20) NOT NULL DEFAULT 'employer'
    CHECK (source IN ('employer', 'dataset'));

  UPDATE jobs SET source = 'dataset'
   WHERE company_id IN (SELECT id FROM companies WHERE name = 'Nhà tuyển dụng ẩn danh');
  `,

  // Migration 011: companies.owner_id — nhà tuyển dụng sở hữu công ty (mỗi tài khoản một công ty)
  `
  ALTER TABLE companies ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES users(id) ON DELETE SET NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_companies_owner ON companies(owner_id) WHERE owner_id IS NOT NULL;
  `,

  // Migration 012: tin crawl từ trang tuyển dụng ngoài — thêm source 'crawled' cùng các cột nguồn
  // (source_site + external_id duy nhất để crawl lại thì cập nhật chứ không nhân đôi tin)
  `
  ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_source_check;
  ALTER TABLE jobs ADD CONSTRAINT jobs_source_check
    CHECK (source IN ('employer', 'dataset', 'crawled'));

  ALTER TABLE jobs ADD COLUMN IF NOT EXISTS source_site VARCHAR(30);
  ALTER TABLE jobs ADD COLUMN IF NOT EXISTS source_url  VARCHAR(1000);
  ALTER TABLE jobs ADD COLUMN IF NOT EXISTS external_id VARCHAR(100);
  ALTER TABLE jobs ADD COLUMN IF NOT EXISTS crawled_at TIMESTAMPTZ;

  CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_source_external ON jobs(source_site, external_id);
  CREATE INDEX IF NOT EXISTS idx_jobs_source ON jobs(source);
  `,

  // Migration 013: sở thích tìm việc của người dùng (địa điểm, lương, ngành) cùng trọng số từng tiêu chí.
  // ML service đọc bảng này (dùng chung DB) để xếp hạng lại gợi ý theo CV. Trọng số 0–100, không cần tổng bằng 100.
  `
  CREATE TABLE IF NOT EXISTS user_preferences (
    user_id       UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    locations     TEXT[] NOT NULL DEFAULT '{}',
    industries    TEXT[] NOT NULL DEFAULT '{}',
    salary_min    INTEGER,
    w_content     SMALLINT NOT NULL DEFAULT 60 CHECK (w_content BETWEEN 0 AND 100),
    w_location    SMALLINT NOT NULL DEFAULT 15 CHECK (w_location BETWEEN 0 AND 100),
    w_salary      SMALLINT NOT NULL DEFAULT 15 CHECK (w_salary BETWEEN 0 AND 100),
    w_industry    SMALLINT NOT NULL DEFAULT 10 CHECK (w_industry BETWEEN 0 AND 100),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  `,
];

async function runMigrations() {
  const client = await pool.connect();
  console.log('[Migrate] Starting database migrations...\n');

  try {
    await client.query('BEGIN');

    // Create migrations table to track what's been run
    await client.query(`
      CREATE TABLE IF NOT EXISTS _migrations (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) UNIQUE NOT NULL,
        run_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    for (let i = 0; i < migrations.length; i++) {
      const name = `migration_${String(i + 1).padStart(3, '0')}`;

      const existing = await client.query(
        'SELECT id FROM _migrations WHERE name = $1',
        [name]
      );

      if (existing.rows.length > 0) {
        console.log(`  ⏭️  ${name} — already run, skipping`);
        continue;
      }

      try {
        await client.query(migrations[i]);
        await client.query('INSERT INTO _migrations (name) VALUES ($1)', [name]);
        console.log(`  ✅ ${name} — done`);
      } catch (err) {
        console.error(`  ❌ ${name} — FAILED:`, err);
        throw err;
      }
    }

    await client.query('COMMIT');
    console.log('\n[Migrate] ✅ All migrations completed!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[Migrate] ❌ Migration failed, rolling back:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigrations();
