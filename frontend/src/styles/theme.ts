/**
 * Opis: Motywy Ant Design („Apple-like”) — ciemny i jasny. Spójne z wzorcem projektów użytkownika.
 *
 * Wybór motywu trzyma ThemeModeProvider (localStorage). Kolory spoza Ant Design
 * (tła kart, hairline'y, wypełnienia) mają odpowiedniki jako zmienne CSS w globals.css,
 * przełączane atrybutem `data-theme` na <html> — dzięki temu jedno źródło prawdy
 * obsługuje i komponenty Ant, i style własne.
 */
import { ThemeConfig, theme as antdTheme } from 'antd';

export type ThemeMode = 'dark' | 'light';

const FONT_FAMILY =
  '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

const RADIUS = { borderRadiusLG: 12, borderRadius: 8, borderRadiusSM: 6 };

/**
 * Osobny klucz zmiennych CSS dla każdego motywu.
 *
 * Ant Design v6 zawsze renderuje tokeny jako zmienne CSS. Przy jednym (domyślnym)
 * kluczu oba motywy definiują te same nazwy zmiennych, a przy renderze na serwerze
 * do <head> trafia arkusz motywu domyślnego — bo serwer nie zna wyboru użytkownika.
 * Definicje jasne dogenerowane po hydratacji przegrywały wtedy z tamtym arkuszem
 * kolejnością i część komponentów (pola formularzy, nagłówki kart) zostawała ciemna.
 *
 * Własny klucz sprawia, że każdy motyw ma własne nazwy zmiennych i własny selektor,
 * więc oba arkusze mogą współistnieć, a o wyglądzie decyduje klasa nadana przez
 * ConfigProvider, nie kolejność wstrzyknięcia.
 */
export const appleDarkTheme: ThemeConfig = {
  cssVar: { key: 'portal-dark' },
  algorithm: antdTheme.darkAlgorithm,
  token: {
    colorPrimary: '#0a84ff',
    colorBgBase: '#000000',
    colorTextBase: '#f5f5f7',
    colorBgContainer: '#1c1c1e',
    colorBgElevated: '#2c2c2e',
    colorBorder: 'rgba(255, 255, 255, 0.1)',
    colorBorderSecondary: 'rgba(255, 255, 255, 0.05)',
    ...RADIUS,
    fontFamily: FONT_FAMILY,
  },
  components: {
    Layout: { bodyBg: '#000000', headerBg: '#0a0a0a', siderBg: '#0a0a0a' },
    Card: { colorBgContainer: '#1c1c1e', borderRadiusLG: 16, paddingLG: 24 },
    Table: {
      colorBgContainer: '#1c1c1e',
      headerBg: '#2c2c2e',
      headerColor: '#86868b',
      borderColor: 'rgba(255, 255, 255, 0.05)',
    },
    Menu: {
      darkItemBg: '#0a0a0a',
      darkItemSelectedBg: '#1c1c1e',
      darkItemHoverBg: '#1c1c1e',
    },
    Button: {
      colorPrimary: '#0a84ff',
      colorPrimaryHover: '#409cff',
      colorPrimaryActive: '#0066cc',
      borderRadius: 8,
    },
  },
};

/**
 * Jasny wariant. Tła są lekko chłodne (#f5f5f7 jak w systemie Apple), a karty białe —
 * inaczej biała karta na białym tle znika i cały układ się rozmywa.
 *
 * Panel boczny zostaje ciemny także w tym motywie: menu Ant Design z `theme="dark"`
 * jest czytelniejsze i utrzymuje rozpoznawalny kontur aplikacji, a jednocześnie
 * daje mocny kontrast dla jasnej treści.
 */
export const appleLightTheme: ThemeConfig = {
  cssVar: { key: 'portal-light' },
  algorithm: antdTheme.defaultAlgorithm,
  token: {
    colorPrimary: '#0071e3',
    colorBgBase: '#ffffff',
    colorTextBase: '#1d1d1f',
    colorBgContainer: '#ffffff',
    colorBgElevated: '#ffffff',
    colorBgLayout: '#f5f5f7',
    colorBorder: 'rgba(0, 0, 0, 0.12)',
    colorBorderSecondary: 'rgba(0, 0, 0, 0.06)',
    ...RADIUS,
    fontFamily: FONT_FAMILY,
  },
  components: {
    Layout: { bodyBg: '#f5f5f7', headerBg: '#ffffff', siderBg: '#1c1c1e' },
    Card: { colorBgContainer: '#ffffff', borderRadiusLG: 16, paddingLG: 24 },
    Table: {
      colorBgContainer: '#ffffff',
      headerBg: '#f5f5f7',
      headerColor: '#6e6e73',
      borderColor: 'rgba(0, 0, 0, 0.06)',
    },
    Menu: {
      darkItemBg: '#1c1c1e',
      darkItemSelectedBg: '#2c2c2e',
      darkItemHoverBg: '#2c2c2e',
    },
    Button: {
      colorPrimary: '#0071e3',
      colorPrimaryHover: '#0a84ff',
      colorPrimaryActive: '#0058b0',
      borderRadius: 8,
    },
  },
};

export function themeForMode(mode: ThemeMode): ThemeConfig {
  return mode === 'light' ? appleLightTheme : appleDarkTheme;
}
