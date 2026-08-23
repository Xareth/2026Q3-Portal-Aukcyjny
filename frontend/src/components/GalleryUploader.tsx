'use client';

/**
 * Opis: Uploader galerii zdjęć ogłoszenia. Ręczny upload przez FormData,
 * ustawianie zdjęcia głównego i usuwanie. Po każdej operacji wywołuje onChange().
 */
import React, { useState } from 'react';
import { Upload, Button, Image, Tag, Popconfirm, App, Empty } from 'antd';
import type { UploadProps } from 'antd';
import { UploadOutlined, StarFilled, StarOutlined, DeleteOutlined } from '@ant-design/icons';
import api, { apiError } from '@/lib/api';

interface Photo {
  id: string;
  url: string;
  isMain?: boolean;
  order?: number;
}

interface GalleryUploaderProps {
  listingId: string;
  photos: Photo[];
  onChange: () => void;
}

export default function GalleryUploader({ listingId, photos, onChange }: GalleryUploaderProps) {
  const { message } = App.useApp();
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const sorted = [...(photos || [])].sort((a, b) => {
    if (a.isMain && !b.isMain) return -1;
    if (!a.isMain && b.isMain) return 1;
    return (a.order ?? 0) - (b.order ?? 0);
  });

  const uploadFile = async (file: File) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('files', file);
      await api.post(`/listings/${listingId}/photos`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      message.success('Zdjęcie dodane');
      onChange();
    } catch (e) {
      message.error(apiError(e, 'Nie udało się dodać zdjęcia'));
    } finally {
      setUploading(false);
    }
  };

  const uploadProps: UploadProps = {
    multiple: true,
    showUploadList: false,
    // Dokładnie te formaty przyjmuje backend (core/utils/fileType.ts IMAGE_FAMILIES).
    // 'image/*' obiecywało HEIC z iPhone'a i GIF-y, które serwer i tak odrzucał.
    accept: '.jpg,.jpeg,.png,.webp,.avif',
    // Ręczny upload przez FormData — zwracamy false, by wyłączyć domyślny request.
    beforeUpload: (file) => {
      void uploadFile(file as unknown as File);
      return false;
    },
  };

  const setMain = async (photoId: string) => {
    setBusyId(photoId);
    try {
      await api.patch(`/photos/${photoId}/main`);
      message.success('Ustawiono zdjęcie główne');
      onChange();
    } catch (e) {
      message.error(apiError(e, 'Nie udało się ustawić zdjęcia głównego'));
    } finally {
      setBusyId(null);
    }
  };

  const removePhoto = async (photoId: string) => {
    setBusyId(photoId);
    try {
      await api.delete(`/photos/${photoId}`);
      message.success('Zdjęcie usunięte');
      onChange();
    } catch (e) {
      message.error(apiError(e, 'Nie udało się usunąć zdjęcia'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <Upload {...uploadProps}>
        <Button icon={<UploadOutlined />} loading={uploading}>
          Dodaj zdjęcia
        </Button>
      </Upload>

      {sorted.length === 0 ? (
        <Empty description="Brak zdjęć" style={{ marginTop: 24 }} />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
            gap: 16,
            marginTop: 16,
          }}
        >
          <Image.PreviewGroup>
            {sorted.map((p) => (
              <div
                key={p.id}
                style={{
                  border: '1px solid var(--hairline-strong)',
                  borderRadius: 8,
                  overflow: 'hidden',
                  position: 'relative',
                }}
              >
                <div style={{ position: 'relative', paddingTop: '66%' }}>
                  <Image
                    src={p.url}
                    alt=""
                    style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                    wrapperStyle={{ position: 'absolute', inset: 0 }}
                  />
                </div>
                {p.isMain && (
                  <Tag color="gold" style={{ position: 'absolute', top: 6, left: 6, margin: 0 }}>
                    <StarFilled /> Główne
                  </Tag>
                )}
                <div style={{ display: 'flex', gap: 8, padding: 8 }}>
                  <Button
                    size="small"
                    icon={p.isMain ? <StarFilled /> : <StarOutlined />}
                    disabled={p.isMain || busyId === p.id}
                    onClick={() => setMain(p.id)}
                  >
                    Główne
                  </Button>
                  <Popconfirm
                    title="Usunąć zdjęcie?"
                    okText="Usuń"
                    cancelText="Anuluj"
                    onConfirm={() => removePhoto(p.id)}
                  >
                    <Button size="small" danger icon={<DeleteOutlined />} loading={busyId === p.id} />
                  </Popconfirm>
                </div>
              </div>
            ))}
          </Image.PreviewGroup>
        </div>
      )}
    </div>
  );
}
