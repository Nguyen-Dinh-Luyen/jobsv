import type { Job } from '../data/jobs';
import { readList, writeList } from './storage';

// Việc làm xem gần đây, lưu ở localStorage của trình duyệt (không cần đăng nhập)
const KEY = 'jobsv_recent_jobs';
const MAX = 6;

export interface RecentJob {
  id: string;
  title: string;
  company: string;
  logo: string;
  salary: string;
  location: string;
}

export function getRecentJobs(): RecentJob[] {
  return readList(
    KEY,
    (j): j is RecentJob =>
      !!j && typeof (j as RecentJob).id === 'string' && typeof (j as RecentJob).title === 'string',
  );
}

export function addRecentJob(job: Job) {
  const item: RecentJob = {
    id: String(job.id),
    title: job.title,
    company: job.company,
    logo: job.logo,
    salary: job.salary,
    location: job.location,
  };
  writeList(KEY, [item, ...getRecentJobs().filter(j => j.id !== item.id)].slice(0, MAX));
}

export function clearRecentJobs() {
  writeList(KEY, []);
}
