import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/db/pool', () => ({ query: vi.fn(), queryOne: vi.fn() }));

import { queryOne } from '../src/db/pool';
import { canManageCompany, checkJobAccess } from '../src/services/ownership';

const mockQueryOne = vi.mocked(queryOne);
const employer = { userId: 'u1', email: 'e@x.com', role: 'employer' as const };
const admin = { userId: 'a1', email: 'a@x.com', role: 'admin' as const };

beforeEach(() => {
  mockQueryOne.mockReset();
});

describe('canManageCompany', () => {
  it('admin luôn được phép và không cần truy vấn DB', async () => {
    expect(await canManageCompany(admin, 'c1')).toBe(true);
    expect(mockQueryOne).not.toHaveBeenCalled();
  });

  it('employer là chủ công ty thì được phép', async () => {
    mockQueryOne.mockResolvedValueOnce({ id: 'c1' });
    expect(await canManageCompany(employer, 'c1')).toBe(true);
    expect(mockQueryOne.mock.calls[0][1]).toEqual(['c1', 'u1']);
  });

  it('employer không phải chủ công ty thì bị từ chối', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    expect(await canManageCompany(employer, 'c1')).toBe(false);
  });
});

describe('checkJobAccess', () => {
  it('trả not_found khi tin không tồn tại', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    expect(await checkJobAccess(employer, 'j1')).toBe('not_found');
  });

  it('trả forbidden khi tin thuộc công ty người khác', async () => {
    mockQueryOne.mockResolvedValueOnce({ company_id: 'c1' }).mockResolvedValueOnce(null);
    expect(await checkJobAccess(employer, 'j1')).toBe('forbidden');
  });

  it('trả ok khi là chủ công ty', async () => {
    mockQueryOne.mockResolvedValueOnce({ company_id: 'c1' }).mockResolvedValueOnce({ id: 'c1' });
    expect(await checkJobAccess(employer, 'j1')).toBe('ok');
  });
});
