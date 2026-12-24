import { api } from './api';

export interface PreferenceWeights {
  content: number;
  location: number;
  salary: number;
  industry: number;
}

export interface JobPreferences {
  locations: string[];
  industries: string[];
  /** VND/tháng, null = không đặt yêu cầu lương */
  salaryMin: number | null;
  weights: PreferenceWeights;
}

export const preferencesService = {
  async get(): Promise<JobPreferences> {
    const res = await api.get<{ data: JobPreferences }>('/users/preferences');
    return res.data;
  },

  async save(prefs: JobPreferences): Promise<JobPreferences> {
    const res = await api.put<{ data: JobPreferences }>('/users/preferences', prefs);
    return res.data;
  },
};
