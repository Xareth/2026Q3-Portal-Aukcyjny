'use client';

/**
 * Opis: Wybór motywu (ciemny/jasny) — kontekst + zapis w localStorage.
 *
 * Domyślny jest ciemny; jasny wybiera użytkownik i wybór przeżywa odświeżenie.
 * Atrybut `data-theme` na <html> ustawia skrypt z layoutu jeszcze przed pierwszym
 * malowaniem (THEME_INIT_SCRIPT), więc nie ma mignięcia ciemnym tłem.
 *
 * Wyboru nie da się przenieść na serwer (ciasteczko + `cookies()` w layoucie):
 * w Next 16 atrybuty <html> pochodzą z prerenderowanej powłoki, do której nagłówki
 * żądania nie docierają, więc serwer i tak renderowałby zawsze motyw domyślny.
 * Stąd rozjazd stylów Ant Design między serwerem a klientem rozwiązujemy trybem
 * zmiennych CSS (`cssVar`) w styles/theme.ts, a nie renderem serwerowym.
 */
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ThemeMode } from '@/styles/theme';

export const THEME_STORAGE_KEY = 'portal-theme';

/**
 * Skrypt wstrzykiwany synchronicznie w <head>. Musi być samowystarczalny (leci
 * jako string) i odporny na wyłączony localStorage w trybie prywatnym.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var m=localStorage.getItem('${THEME_STORAGE_KEY}');if(m!=='light'&&m!=='dark'){m='dark';}document.documentElement.setAttribute('data-theme',m);document.documentElement.style.colorScheme=m;}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;

interface ThemeModeCtx {
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
  toggle: () => void;
}

const Ctx = createContext<ThemeModeCtx>({ mode: 'dark', setMode: () => {}, toggle: () => {} });

export function useThemeMode(): ThemeModeCtx {
  return useContext(Ctx);
}

function odczytaj(): ThemeMode {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark'; // tryb prywatny z zablokowanym magazynem
  }
}

export function ThemeModeProvider({ children }: { children: React.ReactNode }) {
  // Pierwszy render musi dać to samo co serwer ('dark'), inaczej hydratacja się rozjedzie.
  // Faktyczny wybór dociągamy zaraz po zamontowaniu.
  const [mode, setModeState] = useState<ThemeMode>('dark');

  useEffect(() => {
    setModeState(odczytaj());
  }, []);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    try { localStorage.setItem(THEME_STORAGE_KEY, m); } catch { /* wybór na jedną sesję */ }
  }, []);

  // Zmienne CSS w globals.css wiszą na `data-theme`, więc atrybut musi nadążać za stanem.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', mode);
    // Bez tego natywne kontrolki (scrollbary, pola daty) zostają w starym schemacie.
    document.documentElement.style.colorScheme = mode;
  }, [mode]);

  const toggle = useCallback(() => setMode(mode === 'dark' ? 'light' : 'dark'), [mode, setMode]);

  return <Ctx.Provider value={{ mode, setMode, toggle }}>{children}</Ctx.Provider>;
}
