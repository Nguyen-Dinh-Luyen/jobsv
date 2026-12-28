// src/db/jobFilters.ts
// Điều kiện SQL dùng chung cho các truy vấn phía người tìm việc

/**
 * Tin còn mở: chưa bị gỡ và chưa quá hạn nộp (tính theo ngày ở Việt Nam,
 * vẫn còn hiện trong ngày hạn nộp). Tin không ghi hạn thì luôn còn mở.
 */
export const openJobSql = (alias = 'j') =>
  `${alias}.is_active = TRUE AND (${alias}.deadline IS NULL OR ${alias}.deadline >= (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)`;

/** Tin đã quá hạn nộp (cùng cách tính ngày với openJobSql) */
export const expiredJobSql = (alias = 'j') =>
  `(${alias}.deadline IS NOT NULL AND ${alias}.deadline < (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)`;
