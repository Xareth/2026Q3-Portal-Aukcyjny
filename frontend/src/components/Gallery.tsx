'use client';

import React, { useState } from 'react';
import { Image, Empty } from 'antd';
import { CarOutlined, ExpandOutlined } from '@ant-design/icons';

interface Photo {
  id: string;
  url: string;
  isMain?: boolean;
}

/** Wysokość dużego zdjęcia (px). */
const HERO_HEIGHT = 460;

/**
 * Galeria zdjęć: duże zdjęcie + pasek miniatur.
 * Kliknięcie dużego zdjęcia otwiera pełnoekranową galerię z przechodzeniem
 * strzałkami w lewo/prawo. Podgląd steruje osobny, „bezgłowy" PreviewGroup —
 * duże zdjęcie i miniatury są tylko wyzwalaczami, więc nie ładujemy wszystkich
 * pełnych zdjęć naraz w widoku strony.
 */
export default function Gallery({ photos }: { photos: Photo[] }) {
  const [active, setActive] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);

  if (!photos || photos.length === 0) {
    return (
      <div style={{ height: HERO_HEIGHT, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--surface)', borderRadius: 12 }}>
        <Empty image={<CarOutlined style={{ fontSize: 56, color: 'var(--icon-placeholder)' }} />} description="Brak zdjęć" />
      </div>
    );
  }

  // Nie wychodź poza zakres, gdyby liczba zdjęć się zmieniła.
  const idx = Math.min(active, photos.length - 1);

  const openPreview = () => setPreviewOpen(true);

  return (
    <div>
      {/* Duże zdjęcie — wyzwalacz pełnoekranowej galerii */}
      <div
        role="button"
        tabIndex={0}
        aria-label="Powiększ zdjęcie"
        onClick={openPreview}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openPreview();
          }
        }}
        style={{
          position: 'relative', borderRadius: 12, overflow: 'hidden',
          background: 'var(--surface-sunken)', cursor: 'zoom-in',
        }}
      >
        <img
          src={photos[idx].url}
          alt=""
          style={{ width: '100%', height: HERO_HEIGHT, objectFit: 'cover', display: 'block' }}
        />
        {/* Podpowiedź, że zdjęcie się powiększa */}
        <span
          aria-hidden
          style={{
            position: 'absolute', right: 12, bottom: 12, display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '5px 10px', borderRadius: 8, fontSize: 12, color: '#fff',
            background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)', pointerEvents: 'none',
          }}
        >
          <ExpandOutlined />
          {photos.length > 1 ? `${idx + 1} / ${photos.length}` : 'Powiększ'}
        </span>
      </div>

      {/* Pasek miniatur — wybór aktywnego zdjęcia */}
      {photos.length > 1 && (
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          {photos.map((p, i) => (
            <div
              key={p.id}
              role="button"
              tabIndex={0}
              aria-label={`Pokaż zdjęcie ${i + 1}`}
              onClick={() => setActive(i)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActive(i);
                }
              }}
              style={{
                width: 72, height: 54, borderRadius: 8, overflow: 'hidden', cursor: 'pointer',
                border: i === idx ? '2px solid #0a84ff' : '2px solid transparent',
                flexShrink: 0,
              }}
            >
              <img src={p.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          ))}
        </div>
      )}

      {/* Bezgłowy PreviewGroup: pełnoekranowa galeria z nawigacją lewo/prawo.
          Nic nie renderuje w treści strony — pojawia się dopiero po otwarciu. */}
      <Image.PreviewGroup
        items={photos.map((p) => p.url)}
        preview={{
          open: previewOpen,
          current: idx,
          onChange: (cur) => setActive(cur),
          onOpenChange: (open, info) => {
            setPreviewOpen(open);
            // Po zamknięciu utrzymaj miniaturę na ostatnio oglądanym zdjęciu.
            if (!open) setActive(info.current);
          },
        }}
      />
    </div>
  );
}
