// src/db/seed.ts
// Seed sample data for development

import { pool } from './pool';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

async function seed() {
  const client = await pool.connect();
  console.log('[Seed] Seeding development data...\n');

  try {
    await client.query('BEGIN');

    // --- Companies ---
    const companyIds = [uuidv4(), uuidv4(), uuidv4(), uuidv4(), uuidv4()];
    const companies = [
      { id: companyIds[0], name: 'VNG Corporation', industry: 'Technology', location: 'TP. Hồ Chí Minh', size: '1000-5000', description: 'Công ty công nghệ hàng đầu Việt Nam' },
      { id: companyIds[1], name: 'FPT Software', industry: 'Technology', location: 'Hà Nội', size: '5000+', description: 'Outsourcing phần mềm toàn cầu' },
      { id: companyIds[2], name: 'Tiki', industry: 'E-commerce', location: 'TP. Hồ Chí Minh', size: '1000-5000', description: 'Sàn thương mại điện tử hàng đầu VN' },
      { id: companyIds[3], name: 'MoMo', industry: 'Fintech', location: 'TP. Hồ Chí Minh', size: '500-1000', description: 'Ví điện tử số 1 Việt Nam' },
      { id: companyIds[4], name: 'Grab Vietnam', industry: 'Technology', location: 'TP. Hồ Chí Minh', size: '500-1000', description: 'Siêu ứng dụng đa dịch vụ' },
    ];

    for (const c of companies) {
      await client.query(
        `INSERT INTO companies (id, name, industry, location, size, description) 
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
        [c.id, c.name, c.industry, c.location, c.size, c.description]
      );
    }
    console.log(`  ✅ Seeded ${companies.length} companies`);

    // --- Jobs ---
    const jobsData = [
      { company: companyIds[0], title: 'Senior Backend Engineer', type: 'full-time', level: 'senior', location: 'TP. HCM', salMin: 50000000, salMax: 80000000, tags: ['Node.js', 'Go', 'PostgreSQL', 'Redis', 'Docker'], isHot: true },
      { company: companyIds[0], title: 'React Developer', type: 'full-time', level: 'mid', location: 'TP. HCM', salMin: 25000000, salMax: 45000000, tags: ['React', 'TypeScript', 'TailwindCSS', 'Next.js'], isHot: false },
      { company: companyIds[1], title: 'Java Spring Boot Developer', type: 'full-time', level: 'mid', location: 'Hà Nội', salMin: 20000000, salMax: 35000000, tags: ['Java', 'Spring Boot', 'Microservices', 'AWS'], isHot: true },
      { company: companyIds[1], title: 'DevOps Engineer', type: 'full-time', level: 'senior', location: 'Hà Nội', salMin: 40000000, salMax: 65000000, tags: ['Kubernetes', 'Docker', 'CI/CD', 'Terraform', 'AWS'], isHot: false },
      { company: companyIds[2], title: 'Data Engineer', type: 'full-time', level: 'mid', location: 'TP. HCM', salMin: 30000000, salMax: 50000000, tags: ['Python', 'Apache Spark', 'Kafka', 'BigQuery', 'dbt'], isHot: true },
      { company: companyIds[2], title: 'Mobile Developer (Flutter)', type: 'full-time', level: 'junior', location: 'TP. HCM', salMin: 15000000, salMax: 25000000, tags: ['Flutter', 'Dart', 'Firebase', 'REST API'], isHot: false },
      { company: companyIds[3], title: 'Machine Learning Engineer', type: 'full-time', level: 'senior', location: 'TP. HCM', salMin: 50000000, salMax: 90000000, tags: ['Python', 'PyTorch', 'TensorFlow', 'MLOps', 'NLP'], isHot: true },
      { company: companyIds[3], title: 'Product Manager', type: 'full-time', level: 'mid', location: 'TP. HCM', salMin: 35000000, salMax: 60000000, tags: ['Product Strategy', 'Agile', 'SQL', 'Figma'], isHot: false },
      { company: companyIds[4], title: 'iOS Developer (Swift)', type: 'full-time', level: 'mid', location: 'TP. HCM', salMin: 25000000, salMax: 45000000, tags: ['Swift', 'iOS', 'UIKit', 'SwiftUI', 'Combine'], isHot: false },
      { company: companyIds[4], title: 'AI/ML Research Intern', type: 'internship', level: 'intern', location: 'Remote', salMin: 5000000, salMax: 10000000, tags: ['Python', 'Deep Learning', 'NLP', 'PyTorch', 'Research'], isHot: true },
    ];

    for (const j of jobsData) {
      const description = `Chúng tôi đang tìm kiếm ${j.title} có kinh nghiệm để gia nhập team. Bạn sẽ làm việc trong môi trường năng động, sáng tạo với các công nghệ hiện đại.`;
      const requirements = `- Kinh nghiệm: ${j.level === 'intern' ? '0' : j.level === 'junior' ? '1-2' : j.level === 'mid' ? '2-4' : '4+'} năm\n- Thành thạo: ${j.tags.join(', ')}\n- Kỹ năng tiếng Anh tốt\n- Có khả năng làm việc nhóm`;

      await client.query(
        `INSERT INTO jobs (id, company_id, title, description, requirements, location, salary_min, salary_max, type, experience_level, tags, is_hot, is_new)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) ON CONFLICT DO NOTHING`,
        [uuidv4(), j.company, j.title, description, requirements, j.location, j.salMin, j.salMax, j.type, j.level, j.tags, j.isHot, true]
      );
    }
    console.log(`  ✅ Seeded ${jobsData.length} jobs`);

    // --- Test users ---
    const passwordHash = await bcrypt.hash('Password123!', 12);
    await client.query(
      `INSERT INTO users (id, email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING`,
      [uuidv4(), 'test@example.com', passwordHash, 'Nguyễn Văn Test', 'jobseeker']
    );
    await client.query(
      `INSERT INTO users (id, email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING`,
      [uuidv4(), 'admin@jobsv.com', await bcrypt.hash('Admin@123', 12), 'Admin JobsV', 'admin']
    );
    await client.query(
      `INSERT INTO users (id, email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING`,
      [uuidv4(), 'employer@jobsv.com', await bcrypt.hash('Employer@123', 12), 'HR VNG', 'employer']
    );

    // Gắn công ty VNG (vừa seed) cho tài khoản employer. Chạy lại seed cũng không lỗi:
    // chỉ gán khi employer chưa sở hữu công ty nào (idx_companies_owner chỉ cho phép một công ty/tài khoản).
    await client.query(
      `UPDATE companies SET owner_id = (SELECT id FROM users WHERE email = 'employer@jobsv.com')
       WHERE id = $1
         AND NOT EXISTS (
           SELECT 1 FROM companies WHERE owner_id = (SELECT id FROM users WHERE email = 'employer@jobsv.com')
         )`,
      [companyIds[0]]
    );

    console.log('  ✅ Seeded 3 test users');
    console.log('     📧 test@example.com / Password123!');
    console.log('     📧 admin@jobsv.com / Admin@123');
    console.log('     📧 employer@jobsv.com / Employer@123 (chủ công ty VNG Corporation)');

    await client.query('COMMIT');
    console.log('\n[Seed] ✅ Seeding complete!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[Seed] ❌ Failed:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
