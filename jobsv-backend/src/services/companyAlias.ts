// src/services/companyAlias.ts
// Mỗi nguồn tin ghi tên công ty một kiểu; quy về một tên để không tạo công ty trùng.

const ALIASES: { name: string; variants: string[] }[] = [
  {
    name: 'Ngân hàng TMCP Quân Đội (MB Bank)',
    variants: ['ngân hàng tmcp quân đội', 'ngân hàng tmcp quân đội – mbbank', 'ngân hàng tmcp quân đội (mb bank)'],
  },
];

const BY_VARIANT = new Map(ALIASES.flatMap((a) => a.variants.map((v) => [v, a.name] as const)));

export function canonicalCompanyName(raw: string): string {
  const key = raw.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  return BY_VARIANT.get(key) ?? raw;
}
