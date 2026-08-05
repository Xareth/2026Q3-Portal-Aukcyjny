'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Spin } from 'antd';
import { useAuthStore } from '@/stores/authStore';
import AppShell from '@/components/AppShell';

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, hydrated, hydrate } = useAuthStore();

  useEffect(() => {
    if (!hydrated) hydrate();
  }, [hydrated, hydrate]);

  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      // Zapamiętujemy, dokąd użytkownik zmierzał — link „Zostałeś przebity" z maila
      // prowadzi wprost do aukcji, a po wygaśnięciu sesji cel przepadał i dealer
      // lądował na ogólnej liście.
      const cel = pathname + window.location.search;
      router.replace(`/login?powrot=${encodeURIComponent(cel)}`);
      return;
    }
    // Egzekwowanie obszaru wg roli
    if (user.role === 'DEALER' && pathname.startsWith('/importer')) {
      router.replace('/dealer/aukcje');
    } else if (user.role !== 'DEALER' && pathname.startsWith('/dealer')) {
      router.replace('/importer/aukcje');
    }
  }, [hydrated, user, pathname, router]);

  if (!hydrated || !user) {
    return (
      <div className="auth-bg">
        <Spin size="large" />
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
