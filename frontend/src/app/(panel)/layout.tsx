'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Spin } from 'antd';
import { useAuthStore } from '@/stores/authStore';
import AppShell from '@/components/AppShell';

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { token, user, hydrated, hydrate } = useAuthStore();

  useEffect(() => {
    if (!hydrated) hydrate();
  }, [hydrated, hydrate]);

  useEffect(() => {
    if (!hydrated) return;
    if (!token || !user) {
      router.replace('/login');
      return;
    }
    // Egzekwowanie obszaru wg roli
    if (user.role === 'DEALER' && pathname.startsWith('/importer')) {
      router.replace('/dealer/aukcje');
    } else if (user.role !== 'DEALER' && pathname.startsWith('/dealer')) {
      router.replace('/importer/aukcje');
    }
  }, [hydrated, token, user, pathname, router]);

  if (!hydrated || !token || !user) {
    return (
      <div className="auth-bg">
        <Spin size="large" />
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
