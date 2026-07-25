import type { Metadata } from 'next';
import './globals.css';
import { AntdRegistry } from '@/components/AntdRegistry';

export const metadata: Metadata = {
  title: 'Portal Aukcyjny — samochody używane',
  description: 'Aukcje samochodów używanych dla dealerów',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pl">
      <body className="min-h-screen antialiased">
        <AntdRegistry>{children}</AntdRegistry>
      </body>
    </html>
  );
}
