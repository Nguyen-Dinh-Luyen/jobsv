export interface Company {
  id: string;
  name: string;
  logo: string;
  industry: string;
  size: string;
  location: string;
  openJobs: number;
  description: string;
  rating: number;
  isVerified: boolean;
  color: string;
  website?: string;
  foundedYear?: number;
}
