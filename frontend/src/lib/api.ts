/**
 * Opis: Instancja Axios komunikująca się z API backendu.
 *
 * Uwierzytelnienie jedzie w ciasteczku httpOnly (`withCredentials`), więc token
 * nie jest dostępny dla JavaScriptu i nie da się go wykraść przez XSS.
 * Przy 401 użytkownik jest przekierowywany na stronę logowania.
 */
import axios from 'axios';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4900/api',
  withCredentials: true,
});

/** Ścieżki, na których 401 jest normalną odpowiedzią, a nie wygaśnięciem sesji. */
const SILENT_401 = ['/auth/me', '/auth/login', '/auth/logout'];

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const url: string = error.config?.url ?? '';
    const isSilent = SILENT_401.some((p) => url.startsWith(p));
    if (typeof window !== 'undefined' && error.response?.status === 401 && !isSilent) {
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  },
);

/** Wyciąga czytelny komunikat błędu z odpowiedzi API. */
export function apiError(error: any, fallback = 'Wystąpił błąd'): string {
  const data = error?.response?.data;
  // Błędy walidacji Zod przychodzą jako lista. Doklejamy nazwę pola — bez niej
  // komunikat w rodzaju „Kwota może mieć maksymalnie 2 miejsca po przecinku"
  // nie mówi, które z kilku pól kwotowych jest do poprawy.
  const issue = data?.details?.[0];
  const pole = Array.isArray(issue?.path) ? issue.path.filter(Boolean).join('.') : '';
  const firstIssue = issue?.message ? (pole ? `${pole}: ${issue.message}` : issue.message) : '';
  if (data?.error && firstIssue) return `${data.error} — ${firstIssue}`;
  return data?.error || firstIssue || error?.message || fallback;
}

export default api;
