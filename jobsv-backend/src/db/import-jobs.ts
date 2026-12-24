// src/db/import-jobs.ts
// Import tin tuyển dụng từ dataset công khai (CSV hoặc JSON) vào bảng companies + jobs.
//
// Cách dùng:
//   npm run import:jobs -- data/jobs.csv                 # import tối đa 500 tin (lấy mẫu ngẫu nhiên cố định)
//   npm run import:jobs -- data/jobs.csv --limit=300
//   npm run import:jobs -- data/jobs.csv --dry-run       # chỉ in kết quả chuẩn hóa, không ghi DB
//   npm run import:jobs -- data/jobs.csv --no-shuffle    # lấy N dòng đầu thay vì lấy mẫu
//   npm run import:jobs -- data/jobs.csv --map=title:job_name,salary:luong
//   npm run import:jobs -- data/jobs.csv --company="Tên công ty mặc định"
//
// Script tự nhận diện tên cột (tiếng Việt hoặc tiếng Anh, có dấu hoặc không dấu).
// Nếu dataset dùng tên cột lạ, truyền --map=<trường>:<tên cột>.
// Sau khi import, gọi ML service để embed: POST http://localhost:8000/recommend/embed-jobs

import fs from 'node:fs';
import path from 'node:path';

// ─── Tham số dòng lệnh ───────────────────────────────────────────
const args = process.argv.slice(2);
const filePath = args.find((a) => !a.startsWith('--'));
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
const LIMIT = Number(flag('limit') ?? 500);
const DRY_RUN = args.includes('--dry-run');
const SHUFFLE = !args.includes('--no-shuffle');
const USD_RATE = Number(flag('usd-rate') ?? 25000); // tỉ giá quy đổi USD → VND (ước lượng)
const DEFAULT_COMPANY = flag('company') ?? 'Nhà tuyển dụng ẩn danh';

// ─── Đọc file ────────────────────────────────────────────────────
type RawRow = Record<string, string>;

/** Parser CSV theo RFC 4180: hỗ trợ ô có dấu ngoặc kép, dấu phẩy và xuống dòng bên trong. */
function parseCsv(text: string): RawRow[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const src = text.replace(/^﻿/, '');

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);

  const [header, ...body] = rows;
  if (!header) return [];
  return body.map((cells) => Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ''])));
}

function readRows(file: string): RawRow[] {
  const text = fs.readFileSync(file, 'utf8');
  if (path.extname(file).toLowerCase() === '.json') {
    const data = JSON.parse(text);
    const list = Array.isArray(data) ? data : data.data ?? data.jobs ?? [];
    return list.map((o: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v ?? '')]))
    );
  }
  return parseCsv(text);
}

// ─── Nhận diện cột ───────────────────────────────────────────────
/** Bỏ dấu tiếng Việt, viết thường, thay ký tự đặc biệt bằng "_". */
function normalizeKey(s: string): string {
  return s
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'd')
    .toLowerCase().replace(/[^a-z0-9.]+/g, '_').replace(/^_|_$/g, '');
}

/** Dạng không dấu, cách nhau bằng khoảng trắng, dùng để so khớp regex. */
const plain = (...texts: (string | null | undefined)[]) =>
  normalizeKey(texts.filter(Boolean).join(' ')).replace(/_/g, ' ');

const FIELD_CANDIDATES = {
  title: ['title', 'job_title', 'job_name', 'position', 'ten_cong_viec', 'vi_tri', 'chuc_danh', 'name'],
  company: ['company', 'company_name', 'employer', 'ten_cong_ty', 'cong_ty'],
  location: ['location', 'city', 'address', 'work_location', 'dia_diem', 'khu_vuc', 'noi_lam_viec', 'dia_diem_lam_viec'],
  salary: ['salary', 'muc_luong', 'luong', 'salary_range', 'thu_nhap'],
  salaryMin: ['salary_min', 'min_salary', 'luong_toi_thieu'],
  salaryMax: ['salary_max', 'max_salary', 'luong_toi_da'],
  description: ['description', 'job_description', 'jd', 'mo_ta', 'mo_ta_cong_viec'],
  requirements: ['requirements', 'requirement', 'job_requirement', 'job_requirements', 'yeu_cau', 'yeu_cau_ung_vien', 'yeu_cau_cong_viec'],
  benefits: ['benefits', 'benefit', 'quyen_loi', 'phuc_loi', 'quyen_loi_duoc_huong'],
  position: ['position_level', 'level', 'cap_bac', 'job_level', 'chuc_vu'],
  experience: ['experience', 'years_of_experience', 'kinh_nghiem'],
  type: ['type', 'job_type', 'employment_type', 'hinh_thuc', 'hinh_thuc_lam_viec', 'working_type'],
  tags: ['tags', 'skills', 'skill', 'ky_nang', 'keywords', 'tu_khoa'],
  fields: ['job_fields', 'industry', 'industries', 'nganh_nghe', 'linh_vuc', 'category'],
  deadline: ['deadline', 'han_nop', 'han_nop_ho_so', 'expired_date', 'expiry_date'],
} as const;

