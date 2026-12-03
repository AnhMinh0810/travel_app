import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import * as SecureStore from 'expo-secure-store';
import { Alert } from 'react-native';
import apiClient, { setApiAccessToken } from '../services/api';
import { User, LoginResponse, RegisterResponse } from '../types/auth.types';
import axios from 'axios';

// ─── Kiểu dữ liệu của Context ────────────────────────────────────────────────
interface AuthContextType {
  user: User | null;
  userToken: string | null;
  isLoading: boolean;
  isAuthLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (updatedUser: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// ─── Helper: trích xuất thông báo lỗi ────────────────────────────────────────
const extractErrorMessage = (error: unknown, defaultMsg: string): string => {
  if (axios.isAxiosError(error)) {
    if (error.response?.data?.message) {
      const msg = error.response.data.message;
      return Array.isArray(msg) ? msg.join(', ') : String(msg);
    }
    if (error.code === 'ECONNABORTED') {
      return 'Quá thời gian kết nối đến máy chủ backend (Timeout).';
    }
    if (error.message === 'Network Error' || !error.response) {
      return 'Không thể kết nối đến máy chủ. Hãy đảm bảo điện thoại và máy tính cùng Wi-Fi và backend đang chạy.';
    }
  }
  if (error instanceof Error) return error.message;
  return defaultMsg;
};

// ─── Provider ────────────────────────────────────────────────────────────────
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userToken, setUserToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthLoading, setIsAuthLoading] = useState(false);

  // ── Khi app khởi động: đọc token → gọi /auth/me ──────────────────────────
  useEffect(() => {
    const restoreSession = async () => {
      try {
        const token = await SecureStore.getItemAsync('access_token');
        setApiAccessToken(token);
        if (!token) return;
        const response = await apiClient.get<User>('/auth/me');
        setUser(response.data);
        setUserToken(token);
      } catch {
        setApiAccessToken(null);
        await SecureStore.deleteItemAsync('access_token');
      } finally {
        setIsLoading(false);
      }
    };
    void restoreSession();
  }, []);

  // ── Lưu session vào SecureStore ───────────────────────────────────────────
  const saveSession = useCallback(async (token: string, userData: User) => {
    setApiAccessToken(token);
    await SecureStore.setItemAsync('access_token', token);
    setUserToken(token);
    setUser(userData);
  }, []);

  // ── Đăng nhập thông thường ────────────────────────────────────────────────
  const login = useCallback(async (email: string, password: string) => {
    setIsAuthLoading(true);
    try {
      const response = await apiClient.post<LoginResponse>('/auth/login', { email, password });
      const { access_token, user: userData } = response.data;
      await saveSession(access_token, userData);
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Đăng nhập thất bại. Vui lòng thử lại.'));
    } finally {
      setIsAuthLoading(false);
    }
  }, [saveSession]);

  // ── Đăng ký ───────────────────────────────────────────────────────────────
  const register = useCallback(async (fullName: string, email: string, password: string) => {
    setIsAuthLoading(true);
    try {
      const response = await apiClient.post<RegisterResponse>('/auth/register', {
        fullName, email, password,
      });
      // Backend trả về access_token ngay sau khi đăng ký thành công
      const { access_token, user: userData } = response.data;
      await saveSession(access_token, userData);
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Đăng ký thất bại. Vui lòng thử lại.'));
    } finally {
      setIsAuthLoading(false);
    }
  }, [saveSession]);

  // ── Đăng xuất ─────────────────────────────────────────────────────────────
  const logout = useCallback(async () => {
    try {
      setApiAccessToken(null);
      await SecureStore.deleteItemAsync('access_token');
    } finally {
      setUser(null);
      setUserToken(null);
    }
  }, []);

  // ── Cập nhật User Profile ────────────────────────────────────────────────
  const updateUserProfile = useCallback((updated: Partial<User>) => {
    setUser((prev) => (prev ? { ...prev, ...updated } : null));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        userToken,
        isLoading,
        isAuthLoading,
        login,
        register,
        logout,
        updateUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// ─── Custom Hook ─────────────────────────────────────────────────────────────
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth phải được dùng bên trong AuthProvider');
  return context;
};
