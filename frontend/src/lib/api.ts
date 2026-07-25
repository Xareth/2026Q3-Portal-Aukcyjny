/**
 * Opis: Instancja Axios komunikująca się z API backendu. Dokleja token JWT z localStorage
 * i przy 401 wylogowuje użytkownika.
 */
import axios from 'axios';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4900/api',
});

api.interceptors.request.use((config) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('portal_token') : null;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (typeof window !== 'undefined' && error.response?.status === 401) {
      localStorage.removeItem('portal_token');
      localStorage.removeItem('portal_user');
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  },
);

/** Wyciąga czytelny komunikat błędu z odpowiedzi API. */
export function apiError(error: any, fallback = 'Wystąpił błąd'): string {
  return error?.response?.data?.error || error?.message || fallback;
}

export default api;