type Field = keyof typeof FIELD_CANDIDATES;

function detectColumns(headers: string[]): Partial<Record<Field, string>> {
  const byNorm = new Map(headers.map((h) => [normalizeKey(h), h]));
  const mapping: Partial<Record<Field, string>> = {};

  for (const field of Object.keys(FIELD_CANDIDATES) as Field[]) {
    for (const cand of FIELD_CANDIDATES[field]) {
      const hit = byNorm.get(cand);
      if (hit && !Object.values(mapping).includes(hit)) { mapping[field] = hit; break; }
    }
  }

  // Ghi đè bằng --map=title:job_name,salary:luong
  for (const pair of (flag('map') ?? '').split(',').filter(Boolean)) {
    const [field, col] = pair.split(':');
    if (field in FIELD_CANDIDATES && headers.includes(col)) mapping[field as Field] = col;
    else console.warn(`  ⚠️  Bỏ qua --map "${pair}" (sai tên trường hoặc không có cột này)`);
  }
  return mapping;
}

// ─── Chuẩn hóa giá trị ───────────────────────────────────────────
function cleanText(s: string | undefined): string | null {
  if (!s) return null;
  const t = s
    .replace(/<br\s*\/?>|<\/p>|<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return t && !['nan', 'null', 'none', 'n/a'].includes(t.toLowerCase()) ? t : null;
}

/** Viết hoa chữ cái đầu câu: "trưởng phòng kinh doanh" → "Trưởng phòng kinh doanh". */
const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase('vi') + s.slice(1);

/** Viết hoa mỗi từ: "hồ chí minh" → "Hồ Chí Minh". */
const titleCase = (s: string) => s.replace(/(^|[\s,(-])(\p{L})/gu, (_, sep, ch) => sep + ch.toLocaleUpperCase('vi'));

/** Tách danh sách "a, b, c" / "a|b" / "['a', 'b']", bỏ ngoặc thừa, bỏ trùng. */
function splitList(raw: string | undefined | null, maxLen = 50): string[] {
  const text = cleanText(raw ?? undefined);
  if (!text) return [];
  const seen = new Set<string>();
  return text
    .replace(/^\s*\[|\]\s*$/g, '')
    .split(/[,;|\n]/)
    .map((t) => t.trim().replace(/^['"]|['"]$/g, '').replace(/[()]/g, '').replace(/\s+/g, ' ').trim())
    .filter((t) => {
      const k = t.toLowerCase();
      if (!t || t.length > maxLen || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

/** Đổi chuỗi số ("1,500" / "1.500" / "1.5" / "12,5") thành number. */
function toNumber(raw: string): number {
  // Dấu phân cách theo sau bởi đúng 3 chữ số → phân cách hàng nghìn
  if (/^\d{1,3}([.,]\d{3})+$/.test(raw)) return Number(raw.replace(/[.,]/g, ''));
  return Number(raw.replace(',', '.'));
}

const MAX_SALARY = 2_000_000_000; // giới hạn kiểu INTEGER của cột salary_*

/** Cột lương dạng số: dưới 1000 coi là đơn vị triệu VND (như dataset "15.0" = 15 triệu). */
function numericSalary(raw: string | undefined): number | null {
  const n = toNumber((raw ?? '').trim());
  if (!Number.isFinite(n) || n <= 0) return null;
  const vnd = Math.round(n < 1000 ? n * 1_000_000 : n);
  return vnd <= MAX_SALARY ? vnd : null;
}

/** "15 - 20 triệu", "Lên đến 1,500 USD", "Từ 10tr", "Thỏa thuận" → { min, max } theo VND. */
export function parseSalary(raw: string | undefined): { min: number | null; max: number | null } {
  const none = { min: null, max: null };
  const s = plain(raw);
  if (!s || /thoa thuan|canh tranh|negotiable|competitive|deal/.test(s)) return none;

  const nums = (raw ?? '').match(/\d+(?:[.,]\d+)*/g)?.map(toNumber).filter((n) => n > 0) ?? [];
  if (nums.length === 0) return none;

  const isUsd = /usd/.test(s) || (raw ?? '').includes('$');
  const isMillion = /trieu|\btr\b|\d\s*tr|million|\bm\b/.test(s);
  const toVnd = (n: number) => {
    if (isUsd) return Math.round(n * USD_RATE);
    if (isMillion || n < 1000) return Math.round(n * 1_000_000); // "10 - 15" thường là triệu
    return Math.round(n);
  };

  const values = nums.slice(0, 2).map(toVnd);
  if (values.some((v) => v > MAX_SALARY)) return none;

  if (values.length === 2) return { min: Math.min(...values), max: Math.max(...values) };
  if (/len den|toi da|up to|duoi/.test(s)) return { min: null, max: values[0] };
  return { min: values[0], max: null }; // "Từ X", "Trên X" hoặc một con số
}

type Level = 'intern' | 'junior' | 'mid' | 'senior' | 'lead' | 'manager';

/** Cấp bậc từ chức vụ ("trưởng nhóm , giám sát", "quản lý", "thực tập sinh"...). */
function levelFromPosition(s: string): Level | null {
  if (/thuc tap|intern|sinh vien/.test(s)) return 'intern';
  // Kiểm tra "quản lý nhóm" / "giám sát" trước để không bị nhận nhầm thành manager
  if (/truong nhom|quan ly nhom|giam sat|team lead|leader|\blead\b|supervisor/.test(s)) return 'lead';
  if (/giam doc|director|truong phong|pho phong|quan ly|manager|head of/.test(s)) return 'manager';
  if (/senior|\bsr\b|chuyen gia|expert/.test(s)) return 'senior';
  if (/junior|fresher|moi tot nghiep/.test(s)) return 'junior';
  return null;
}

/** Cấp bậc từ số năm kinh nghiệm ("1 - 2 năm", "trên 0.5 năm", "dưới 5 năm", "không yêu cầu"). */
function levelFromExperience(s: string): Level | null {
  if (/khong yeu cau|chua co|duoi 1 nam|no experience/.test(s)) return 'junior';
  const m = s.match(/(\d+(?:\.\d+)?)\s*(?:\+|-|nam|year)/);
  if (!m) return null;
  let years = Number(m[1]);
  if (/duoi|len den|toi da|up to/.test(s)) years /= 2; // "dưới 5 năm" → khoảng giữa
  if (years <= 1) return 'junior';
  if (years <= 3) return 'mid';
  return 'senior';
}

export function parseLevel(position?: string, experience?: string, title?: string): Level | null {
  const p = plain(position);
  const e = plain(experience);
  const t = plain(title);
  return (
    levelFromPosition(p) ??
    levelFromExperience(e) ??
    levelFromPosition(t) ??
    (/nhan vien|chuyen vien|staff|executive|specialist/.test(p) ? 'mid' : null)
  );
}

type JobType = 'full-time' | 'part-time' | 'remote' | 'contract' | 'internship';

export function parseType(rawType?: string, title?: string): JobType {
  const s = plain(rawType);
  const t = plain(title);
  if (/thuc tap|internship|intern/.test(`${s} ${t}`)) return 'internship';
  if (/remote|tu xa|lam viec online/.test(`${s} ${t}`)) return 'remote';
  // "full-time , part-time" hoặc "toàn thời gian tạm thời" vẫn là toàn thời gian
  if (/full time|fulltime|toan thoi gian|chinh thuc/.test(s)) return 'full-time';
  if (/ban thoi gian|part time|parttime/.test(`${s} ${t}`)) return 'part-time';
  if (/hop dong|contract|freelance|thoi vu|cong tac vien/.test(`${s} ${t}`)) return 'contract';
  return 'full-time';
}

/**
 * Kỹ năng phổ biến, dò trong tiêu đề/mô tả để bổ sung tag cho gợi ý theo từ khóa.
 * Mỗi mục: [tên chuẩn, ...cách viết khác].
 */
const SKILL_DICTIONARY: string[][] = [
  ['JavaScript', 'javascript', 'js'], ['TypeScript'], ['React', 'reactjs', 'react.js'],
  ['Vue', 'vuejs', 'vue.js'], ['Angular', 'angularjs'], ['Next.js', 'nextjs'], ['Node.js', 'nodejs', 'node'],
  ['Express', 'expressjs'], ['NestJS', 'nest.js'], ['HTML', 'html5'], ['CSS', 'css3'], ['TailwindCSS', 'tailwind'],
  ['PHP'], ['Laravel'], ['Java'], ['Spring Boot', 'spring'], ['Kotlin'], ['Swift'], ['Flutter'],
  ['React Native'], ['Android'], ['iOS'], ['Python'], ['Django'], ['FastAPI'], ['Golang'],
  ['C#'], ['.NET', 'dotnet', 'asp.net'], ['C++'], ['Ruby'], ['SQL'], ['MySQL'], ['PostgreSQL', 'postgres'],
  ['MongoDB'], ['Redis'], ['Elasticsearch'], ['Kafka'], ['Docker'], ['Kubernetes', 'k8s'], ['AWS'],
  ['Azure'], ['GCP'], ['Linux'], ['Git'], ['CI/CD'], ['Terraform'], ['Microservices'], ['REST API', 'restful'],
  ['GraphQL'], ['Machine Learning'], ['Deep Learning'], ['NLP'], ['PyTorch'], ['TensorFlow'],
  ['Data Analysis', 'data analyst', 'phân tích dữ liệu'], ['Power BI'], ['Tableau'], ['Excel'], ['Figma'],
  ['Photoshop'], ['Illustrator'], ['UI/UX', 'ui ux'], ['Tester', 'kiểm thử'], ['Selenium'], ['Agile'],
  ['Scrum'], ['SEO'], ['Marketing'], ['Digital Marketing'], ['Content', 'content creator'], ['Sales'],
  ['Kế toán', 'accountant'], ['Kiểm toán', 'auditor'], ['Tiếng Anh', 'english'], ['Tiếng Nhật', 'japanese'],
  ['Tiếng Trung', 'chinese'], ['Tiếng Hàn', 'korean'], ['Chăm sóc khách hàng', 'cskh', 'customer service'],
  ['Nhân sự', 'hr'], ['Logistics'], ['Xuất nhập khẩu'], ['AutoCAD'], ['SolidWorks'], ['QA'], ['QC'], ['ISO'],
  ['Bất động sản', 'bđs'], ['Kinh doanh'],
];

function escapeRegex(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

const SKILL_PATTERNS = SKILL_DICTIONARY.map(([skill, ...aliases]) => ({
  skill,
  re: new RegExp(
    `(^|[^\\p{L}\\d])(${[skill, ...aliases].map(escapeRegex).join('|')})(?=$|[^\\p{L}\\d])`, 'iu'
  ),
}));

/** Tag = kỹ năng chuẩn dò được (để khớp với kỹ năng trong CV) + tag gốc của dataset, tối đa 10. */
export function parseTags(rawTags: string | undefined, ...texts: (string | null | undefined)[]): string[] {
  const haystack = [rawTags, ...texts].filter(Boolean).join('\n');
  const known = SKILL_PATTERNS.filter(({ re }) => re.test(haystack)).map(({ skill }) => skill);
  const fromData = splitList(rawTags, 40).map(capitalize);

  const seen = new Set<string>();
  return [...known, ...fromData]
    .filter((t) => {
      const k = t.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 10);
}

export function parseDeadline(raw: string | undefined): string | null {
  const s = (raw ?? '').trim();
  let m = s.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

// ─── Chuẩn hóa một dòng ──────────────────────────────────────────
interface NormalizedJob {
  title: string;
  company: string;
  location: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  description: string | null;
  requirements: string | null;
  benefits: string | null;
  type: JobType;
  level: Level | null;
  tags: string[];
  deadline: string | null;
}

function normalizeRow(row: RawRow, map: Partial<Record<Field, string>>): NormalizedJob | null {
  const get = (f: Field) => (map[f] ? row[map[f]!] : undefined);
  const rawTitle = cleanText(get('title'));
  if (!rawTitle) return null;
  const title = capitalize(rawTitle);

  const position = cleanText(get('position'));
  const experience = cleanText(get('experience'));
  const fields = splitList(get('fields'));
  const dataTags = splitList(get('tags'), 40);

  // Lương: ưu tiên cột số salary_min/salary_max, nếu không có thì đọc chuỗi "15 tr - 20 tr"
  let salaryMin = numericSalary(get('salaryMin'));
  let salaryMax = numericSalary(get('salaryMax'));
  if (salaryMin === null && salaryMax === null) ({ min: salaryMin, max: salaryMax } = parseSalary(get('salary')));
  if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) [salaryMin, salaryMax] = [salaryMax, salaryMin];

  // Dataset không có mô tả/yêu cầu → ghép từ các cột có sẵn để trang chi tiết và embedding có nội dung
  let description = cleanText(get('description'));
  if (!description) {
    description = fields.length
      ? `Tuyển dụng vị trí ${rawTitle}, thuộc lĩnh vực: ${fields.join(', ')}.`
      : `Tuyển dụng vị trí ${rawTitle}.`;
  }
  let requirements = cleanText(get('requirements'));
  if (!requirements) {
    const lines = [
      experience && `- Kinh nghiệm: ${experience}`,
      position && `- Cấp bậc: ${position}`,
      dataTags.length > 0 && `- Từ khóa liên quan: ${dataTags.slice(0, 8).join(', ')}`,
    ].filter(Boolean);
    requirements = lines.length ? lines.join('\n') : null;
  }

  const location = cleanText(get('location'));

  return {
    title: title.slice(0, 255),
    company: (cleanText(get('company')) ?? DEFAULT_COMPANY).slice(0, 255),
    location: location ? titleCase(location).slice(0, 255) : null,
    salaryMin,
    salaryMax,
    description,
    requirements,
    benefits: cleanText(get('benefits')),
    type: parseType(get('type'), rawTitle),
    level: parseLevel(position ?? undefined, experience ?? undefined, rawTitle),
    tags: parseTags(get('tags'), rawTitle, fields.join(', '), cleanText(get('requirements')), cleanText(get('description'))),
    deadline: parseDeadline(get('deadline')),
  };
}

/** Xáo trộn có seed cố định để mỗi lần chạy lấy cùng một mẫu. */
function seededShuffle<T>(items: T[], seed = 42): T[] {
  const a = [...items];
  let s = seed;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const dedupKey = (j: NormalizedJob) => `${j.company}|${j.title}|${j.location ?? ''}`.toLowerCase();

// ─── Ghi vào DB ──────────────────────────────────────────────────
async function importJobs(jobs: NormalizedJob[]) {
  const { pool } = await import('./pool');
  const client = await pool.connect();
  const companyCache = new Map<string, string>();
  let inserted = 0;
  let skipped = 0;

  try {
    await client.query('BEGIN');

    for (const j of jobs) {
      const key = j.company.toLowerCase();
      let companyId = companyCache.get(key);
      if (!companyId) {
        const found = await client.query<{ id: string }>(
          'SELECT id FROM companies WHERE LOWER(name) = $1 LIMIT 1', [key]
        );
        companyId = found.rows[0]?.id ?? (await client.query<{ id: string }>(
          'INSERT INTO companies (name, location) VALUES ($1, $2) RETURNING id', [j.company, j.location]
        )).rows[0].id;
        companyCache.set(key, companyId);
      }

      // Bỏ qua tin đã có trong DB (cùng công ty + tiêu đề + địa điểm) để chạy lại không bị nhân đôi
      const dup = await client.query(
        `SELECT 1 FROM jobs WHERE company_id = $1 AND LOWER(title) = LOWER($2)
           AND COALESCE(LOWER(location), '') = COALESCE(LOWER($3), '') LIMIT 1`,
        [companyId, j.title, j.location]
      );
      if (dup.rowCount) { skipped++; continue; }

      await client.query(
        `INSERT INTO jobs (company_id, title, description, requirements, benefits, location,
                           salary_min, salary_max, type, experience_level, tags, deadline, is_hot, is_new, source)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, FALSE, TRUE, 'dataset')`,
        [companyId, j.title, j.description, j.requirements, j.benefits, j.location,
         j.salaryMin, j.salaryMax, j.type, j.level, j.tags, j.deadline]
      );
      inserted++;
    }

    await client.query('COMMIT');
    console.log(`\n[Import] ✅ Đã thêm ${inserted} tin, bỏ qua ${skipped} tin đã có, ${companyCache.size} công ty.`);
    console.log('[Import] 👉 Tiếp theo: POST http://localhost:8000/recommend/embed-jobs để tạo embedding.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[Import] ❌ Thất bại, đã rollback:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

// ─── Main ────────────────────────────────────────────────────────
async function main() {
  if (!filePath || !fs.existsSync(filePath)) {
    console.error('Cách dùng: npm run import:jobs -- <file.csv|file.json> [--limit=500] [--dry-run] [--no-shuffle] [--map=title:cot_a]');
    process.exit(1);
  }

  const rows = readRows(filePath);
  console.log(`[Import] Đọc ${rows.length} dòng từ ${filePath}`);
  if (rows.length === 0) return;

  const mapping = detectColumns(Object.keys(rows[0]));
  console.log('[Import] Cột nhận diện được:');
  for (const f of Object.keys(FIELD_CANDIDATES) as Field[]) {
    console.log(`  ${f.padEnd(13)} ← ${mapping[f] ?? '(không có)'}`);
  }
  if (!mapping.title) {
    console.error('[Import] ❌ Không tìm thấy cột tiêu đề. Dùng --map=title:<tên cột>.');
    process.exit(1);
  }
  if (!mapping.company) console.log(`[Import] ⚠️  Không có cột công ty → dùng "${DEFAULT_COMPANY}" (đổi bằng --company=...)`);

  const ordered = SHUFFLE && rows.length > LIMIT ? seededShuffle(rows) : rows;
  const seen = new Set<string>();
  const jobs: NormalizedJob[] = [];
  for (const row of ordered) {
    const job = normalizeRow(row, mapping);
    if (!job || seen.has(dedupKey(job))) continue;
    seen.add(dedupKey(job));
    jobs.push(job);
    if (jobs.length >= LIMIT) break;
  }
  console.log(`[Import] Chọn ${jobs.length} tin hợp lệ, không trùng (giới hạn ${LIMIT}${ordered !== rows ? ', lấy mẫu ngẫu nhiên' : ''})`);

  if (DRY_RUN) {
    const count = <K extends keyof NormalizedJob>(k: K) =>
      Object.entries(jobs.reduce<Record<string, number>>((acc, j) => {
        const v = String(j[k]); acc[v] = (acc[v] ?? 0) + 1; return acc;
      }, {})).sort((a, b) => b[1] - a[1]).map(([v, n]) => `${v}: ${n}`).join(', ');
    console.log(`\n  type:  ${count('type')}`);
    console.log(`  level: ${count('level')}`);
    console.log(`  Có lương: ${jobs.filter((j) => j.salaryMin || j.salaryMax).length}/${jobs.length}`);
    console.log(`  Có tag:   ${jobs.filter((j) => j.tags.length).length}/${jobs.length}`);
    console.log(`  Lương phổ biến: ${Object.entries(jobs.reduce<Record<string, number>>((acc, j) => {
      const k = `${(j.salaryMin ?? 0) / 1e6}-${(j.salaryMax ?? 0) / 1e6}tr`; acc[k] = (acc[k] ?? 0) + 1; return acc;
    }, {})).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `${k}: ${n}`).join(', ')}`);
    const it = jobs.find((j) => /react|node|java|python/i.test(j.title));
    if (it) { console.log('\n[Import] Ví dụ tin IT:'); console.dir(it, { depth: null }); }
    console.log('\n[Import] --dry-run: 3 tin đầu sau khi chuẩn hóa:');
    console.dir(jobs.slice(0, 3), { depth: null });
    return;
  }
  await importJobs(jobs);
}

main();
