// Cấu hình bộ lọc — giá trị phải khớp với tham số mà backend GET /jobs chấp nhận

export interface FilterOption {
  value: string;
  label: string;
}

export const JOB_TYPES: FilterOption[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'Thực tập', label: 'Thực tập' },
  { value: 'Part-time', label: 'Part-time' },
  { value: 'Full-time', label: 'Full-time' },
  { value: 'Freelance', label: 'Freelance' },
];

export const LOCATIONS: FilterOption[] = [
  { value: 'all', label: 'Tất cả địa điểm' },
  { value: 'Hà Nội', label: 'Hà Nội' },
  { value: 'Hồ Chí Minh', label: 'TP. Hồ Chí Minh' },
  { value: 'Đà Nẵng', label: 'Đà Nẵng' },
  { value: 'Cần Thơ', label: 'Cần Thơ' },
  { value: 'Remote', label: 'Remote' },
];

/** experience_level trong DB: intern | junior | mid | senior | lead | manager */
export const LEVELS: FilterOption[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'intern', label: 'Thực tập sinh' },
  { value: 'junior', label: 'Fresher / Junior' },
  { value: 'mid', label: 'Middle' },
  { value: 'senior', label: 'Senior' },
  { value: 'lead', label: 'Trưởng nhóm' },
  { value: 'manager', label: 'Quản lý' },
];

/** Nguồn tin: direct = nhà tuyển dụng đăng trên JobsV (ứng tuyển được), reference = tin tham khảo */
export const SOURCE_OPTIONS: FilterOption[] = [
  { value: 'all', label: 'Tất cả tin' },
  { value: 'direct', label: 'Ứng tuyển trực tiếp trên JobsV' },
  { value: 'reference', label: 'Tin tham khảo' },
];

/** Mức lương tối thiểu — value là số triệu VND/tháng, 'any' = chỉ cần có ghi lương */
export const SALARY_OPTIONS: FilterOption[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'any', label: 'Có ghi mức lương' },
  { value: '10', label: 'Từ 10 triệu' },
  { value: '20', label: 'Từ 20 triệu' },
  { value: '30', label: 'Từ 30 triệu' },
  { value: '50', label: 'Từ 50 triệu' },
];

/** Tên hiển thị của trang tuyển dụng nguồn (jobs.source_site) */
export const SITE_LABEL: Record<string, string> = {
  vietnamworks: 'VietnamWorks',
};

export const PAGE_SIZE_OPTIONS = [10, 20, 50];

export const LEVEL_LABEL: Record<string, string> = {
  intern: 'Thực tập sinh',
  junior: 'Fresher / Junior',
  mid: 'Middle',
  senior: 'Senior',
  lead: 'Trưởng nhóm',
  manager: 'Quản lý',
};

export const SORT_OPTIONS: FilterOption[] = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'salary_desc', label: 'Lương cao nhất' },
  { value: 'salary_asc', label: 'Lương thấp nhất' },
];
