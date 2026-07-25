'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Spin } from 'antd';
import { useAuthStore } from '@/stores/authStore';

export default function Home() {
  const router = useRouter();
  const hydrate = useAuthStore((s) => s.hydrate);

  useEffect(() => {
    hydrate();
    const token = typeof window !== 'undefined' ? localStorage.getItem('portal_token') : null;
    const userRaw = typeof window !== 'undefined' ? localStorage.getItem('portal_user') : null;
    if (!token || !userRaw) {
      router.replace('/login');
      return;
    }
    const user = JSON.parse(userRaw);
    router.replace(user.role === 'DEALER' ? '/dealer/aukcje' : '/importer/aukcje');
  }, [router, hydrate]);

  return (
    <div className="auth-bg">
      <Spin size="large" />
    </div>
  );
}
