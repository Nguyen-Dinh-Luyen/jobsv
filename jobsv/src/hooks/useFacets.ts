import { useEffect, useState } from 'react';
import { jobService, type JobFacets } from '../services/jobService';

// Cache theo phiên để không gọi API lặp lại mỗi lần đổi trang
let cached: JobFacets | null = null;
let pending: Promise<JobFacets | null> | null = null;

function loadFacets(): Promise<JobFacets | null> {
  pending ??= jobService
    .getFacets()
    .then(f => (cached = f))
    .catch(() => {
      pending = null; // lần sau thử lại
      return null;
    });
  return pending;
}

/** Số tin theo từng bộ lọc; null khi đang tải hoặc lỗi (khi đó bộ lọc không hiện số). */
export function useFacets(): JobFacets | null {
  const [facets, setFacets] = useState<JobFacets | null>(cached);

  useEffect(() => {
    let alive = true;
    loadFacets().then(f => alive && setFacets(f));
    return () => {
      alive = false;
    };
  }, []);

  return facets;
}
