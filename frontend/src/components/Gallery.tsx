'use client';

import React, { useState } from 'react';
import { Image, Empty } from 'antd';
import { CarOutlined } from '@ant-design/icons';

interface Photo {
  id: string;
  url: string;
  isMain?: boolean;
}

/** Galeria zdjęć: duże zdjęcie + miniatury (z podglądem grupowym). */
export default function Gallery({ photos }: { photos: Photo[] }) {
  const [active, setActive] = useState(0);

  if (!photos || photos.length === 0) {
    return (
      <div style={{ height: 320, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#1c1c1e', borderRadius: 12 }}>
        <Empty image={<CarOutlined style={{ fontSize: 56, color: '#48484a' }} />} description="Brak zdjęć" />
      </div>
    );
  }

  return (
    <div>
      <Image.PreviewGroup>
        <div style={{ borderRadius: 12, overflow: 'hidden', background: '#0a0a0a' }}>
          <Image
            src={photos[active].url}
            alt=""
            width="100%"
            height={360}
            style={{ objectFit: 'cover' }}
          />
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          {photos.map((p, i) => (
            <div
              key={p.id}
              onClick={() => setActive(i)}
              style={{
                width: 72, height: 54, borderRadius: 8, overflow: 'hidden', cursor: 'pointer',
                border: i === active ? '2px solid #0a84ff' : '2px solid transparent',
              }}
            >
              {/* Miniatura klikalna do zmiany głównego widoku; podgląd pełny przez PreviewGroup */}
              <img src={p.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          ))}
        </div>
      </Image.PreviewGroup>
    </div>
  );
}
