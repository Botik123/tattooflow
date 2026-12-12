import axios from 'axios';
import type { AxiosError, InternalAxiosRequestConfig } from 'axios';

/**
 * Единый HTTP-клиент (ТЗ, п. 5.2 / 5.5).
 * - автоматически подставляет access-токен;
 * - при 401 один раз обновляет пару токенов через /auth/refresh.
 *
 * Базовый адрес берётся из VITE_API_URL (например, https://api.site.ru/api).
 * Если переменная не задана, используется относительный /api — он работает
 * и в dev (прокси Vite), и в prod, когда клиент отдаёт тот же Express.
 */
const baseURL = (import.meta.env.VITE_API_URL as string | undefined)?.trim() || '/api';

export const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

interface SessionPayload {
  accessToken?: string;
  refreshToken?: string;
  user?: { id: string; email: string; role: string };
}

export const setSession = (data: SessionPayload) => {
  if (data.accessToken) localStorage.setItem('accessToken', data.accessToken);
  if (data.refreshToken) localStorage.setItem('refreshToken', data.refreshToken);
  if (data.user?.role) localStorage.setItem('userRole', data.user.role);
};

export const clearSession = () => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('userRole');
};

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

let refreshing: Promise<string | null> | null = null;

const refreshAccessToken = (): Promise<string | null> => {
  const refreshToken = localStorage.getItem('refreshToken');
  if (!refreshToken) return Promise.resolve(null);

  refreshing ??= axios
    .post(`${api.defaults.baseURL}/auth/refresh`, { refreshToken })
    .then((res) => {
      setSession(res.data);
      return res.data.accessToken as string;
    })
    .catch(() => {
      clearSession();
      return null;
    })
    .finally(() => {
      refreshing = null;
    });

  return refreshing;
};

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as RetriableConfig | undefined;
    const isAuthCall = original?.url?.includes('/auth/');

    if (error.response?.status !== 401 || !original || original._retry || isAuthCall) {
      return Promise.reject(error);
    }

    original._retry = true;
    const token = await refreshAccessToken();

    if (!token) {
      if (!window.location.pathname.startsWith('/auth')) {
        window.location.href = '/auth';
      }
      return Promise.reject(error);
    }

    original.headers.Authorization = `Bearer ${token}`;
    return api(original);
  },
);