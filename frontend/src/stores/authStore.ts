/**
 * Opis: Globalny stan uwierzytelnienia (Zustand). Źródło prawdy dla JWT i danych użytkownika,
 * synchronizowane z localStorage.
 */
import { create } from 'zustand';
import type { AuthUserData } from '@/types';

interface AuthState {
  token: string | null;
  user: AuthUserData | null;
  hydrated: boolean;
  setAuth: (token: string, user: AuthUserData) => void;
  setUser: (user: AuthUserData) => void;
  logout: () => void;
  hydrate: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  user: null,
  hydrated: false,
  setAuth: (token, user) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('portal_token', token);
      localStorage.setItem('portal_user', JSON.stringify(user));
    }
    set({ token, user, hydrated: true });
  },
  setUser: (user) => {
    if (typeof window !== 'undefined') localStorage.setItem('portal_user', JSON.stringify(user));
    set({ user });
  },
  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('portal_token');
      localStorage.removeItem('portal_user');
    }
    set({ token: null, user: null });
  },
  hydrate: () => {
    if (typeof window === 'undefined') return;
    const token = localStorage.getItem('portal_token');
    const userRaw = localStorage.getItem('portal_user');
    set({
      token,
      user: userRaw ? JSON.parse(userRaw) : null,
      hydrated: true,
    });
  },
}));
