import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Ghép class Tailwind, dùng cho các file biểu đồ evilcharts */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
