import { api } from './api';

/** Trạng thái đơn ứng tuyển — khớp CHECK constraint của bảng applications */
export type ApplicationStatus = 'pending' | 'reviewing' | 'interview' | 'offer' | 'rejected' | 'withdrawn';

/** Dòng trả về từ GET /users/applications */
export interface ApplicationItem {
  id: string;
  status: ApplicationStatus;
  applied_at: string;
  cover_letter?: string | null;
  job_id: string;
  title: string;
  location: string;
  type: string;
  company_name: string;
  company_logo?: string | null;
}

export const applicationService = {
  async getMyApplications(): Promise<ApplicationItem[]> {
    const res = await api.get<{ success: boolean; data: ApplicationItem[] }>('/users/applications');
    return res.data || [];
  },
};
