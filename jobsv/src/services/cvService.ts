import { api } from './api';

export interface ParsedCVData {
  name?: string;
  email?: string;
  phone?: string;
  skills?: string[];
  education?: string[];
  experience?: string[];
}

export interface CVItem {
  id: string;
  file_name: string;
  file_url: string;
  file_type: string;
  file_size: number;
  is_primary?: boolean;
  status: 'uploaded' | 'parsing' | 'parsed' | 'error';
  parsed_data?: ParsedCVData;
  created_at: string;
}

export interface JobCriteria {
  content: number;
  location?: number;
  salary?: number;
  industry?: number;
}

export interface AppliedPreferences {
  locations: string[];
  industries: string[];
  salary_min: number | null;
  weights: { content: number; location: number; salary: number; industry: number };
  /** user = người dùng đặt, cv = tự suy ra từ CV */
  sources: { location: 'user' | 'cv' | null; industry: 'user' | 'cv' | null; salary: 'user' | null };
}

export interface RecommendedJob {
  id: string;
  title: string;
  company: string;
  companyId?: string;
  company_name?: string;
  company_logo?: string;
  location: string;
  type: string;
  salary?: string;
  salary_min?: number;
  salary_max?: number;
  tags: string[];
  isHot?: boolean;
  is_hot?: boolean;
  isNew?: boolean;
  /** Nhánh ML trả sẵn; nhánh dự phòng trả source / source_site (snake_case) */
  isReference?: boolean;
  sourceSite?: string | null;
  source?: string;
  source_site?: string | null;
  deadline?: string | null;
  postedAt?: string;
  similarity_score?: number;
  match_percent?: number;
  match_reason?: string;
  matchScore?: number;
  /** Điểm từng tiêu chí 0–100; location/salary/industry chỉ có khi tiêu chí đó đang bật */
  criteria?: JobCriteria;
  /** Chỉ nhánh ML trả: kỹ năng trích từ toàn văn CV và từ yêu cầu của tin */
  skillAnalysis?: {
    analyzed: boolean;
    cvSkillCount: number;
    jobSkills: string[];
    matched: string[];
    missing: string[];
  };
}

export interface CVRecommendationsResponse {
  success: boolean;
  data: RecommendedJob[];
  meta?: {
    model?: string;
    engine?: string;
    total?: number;
    preferences?: AppliedPreferences;
    fromCache?: boolean;
    note?: string;
  };
}

export const cvService = {
  /**
   * Tải file CV lên server (PDF/DOCX, tối đa 10MB)
   */
  async uploadCV(file: File): Promise<CVItem> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.upload<{ success: boolean; data: CVItem; message: string }>(
      '/cv/upload',
      formData
    );
    return res.data;
  },

  /**
   * Lấy danh sách CV của sinh viên hiện tại
   */
  async getMyCVs(): Promise<CVItem[]> {
    const res = await api.get<{ success: boolean; data: CVItem[] }>('/cv');
    return res.data || [];
  },

  /**
   * Lấy chi tiết một CV
   */
  async getCVById(id: string): Promise<CVItem> {
    const res = await api.get<{ success: boolean; data: CVItem }>(`/cv/${id}`);
    return res.data;
  },

  /**
   * Chờ ML service xử lý xong CV (status 'parsed' hoặc 'error').
   * Backend gọi ML bất đồng bộ sau khi upload, parse + embed mất vài giây,
   * nên phải chờ trước khi lấy gợi ý — nếu không sẽ chỉ nhận được việc làm nổi bật chung chung.
   * Hết thời gian chờ thì trả về CV ở trạng thái hiện tại.
   */
  async waitUntilProcessed(
    id: string,
    { timeoutMs = 60_000, intervalMs = 1_500 }: { timeoutMs?: number; intervalMs?: number } = {}
  ): Promise<CVItem> {
    const deadline = Date.now() + timeoutMs;
    let cv = await this.getCVById(id);
    while (cv.status !== 'parsed' && cv.status !== 'error' && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, intervalMs));
      cv = await this.getCVById(id);
    }
    return cv;
  },

  /**
   * Đặt CV làm CV chính
   */
  async setPrimaryCV(id: string): Promise<void> {
    await api.put(`/cv/${id}/set-primary`);
  },

  /**
   * Phân tích lại CV bị lỗi hoặc bị kẹt ở trạng thái chờ
   */
  async reprocessCV(id: string): Promise<void> {
    await api.post(`/cv/${id}/reprocess`, {});
  },

  /**
   * Xóa một CV
   */
  async deleteCV(id: string): Promise<void> {
    await api.delete(`/cv/${id}`);
  },

  /**
   * Lấy danh sách việc làm gợi ý từ Deep Learning dựa trên CV
   */
  async getRecommendations(cvId: string, limit = 10): Promise<CVRecommendationsResponse> {
    return await api.get<CVRecommendationsResponse>(`/cv/${cvId}/recommendations?limit=${limit}`);
  },
};

