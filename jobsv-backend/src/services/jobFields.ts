// Phân loại tin tuyển dụng theo nhóm ngành nghề, suy ra từ tiêu đề và thẻ kỹ năng.
// companies.industry gần như để trống với tin thu thập từ nguồn ngoài nên không dùng được.

/** Bỏ dấu, viết thường, chỉ giữ chữ và số */
const plain = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Nhóm đứng trước được ưu tiên khi hai từ khóa khớp cùng vị trí
const FIELDS: { name: string; re: RegExp }[] = [
  { name: 'Công nghệ thông tin', re: /\b(ky su (phan mem|cau noi|du lieu|he thong mang)|kien truc su giai phap|(?<!product )developer|lap trinh|software|phan mem|it|devops|tester|data (analyst|engineer|scientist)|phan tich du lieu|bi analyst|network engineer|cong nghe thong tin)\b/ },
  { name: 'Giáo dục', re: /\b(giao vien|giang vien|tro giang|gia su|teacher|giang day|giao duc)\b/ },
  { name: 'Y tế, dược', re: /\b(bac si|duoc si|dieu duong|y si|nha khoa|trinh duoc|y te)\b/ },
  { name: 'Du lịch, nhà hàng, khách sạn', re: /\b(khach san|nha hang|bep|chef|restaurant|hotel|buong phong|housekeeping|lu hanh|pha che|barista)\b/ },
  { name: 'Pháp lý', re: /\b(phap ly|phap che|luat su|legal|lawyer)\b/ },
  { name: 'Nhân sự, hành chính', re: /\b(nhan su|nhan luc|hr|tuyen dung|hanh chinh|le tan|thu ky|recruiter|recruitment)\b/ },
  { name: 'Kế toán, tài chính', re: /\b(ke toan|kiem toan|tai chinh|ngan hang|tin dung|accountant|accounting|finance|bao hiem|insurance)\b/ },
  { name: 'Biên phiên dịch', re: /\b(phien dich|bien dich|thong dich|translator|interpreter)\b/ },
  { name: 'Xuất nhập khẩu, kho vận', re: /\b(xuat nhap khau|logistics|kho van|kho|supply chain|mua hang|thu mua|giao nhan|lai xe|tai xe)\b/ },
  { name: 'Marketing, truyền thông', re: /\b(marketing|thuong mai dien tu|e ?commerce|content|seo|truyen thong|quang cao|su kien|event)\b/ },
  { name: 'Kỹ thuật, xây dựng', re: /\b(xay dung|co khi|co dien|ky su|ky thuat|autocad|kien truc|noi that|trac dia|bao tri|dien tu|tu dong hoa|cong trinh|engineer|technician)\b/ },
  { name: 'Thiết kế', re: /\b(thiet ke|designer|do hoa)\b/ },
  { name: 'Sản xuất, chất lượng', re: /\b(san xuat|qc|qa|chat luong|cong nhan|may mac)\b/ },
  { name: 'Kinh doanh, bán hàng', re: /\b(kinh doanh|ban hang|sales|cham soc khach hang|tu van|telesales?|khach hang|cua hang|business development)\b/ },
];

export const OTHER_FIELD = 'Khác';

/** Từ khóa xuất hiện sớm nhất trong chuỗi quyết định nhóm (tiếng Việt đặt chức danh ở đầu) */
function match(text: string): string | null {
  let best: string | null = null;
  let bestAt = Infinity;
  for (const field of FIELDS) {
    const at = text.search(field.re);
    if (at >= 0 && at < bestAt) {
      best = field.name;
      bestAt = at;
    }
  }
  return best;
}

export function fieldOf(title: string, tags: string[] | null): string {
  // Bỏ lời mời ở đầu tiêu đề ("Tuyển dụng kỹ sư…") để không bị xếp nhầm sang Nhân sự
  const fromTitle = match(plain(title).replace(/^(can )?(tuyen dung|tuyen gap|tuyen) /, ''));
  if (fromTitle) return fromTitle;
  // Tiêu đề không rõ thì mới xét thẻ kỹ năng; cần ít nhất 2 thẻ cùng nhóm, một thẻ lẻ hay gây nhầm
  const votes = new Map<string, number>();
  for (const tag of tags ?? []) {
    const name = match(plain(tag));
    if (name) votes.set(name, (votes.get(name) ?? 0) + 1);
  }
  const [top] = [...votes].sort((a, b) => b[1] - a[1]);
  return top && top[1] >= 2 ? top[0] : OTHER_FIELD;
}
