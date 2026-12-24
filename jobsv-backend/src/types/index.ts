// src/types/index.ts
// Shared TypeScript types

export interface User {
  id: string;
  email: string;
  password_hash: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  role: 'jobseeker' | 'employer' | 'admin';
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface Company {
  id: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  website: string | null;
  location: string | null;
  industry: string | null;
  size: string | null;
  founded_year: number | null;
  created_at: Date;
}

export interface Job {
  id: string;
  company_id: string;
  title: string;
  description: string | null;
  requirements: string | null;
  benefits: string | null;
  location: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string;
  type: 'full-time' | 'part-time' | 'remote' | 'contract' | 'internship';
  experience_level: 'intern' | 'junior' | 'mid' | 'senior' | 'lead' | 'manager';
  tags: string[];
  is_hot: boolean;
  is_new: boolean;
  is_active: boolean;
  deadline: Date | null;
  embedding: number[] | null;
  created_at: Date;
  updated_at: Date;
  // Joined fields
  company_name?: string;
  company_logo?: string;
}

export interface CV {
  id: string;
  user_id: string;
  file_name: string;
  file_url: string;
  file_type: string | null;
  file_size: number | null;
  raw_text: string | null;
  parsed_data: CVParsedData;
  embedding: number[] | null;
  is_primary: boolean;
  status: 'uploaded' | 'parsing' | 'parsed' | 'error';
  created_at: Date;
  updated_at: Date;
}

export interface CVParsedData {
  skills?: string[];
  experience?: ExperienceItem[];
  education?: EducationItem[];
  summary?: string;
  languages?: string[];
}

export interface ExperienceItem {
  title: string;
  company: string;
  duration?: string;
  description?: string;
}

export interface EducationItem {
  degree: string;
  school: string;
  year?: string;
  gpa?: string;
}

export interface Recommendation {
  id: string;
  cv_id: string;
  job_id: string;
  score: number;
  model_version: string;
  reasoning: Record<string, unknown>;
  created_at: Date;
}

// JWT Payload
export interface JwtPayload {
  userId: string;
  email: string;
  role: User['role'];
}

// API Response helpers
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
