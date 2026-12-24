export interface Job {
  id: string;
  title: string;
  company: string;
  companyId: string;
  logo: string;
  location: string;
  type: 'Thực tập' | 'Part-time' | 'Full-time' | 'Freelance';
  salary: string;
  tags: string[];
  description: string;
  requirements: string[];
  benefits?: string[];
  experienceLevel?: string;
  postedAt: string;
  deadline: string;
  isHot?: boolean;
  isNew?: boolean;
  /** Tin tham khảo nhập từ dataset (jobs.source = 'dataset'): chưa có nhà tuyển dụng, chỉ cho lưu tin */
  isReference?: boolean;
  /** Trang tuyển dụng nguồn của tin crawl (jobs.source_site), vd 'vietnamworks' */
  sourceSite?: string;
  /** Đường dẫn tin gốc trên trang nguồn (chỉ có ở GET /jobs/:id) */
  sourceUrl?: string;
  applicants?: number;
  matchScore?: number;
  matchPercent?: number;
  matchReason?: string;
  /** Điểm từng tiêu chí 0–100 (content luôn có; location/salary/industry khi tiêu chí đó đang bật) */
  criteria?: { content: number; location?: number; salary?: number; industry?: number };
  /** So khớp kỹ năng CV với yêu cầu tin (chỉ có khi ML service trả về) */
  skillAnalysis?: {
    analyzed: boolean;
    cvSkillCount: number;
    jobSkills: string[];
    matched: string[];
    missing: string[];
  };
  /** Chỉ có ở GET /jobs/:id */
  companyInfo?: {
    description?: string;
    website?: string;
    industry?: string;
    size?: string;
    location?: string;
  };
  /** Chỉ có ở GET /jobs/:id — việc làm cùng công ty hoặc trùng tag */
  relatedJobs?: Job[];
}
