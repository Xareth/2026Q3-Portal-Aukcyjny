/**
 * Opis: Globalny stan uwierzytelnienia (Zustand).
 *
 * Token sesji NIE jest przechowywany w przeglądarce — siedzi w ciasteczku httpOnly
 * ustawianym przez backend i jest niedostępny dla JavaScriptu. Store trzyma wyłącznie
 * dane profilu do wyświetlenia; źródłem prawdy o zalogowaniu jest `GET /auth/me`.
 */
import { create } from 'zustand';
import api from '@/lib/api';
import type { AuthUserData } from '@/types';

interface AuthState {
  user: AuthUserData | null;
  /** Czy sprawdzono już sesję po stronie serwera. */
  hydrated: boolean;
  setAuth: (user: AuthUserData) => void;
  setUser: (user: AuthUserData) => void;
  logout: () => Promise<void>;
  hydrate: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  hydrated: false,

  setAuth: (user) => set({ user, hydrated: true }),

  setUser: (user) => set({ user }),

  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // wylogowanie lokalne wykonujemy niezależnie od odpowiedzi serwera
    }
    set({ user: null, hydrated: true });
  },

  /** Odtwarza sesję z ciasteczka — jedyny sposób sprawdzenia, czy użytkownik jest zalogowany. */
  hydrate: async () => {
    try {
      const { data } = await api.get('/auth/me');
      set({ user: data, hydrated: true });
    } catch {
      set({ user: null, hydrated: true });
    }
  },
}));
