// Các cách viết khác nhau của cùng một thành phố (giữ khớp với CITY_ALIASES bên backend)
const CITY_ALIASES: Record<string, string[]> = {
  'Hồ Chí Minh': ['hồ chí minh', 'ho chi minh', 'tp. hcm', 'tp.hcm', 'tphcm', 'hcm', 'sài gòn', 'saigon'],
  'Hà Nội': ['hà nội', 'ha noi', 'hanoi'],
  'Đà Nẵng': ['đà nẵng', 'da nang', 'danang'],
};

/** Địa điểm của tin có thuộc thành phố đang lọc không */
export function matchesCity(jobLocation: string, city: string): boolean {
  const text = jobLocation.toLowerCase();
  return (CITY_ALIASES[city] ?? [city.toLowerCase()]).some(p => text.includes(p));
}
