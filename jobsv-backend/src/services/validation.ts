// Kiểm tra dữ liệu gửi lên, dùng chung cho các route

/** Cắt khoảng trắng thừa trước khi kiểm tra schema, để chuỗi toàn khoảng trắng bị coi là rỗng */
export function trimFields(...keys: string[]) {
  return async (request: { body?: unknown }) => {
    const body = request.body as Record<string, unknown> | null | undefined;
    if (!body || typeof body !== 'object') return;
    for (const key of keys) {
      const value = body[key];
      if (typeof value === 'string') body[key] = value.trim();
    }
  };
}

/** Ngày hôm nay ở Việt Nam, dạng YYYY-MM-DD */
export const todayInVietnam = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
