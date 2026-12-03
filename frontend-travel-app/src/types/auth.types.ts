// Định nghĩa kiểu dữ liệu dùng chung trong toàn bộ app
export interface User {
  id: string;
  email: string;
  fullName: string;
  role?: string;           // kept for backward compat
  avatarUrl?: string | null;
  authProvider?: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface RegisterResponse {
  message: string;
  access_token: string;
  user: User;
}

export interface ApiError {
  statusCode: number;
  message: string;
  error: string;
}
