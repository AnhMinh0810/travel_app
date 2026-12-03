import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

// ─── Tự động phát hiện BASE URL ──────────────────────────────────────────────
// • Web: http://localhost:3000
// • Điện thoại thật (Expo Go) / Emulator: tự động lấy IP máy tính từ Expo Host URI
// • Fallback: IP Wi-Fi của máy tính
const getApiBaseUrl = (): string => {
  if (Platform.OS === 'web') {
    return 'http://localhost:3000';
  }

  // 1. Lấy từ Constants.expoConfig?.hostUri (phổ biến nhất trên Expo Go)
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const ip = hostUri.split(':')[0];
    if (ip && ip !== 'localhost' && ip !== '127.0.0.1') {
      return `http://${ip}:3000`;
    }
  }

  // 2. Lấy từ Constants.linkingUri (dạng: exp://192.168.101.125:8081)
  const linkingUri = (Constants as any).linkingUri;
  if (linkingUri && typeof linkingUri === 'string') {
    const match = linkingUri.match(/:\/\/([^:/]+)/);
    if (match?.[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
      return `http://${match[1]}:3000`;
    }
  }

  // 3. Lấy từ manifest2 (Expo SDK mới)
  const manifest2Host =
    (Constants as any).manifest2?.extra?.expoClient?.hostUri ||
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost;
  if (manifest2Host && typeof manifest2Host === 'string') {
    const ip = manifest2Host.split(':')[0];
    if (ip && ip !== 'localhost' && ip !== '127.0.0.1') {
      return `http://${ip}:3000`;
    }
  }

  // 4. Fallback chuẩn xác theo IP Wi-Fi hiện tại của máy tính
  return 'http://192.168.101.125:3000';
};

export const API_BASE_URL = getApiBaseUrl();
console.log('[API Config] Backend Base URL:', API_BASE_URL);

// ─── Khởi tạo Axios Instance ─────────────────────────────────────────────────
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000, // 10 giây timeout
  headers: {
    'Content-Type': 'application/json',
  },
});

// ─── Cache Access Token trên RAM để tránh đọc SecureStore lặp lại ở mỗi request ───
let cachedAccessToken: string | null | undefined = undefined;

export const setApiAccessToken = (token: string | null) => {
  cachedAccessToken = token;
};

// ─── Request Interceptor ──────────────────────────────────────────────────────
// Tự động đính kèm Bearer token vào mọi request
apiClient.interceptors.request.use(
  async (config) => {
    try {
      if (cachedAccessToken === undefined) {
        cachedAccessToken = await SecureStore.getItemAsync('access_token');
      }
      if (cachedAccessToken) {
        config.headers.Authorization = `Bearer ${cachedAccessToken}`;
      }
    } catch {
      // Bỏ qua nếu chưa có token
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// ─── Response Interceptor ─────────────────────────────────────────────────────
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    return Promise.reject(error);
  },
);

export default apiClient;
