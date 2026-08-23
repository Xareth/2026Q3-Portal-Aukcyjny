import type { Metadata } from 'next';
import './globals.css';
import { AntdRegistry } from '@/components/AntdRegistry';
import { THEME_INIT_SCRIPT } from '@/components/ThemeModeProvider';

export const metadata: Metadata = {
  title: 'Portal Aukcyjny — samochody używane',
  description: 'Aukcje samochodów używanych dla dealerów',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // suppressHydrationWarning: skrypt poniżej dopisuje `data-theme`/`color-scheme`
    // do <html> jeszcze przed hydratacją, więc atrybuty świadomie różnią się od HTML z serwera.
    <html lang="pl" data-theme="dark" suppressHydrationWarning>
      <head>
        {/* Ustawia motyw przed pierwszym malowaniem — bez tego jasny motyw mignąłby na czarno. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <AntdRegistry>{children}</AntdRegistry>
      </body>
    </html>
  );
}
