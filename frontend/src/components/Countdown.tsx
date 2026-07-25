'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ClockCircleOutlined } from '@ant-design/icons';

const pad = (n: number) => String(n).padStart(2, '0');

interface Props {
  endAt?: string | null;
  /** Wywołane raz, gdy licznik osiągnie zero (np. do odświeżenia danych). */
  onExpire?: () => void;
  /** Rozmiar tekstu. */
  size?: 'small' | 'default' | 'large';
  /** Pokaż ikonę zegara. */
  icon?: boolean;
}

const FONT: Record<string, number> = { small: 12, default: 14, large: 22 };

/**
 * Żywy licznik odliczający do końca aukcji. W ostatnich 15 minutach pokazuje
 * sekundy (MM:SS) i wyróżnia czas kolorem; w ostatniej minucie pulsuje na czerwono.
 */
export default function Countdown({ endAt, onExpire, size = 'default', icon = true }: Props) {
  const [now, setNow] = useState<number>(() => Date.now());
  const firedRef = useRef(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!endAt) return <span style={{ color: '#8e8e93' }}>—</span>;

  const ms = new Date(endAt).getTime() - now;

  if (ms <= 0) {
    if (!firedRef.current) {
      firedRef.current = true;
      if (onExpire) setTimeout(onExpire, 0);
    }
    return <span style={{ color: '#8e8e93', fontSize: FONT[size] }}>Zakończona</span>;
  }
  // reset "fired", jeśli koniec został przesunięty w przyszłość (anti-sniping)
  if (firedRef.current) firedRef.current = false;

  const totalSec = Math.floor(ms / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;

  const URGENT = 15 * 60 * 1000; // 15 minut
  const CRITICAL = 60 * 1000; // 1 minuta
  const fontSize = FONT[size];

  // Ostatnie 15 minut — odliczanie z sekundami + wyróżnienie
  if (ms <= URGENT) {
    const cls = ms <= CRITICAL ? 'countdown-critical' : 'countdown-urgent';
    return (
      <span className={`countdown-chip ${cls}`} style={{ fontSize: fontSize + 1 }}>
        {icon && <ClockCircleOutlined />}
        {pad(m)}:{pad(s)}
      </span>
    );
  }

  // Powyżej 15 minut — zgrubny opis
  let label: string;
  if (d > 0) label = `${d} dni ${h} godz.`;
  else if (h > 0) label = `${h} godz. ${pad(m)} min`;
  else label = `${m} min`;

  return (
    <span style={{ fontSize, color: '#c7c7cc', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      {icon && <ClockCircleOutlined />}
      {label}
    </span>
  );
}
