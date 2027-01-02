// src/db/crawl-jobs.ts
// Crawl tin tuyển dụng từ trang ngoài vào DB.
//
// Cách dùng:
//   npm run crawl:jobs                                  # VietnamWorks, 100 tin mới nhất
//   npm run crawl:jobs -- --query=react --max=200
//   npm run crawl:jobs -- --site=careerviet --query=it   # careerviet | careerlink | timviec365
//   npm run crawl:jobs -- --dry-run                     # chỉ in kết quả chuẩn hóa, không ghi DB
//   npm run crawl:jobs -- --no-embed                    # không gọi ML service để embed
//
// Cần chạy `npm run migrate` trước (migration 012 thêm cột nguồn cho bảng jobs).

import { crawlSite, CRAWL_SITES, type CrawlSite } from '../services/crawler';
import { pool } from './pool';

const args = process.argv.slice(2);
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');

async function main() {
  const site = (flag('site') ?? 'vietnamworks') as CrawlSite;
  if (!CRAWL_SITES.includes(site)) {
    console.error(`Trang chưa được hỗ trợ: "${site}". Hỗ trợ: ${CRAWL_SITES.join(', ')}`);
    process.exitCode = 1;
    return;
  }

  console.log(`[Crawl] Bắt đầu crawl ${site}...`);
  const result = await crawlSite(site, {
    query: flag('query'),
    maxJobs: Number(flag('max') ?? 100),
    delayMs: Number(flag('delay') ?? 1000),
    embed: !args.includes('--no-embed'),
    dryRun: args.includes('--dry-run'),
  });
  console.log(
    `[Crawl] ✅ Lấy ${result.fetched} tin: thêm ${result.inserted}, cập nhật ${result.updated}, ` +
    `ẩn ${result.deactivated} tin hết hạn, embed ${result.embedded}.`
  );
}

main()
  .catch((err) => {
    console.error('[Crawl] ❌ Thất bại:', err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
