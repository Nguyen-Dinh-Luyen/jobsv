// src/services/mlClient.ts
// Client communicating with Python ML Service (FastAPI :8000)

import { config } from '../config/env';
import { readFileSync, existsSync } from 'fs';

interface MLRecommendResponse {
  success: boolean;
  cv_id: string;
  total: number;
  model: string;
  /** Sở thích đã áp dụng (đã gộp giá trị người dùng đặt với giá trị suy ra từ CV) */
  preferences?: {
    locations: string[];
    industries: string[];
    salary_min: number | null;
    weights: { content: number; location: number; salary: number; industry: number };
    sources: { location: 'user' | 'cv' | null; industry: 'user' | 'cv' | null; salary: 'user' | null };
  };
  jobs: Array<{
    id: string;
    title: string;
    company: string;
    companyId: string;
    location: string;
    type: string;
    salary: string;
    tags: string[];
    isHot: boolean;
    isNew: boolean;
    isReference: boolean;
    sourceSite: string | null;
    deadline: string | null;
    postedAt: string;
    similarity_score: number;
    match_percent: number;
    match_reason: string;
    /** Điểm từng tiêu chí 0–100; chỉ có location/salary/industry khi tiêu chí đó đang bật */
    criteria: { content: number; location?: number; salary?: number; industry?: number };
    skillAnalysis: {
      analyzed: boolean;
      cvSkillCount: number;
      jobSkills: string[];
      matched: string[];
      missing: string[];
    };
  }>;
}

export const mlClient = {
  /**
   * Kiểm tra ML service có đang hoạt động hay không
   */
  async checkHealth(): Promise<boolean> {
    try {
      const res = await fetch(`${config.mlService.url}/health`, {
        signal: AbortSignal.timeout(3000),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  /**
   * Gửi file CV sang Python ML service để trích xuất text và tạo vector embedding
   */
  async parseAndEmbed(cvId: string, filePath: string, filename: string, mimeType: string): Promise<boolean> {
    if (!existsSync(filePath)) {
      console.error(`[MLClient] File not found: ${filePath}`);
      return false;
    }

    try {
      const fileBuffer = readFileSync(filePath);
      const formData = new FormData();
      const blob = new Blob([fileBuffer], { type: mimeType });
      formData.append('file', blob, filename);
      formData.append('cv_id', cvId);

      const res = await fetch(`${config.mlService.url}/cv/parse-and-embed`, {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(60000), // Cho phép tối đa 60s cho model inference
      });

      if (!res.ok) {
        const errorText = await res.text();
        console.error(`[MLClient] Parse and embed failed: ${res.status} - ${errorText}`);
        return false;
      }

      const data = await res.json();
      console.log(`[MLClient] ✅ CV ${cvId} parsed and embedded:`, data);
      return true;
    } catch (err) {
      console.error(`[MLClient] Error calling parse-and-embed for CV ${cvId}:`, err);
      return false;
    }
  },

  /**
   * Tạo lại embedding cho một job sau khi đăng hoặc sửa. Không bao giờ throw:
   * nếu ML service không chạy thì job vẫn được embed ở lần gợi ý kế tiếp (ensure_jobs_embedded).
   */
  async embedJob(
    jobId: string,
    job: { title?: string; description?: string | null; requirements?: string | null; tags?: string[] | null }
  ): Promise<boolean> {
    try {
      const res = await fetch(`${config.mlService.url}/recommend/embed-job/${jobId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: job.title,
          description: job.description ?? '',
          requirements: job.requirements ?? '',
          tags: job.tags ?? [],
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) {
        console.warn(`[MLClient] embed-job ${jobId} failed: ${res.status}`);
        return false;
      }
      return true;
    } catch (err) {
      console.warn(`[MLClient] ML Service unavailable, job ${jobId} sẽ được embed sau:`, err);
      return false;
    }
  },

  /**
   * Gọi ML service để lấy danh sách gợi ý việc làm dựa trên Deep Learning (Vector Cosine Similarity)
   */
  async getRecommendations(cvId: string, limit: number = 10): Promise<MLRecommendResponse | null> {
    try {
      const res = await fetch(
        `${config.mlService.url}/recommend/${cvId}?top_k=${limit}`,
        {
          signal: AbortSignal.timeout(10000),
        }
      );

      if (!res.ok) {
        return null;
      }

      const data = (await res.json()) as MLRecommendResponse;
      return data;
    } catch (err) {
      console.warn(`[MLClient] ML Service unavailable for recommend, will fallback:`, err);
      return null;
    }
  },
};

