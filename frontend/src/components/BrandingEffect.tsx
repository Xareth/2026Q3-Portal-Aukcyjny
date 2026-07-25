/**
 * Opis: Ustawia dynamicznie tytuł karty i favicon na podstawie brandingu portalu. Renderuje null.
 */
'use client';

import { useEffect } from 'react';
import { useBranding } from '@/lib/useBranding';

export default function BrandingEffect() {
  const b = useBranding();

  useEffect(() => {
    if (b.portalName) document.title = b.portalName;
  }, [b.portalName]);

  useEffect(() => {
    if (!b.faviconUrl) return;
    let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = b.faviconUrl;
  }, [b.faviconUrl]);

  return null;
}
