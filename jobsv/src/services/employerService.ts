import { api } from './api';
import type { ApplicationStatus } from './applicationService';

// ─── Types (khớp response của backend /employer/*) ───────────────────────────

export interface EmployerCompany {
  id: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  website: string | null;
  location: string | null;
  industry: string | null;
  size: string | null;
  founded_year: number | null;
}

export interface CompanyInput {
  name: string;
  description?: string;
  logo_url?: string;
  website?: string;
  location?: string;
  industry?: string;
  size?: string;
  founded_year?: number;
}

export interface EmployerJobRow {
  id: string;
  title: string;
  location: string | null;
  type: string | null;
  experience_level: string | null;
  is_active: boolean;
  deadline: string | null;
  created_at: string;
  applicant_count: number;
  pending_count: number;
  is_expired: boolean;
}

/** Dòng job thô từ DB, dùng để điền vào form sửa tin */
export interface EmployerJobDetail {
  id: string;
  company_id: string;
  title: string;
  description: string | null;
  requirements: string | null;
  benefits: string | null;
  location: string | null;
  salary_min: number | null;
  salary_max: number | null;
  type: string | null;
  experience_level: string | null;
  tags: string[] | null;
  deadline: string | null;
}

export interface JobInput {
  companyId: string;
  title: string;
  description: string;
  requirements: string;
  benefits?: string;
  location: string;
  salaryMin?: number;
  salaryMax?: number;
  type: string;
  experienceLevel: string;
  tags?: string[];
  deadline?: string;
}

/** Khi sửa tin, gửi null để xóa trống một trường không bắt buộc */
export type JobUpdateInput = Omit<JobInput, 'companyId' | 'benefits' | 'salaryMin' | 'salaryMax' | 'deadline'> & {
  benefits: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  deadline: string | null;
};

export interface Applicant {
  id: string;
  status: ApplicationStatus;
  applied_at: string;
  cover_letter: string | null;
  full_name: string | null;
  email: string;
  phone: string | null;
  cv_id: string | null;
  cv_file_name: string | null;
  cv_file_url: string | null;
}

export const employerService = {
  async getCompany(): Promise<EmployerCompany | null> {
    const res = await api.get<{ data: EmployerCompany | null }>('/employer/company');
    return res.data;
  },

  async saveCompany(input: CompanyInput): Promise<EmployerCompany> {
    const res = await api.put<{ data: EmployerCompany }>('/employer/company', input);
    return res.data;
  },

  async getJobs(): Promise<EmployerJobRow[]> {
    const res = await api.get<{ data: EmployerJobRow[] }>('/employer/jobs');
    return res.data;
  },

  async getJob(id: string): Promise<EmployerJobDetail> {
    const res = await api.get<{ data: EmployerJobDetail }>(`/employer/jobs/${id}`);
    return res.data;
  },

  async createJob(input: JobInput): Promise<void> {
    await api.post('/jobs', input);
  },

  async updateJob(id: string, input: JobUpdateInput): Promise<void> {
    await api.put(`/jobs/${id}`, input);
  },

  async setJobActive(id: string, isActive: boolean): Promise<void> {
    await api.put(`/employer/jobs/${id}/active`, { isActive });
  },

  async getApplicants(jobId: string): Promise<{ job: { id: string; title: string }; applications: Applicant[] }> {
    const res = await api.get<{ data: { job: { id: string; title: string }; applications: Applicant[] } }>(
      `/employer/jobs/${jobId}/applications`,
    );
    return res.data;
  },

  async setApplicationStatus(applicationId: string, status: ApplicationStatus): Promise<void> {
    await api.put(`/employer/applications/${applicationId}/status`, { status });
  },
};
