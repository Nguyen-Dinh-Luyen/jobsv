import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
} from 'react';
import { api, getToken, setToken, clearToken, ApiError, SESSION_EXPIRED_EVENT } from '../services/api';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  role: 'jobseeker' | 'employer' | 'admin';
}

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, role?: 'jobseeker' | 'employer') => Promise<void>;
  logout: () => void;
  /** Cập nhật tên đang hiển thị sau khi người dùng sửa hồ sơ */
  updateUserName: (name: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ─── Backend response shapes ──────────────────────────────────────────────────

// Backend bọc dữ liệu trong { success, data } và trả user dạng camelCase
interface RawUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  avatarUrl?: string | null;
}

interface LoginResponse {
  success: boolean;
  data: { token: string; user: RawUser };
}

interface MeResponse {
  success: boolean;
  data: RawUser;
}

function toUser(raw: RawUser): User {
  return {
    id: raw.id,
    name: raw.fullName,
    email: raw.email,
    avatar: raw.avatarUrl ?? undefined,
    role: raw.role as User['role'],
  };
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true); // true while restoring session

  // Restore session on mount
  useEffect(() => {
    const token = getToken();
    if (!token) {
      setIsLoading(false);
      return;
    }
    api
      .get<MeResponse>('/auth/me')
      .then(res => setUser(toUser(res.data)))
      .catch(() => clearToken())
      .finally(() => setIsLoading(false));
  }, []);

  // Token hết hạn giữa chừng → đăng xuất, trang cần đăng nhập sẽ tự chuyển về /login
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.post<LoginResponse>('/auth/login', {
      email,
      password,
    });
    setToken(res.data.token);
    setUser(toUser(res.data.user));
  }, []);

  const register = useCallback(
    async (name: string, email: string, password: string, role: 'jobseeker' | 'employer' = 'jobseeker') => {
      const res = await api.post<LoginResponse>('/auth/register', {
        fullName: name,
        email,
        password,
        role,
      });
      setToken(res.data.token);
      setUser(toUser(res.data.user));
    },
    [],
  );

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
  }, []);

  const updateUserName = useCallback((name: string) => {
    setUser(u => (u ? { ...u, name } : u));
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, isAuthenticated: !!user, isLoading, login, register, logout, updateUserName }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export { ApiError };
