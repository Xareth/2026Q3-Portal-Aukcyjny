'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Spin } from 'antd';
import { useAuthStore } from '@/stores/authStore';

export default function Home() {
  const router = useRouter();
  const { user, hydrated, hydrate } = useAuthStore();

  // Sesja żyje w ciasteczku httpOnly, więc o zalogowaniu decyduje odpowiedź serwera.
  useEffect(() => {
    if (!hydrated) hydrate();
  }, [hydrated, hydrate]);

  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    router.replace(user.role === 'DEALER' ? '/dealer/aukcje' : '/importer/aukcje');
  }, [hydrated, user, router]);

  return (
    <div className="auth-bg">
      <Spin size="large" />
    </div>
  );
}
