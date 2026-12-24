import { neon } from '@neondatabase/serverless';

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!connectionString) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const sql = neon(connectionString);

async function main() {
  console.log('Running migrations on Neon Postgres...');
  
  await sql`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`;
  await sql`CREATE EXTENSION IF NOT EXISTS vector;`;

  await sql`
    CREATE TABLE IF NOT EXISTS companies (
      id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      name VARCHAR(255) NOT NULL,
      description TEXT,
      logo_url VARCHAR(500),
      website VARCHAR(500),
      location VARCHAR(255),
      industry VARCHAR(255),
      size VARCHAR(100),
      founded_year INTEGER,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `;

  // Đồng bộ với migration 011 của backend. Neon không có bảng users nên không đặt khóa ngoại.
  await sql`ALTER TABLE companies ADD COLUMN IF NOT EXISTS owner_id UUID;`;

  await sql`
    CREATE TABLE IF NOT EXISTS jobs (
      id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      requirements TEXT,
      benefits TEXT,
      location VARCHAR(255),
      salary_min INTEGER,
      salary_max INTEGER,
      salary_currency VARCHAR(10) DEFAULT 'VND',
      type VARCHAR(50) DEFAULT 'full-time',
      experience_level VARCHAR(50) DEFAULT 'junior',
      tags TEXT[] DEFAULT '{}',
      is_hot BOOLEAN DEFAULT FALSE,
      is_new BOOLEAN DEFAULT TRUE,
      is_active BOOLEAN DEFAULT TRUE,
      deadline DATE,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `;

  console.log('Tables created successfully.');

  // Check if companies exist
  const existingCompanies = await sql`SELECT count(*)::int as count FROM companies`;
  if (existingCompanies[0].count === 0) {
    console.log('Seeding initial company and jobs...');
    const insertedCompany = await sql`
      INSERT INTO companies (name, description, logo_url, website, location, industry, size, founded_year)
      VALUES (
        'FPT Software',
        'Leading software company in Vietnam',
        '🏢',
        'https://fptsoftware.com',
        'Hà Nội',
        'Công nghệ thông tin',
        '10,000+',
        1999
      )
      RETURNING id;
    `;

    const companyId = insertedCompany[0].id;
    await sql`
      INSERT INTO jobs (company_id, title, description, requirements, benefits, location, salary_min, salary_max, type, experience_level, tags, is_hot, is_new)
      VALUES 
        (${companyId}, 'Thực tập sinh Lập trình Frontend (React)', 'Phát triển giao diện người dùng bằng React', 'Biết HTML/CSS/JS, React cơ bản', 'Trợ cấp hàng tháng, cơ hội lên chính thức', 'Hà Nội', 2000000, 4000000, 'internship', 'intern', ARRAY['React', 'TypeScript', 'CSS', 'Git'], true, true),
        (${companyId}, 'Kỹ sư Fullstack (Node.js & React)', 'Xây dựng hệ thống web quy mô lớn', 'Có kinh nghiệm Node.js, React, PostgreSQL', 'Lương thưởng cạnh tranh, bảo hiểm cao cấp', 'Hà Nội', 15000000, 30000000, 'full-time', 'mid', ARRAY['Node.js', 'React', 'PostgreSQL', 'Neon'], true, true);
    `;
    console.log('Seed data inserted.');
  }

  const jobsCount = await sql`SELECT count(*)::int as count FROM jobs`;
  console.log(`Neon database ready. Total jobs: ${jobsCount[0].count}`);
}

main().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
