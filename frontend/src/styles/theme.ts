/**
 * Opis: Motyw Ant Design (ciemny, „Apple-like"). Spójny z wzorcem projektów użytkownika.
 */
import { ThemeConfig, theme as antdTheme } from 'antd';

export const appleDarkTheme: ThemeConfig = {
  algorithm: antdTheme.darkAlgorithm,
  token: {
    colorPrimary: '#0a84ff',
    colorBgBase: '#000000',
    colorTextBase: '#f5f5f7',
    colorBgContainer: '#1c1c1e',
    colorBgElevated: '#2c2c2e',
    colorBorder: 'rgba(255, 255, 255, 0.1)',
    colorBorderSecondary: 'rgba(255, 255, 255, 0.05)',
    borderRadiusLG: 12,
    borderRadius: 8,
    borderRadiusSM: 6,
    fontFamily:
      '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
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
