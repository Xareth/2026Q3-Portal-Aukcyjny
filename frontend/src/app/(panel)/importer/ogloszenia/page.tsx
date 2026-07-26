'use client';

/**
 * Opis: Stara lista ogłoszeń została scalona z aukcjami w jeden lejek
 * (/importer/aukcje). Ten indeks przekierowuje, zachowując stare linki.
 */
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Spin } from 'antd';

export default function ListingsIndexRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/importer/aukcje');
  }, [router]);
  return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;
}
