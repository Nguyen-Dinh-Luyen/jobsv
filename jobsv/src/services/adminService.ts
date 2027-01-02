import { api } from './api';
import type { User } from '../context/AuthContext';

export interface AdminStats {
  users: number;
  jobseekers: number;
  employers: number;
  locked_users: number;
  companies: number;
  open_jobs: number;
  expired_jobs: number;
  hidden_jobs: number;
  applications: number;
  cvs: number;
}

export interface AdminUser {
  id: string;
  email: string;
  full_name: string | null;
  role: User['role'];
  is_active: boolean;
  created_at: string;
}

export interface UserFilters {
  page: number;
  search: string;
  role: '' | User['role'];
  status: '' | 'active' | 'locked';
}

interface UserPage {
  data: AdminUser[];
  meta: { total: number; page: number; limit: number };
}

export const adminService = {
  async getStats(): Promise<AdminStats> {
    const res = await api.get<{ data: AdminStats }>('/admin/stats');
    return res.data;
  },

  async getUsers({ page, search, role, status }: UserFilters): Promise<UserPage> {
    const params = new URLSearchParams({ page: String(page) });
    if (search) params.set('search', search);
    if (role) params.set('role', role);
    if (status) params.set('status', status);
    return api.get<UserPage>(`/admin/users?${params}`);
  },

  /** Khóa hoặc mở tài khoản */
  async setUserActive(id: string, isActive: boolean): Promise<AdminUser> {
    const res = await api.patch<{ data: AdminUser }>(`/admin/users/${id}`, { isActive });
    return res.data;
  },
};
