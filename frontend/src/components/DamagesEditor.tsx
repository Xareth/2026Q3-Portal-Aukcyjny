'use client';

/**
 * Opis: Edytor szkód komunikacyjnych ogłoszenia (importer). Każda szkoda: opis, kwota, zdjęcia.
 */
import React, { useState } from 'react';
import useSWR from 'swr';
import { Card, Input, InputNumber, Button, Space, Popconfirm, Upload, Image, App, Typography, Empty, Spin } from 'antd';
import { PlusOutlined, DeleteOutlined, UploadOutlined, WarningOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';

const { TextArea } = Input;
const { Text } = Typography;

function DamageRow({ damage, onChange }: { damage: any; onChange: () => void }) {
  const { message } = App.useApp();
  const [opis, setOpis] = useState(damage.opis || '');
  const [kwota, setKwota] = useState<number | null>(damage.kwota ?? null);
  const [uploading, setUploading] = useState(false);

  const patch = async (body: any) => {
    try {
      await api.patch(`/damages/${damage.id}`, body);
      onChange();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const uploadPhotos = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('files', file);
      await api.post(`/damages/${damage.id}/photos`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      onChange();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setUploading(false);
    }
  };

  const deletePhoto = async (photoId: string) => {
    try {
      await api.delete(`/damage-photos/${photoId}`);
      onChange();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/damages/${damage.id}`);
      onChange();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  return (
    <Card
      size="small"
      style={{ marginBottom: 12 }}
      title={<span><WarningOutlined style={{ color: '#ff9f0a' }} /> Szkoda</span>}
      extra={
        <Popconfirm title="Usunąć szkodę?" description="Zdjęcia szkody też zostaną usunięte." okText="Usuń" okButtonProps={{ danger: true }} onConfirm={remove}>
          <Button type="text" size="small" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      }
    >
      <Space align="start" style={{ width: '100%' }} wrap>
        <div style={{ flex: 1, minWidth: 260 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>Opis szkody</Text>
          <TextArea
            rows={2}
            value={opis}
            onChange={(e) => setOpis(e.target.value)}
            onBlur={() => opis !== (damage.opis || '') && patch({ opis })}
            placeholder="np. Rysa na tylnym zderzaku, wgniecenie drzwi..."
            style={{ marginTop: 4 }}
          />
        </div>
        <div style={{ width: 180 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>Kwota szkody (zł)</Text>
          <InputNumber
            style={{ width: '100%', marginTop: 4 }}
            min={0}
            value={kwota}
            onChange={setKwota}
            onBlur={() => (kwota ?? null) !== (damage.kwota ?? null) && patch({ kwota })}
            placeholder="0"
          />
        </div>
      </Space>

      <div style={{ marginTop: 12 }}>
        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>Zdjęcia szkody</Text>
        <Space wrap>
          <Image.PreviewGroup>
            {(damage.photos || []).map((p: any) => (
              <div key={p.id} style={{ position: 'relative' }}>
                <Image src={p.url} width={80} height={60} style={{ objectFit: 'cover', borderRadius: 6 }} />
                <Button
                  size="small"
                  danger
                  type="primary"
                  icon={<DeleteOutlined />}
                  onClick={() => deletePhoto(p.id)}
                  style={{ position: 'absolute', top: 2, right: 2, opacity: 0.85, padding: '0 4px', height: 20 }}
                />
              </div>
            ))}
          </Image.PreviewGroup>
          <Upload showUploadList={false} accept=".jpg,.jpeg,.png,.webp,.avif" multiple beforeUpload={(f) => { uploadPhotos(f as File); return false; }}>
            <Button icon={<UploadOutlined />} loading={uploading} style={{ height: 60 }}>Dodaj zdjęcia</Button>
          </Upload>
        </Space>
      </div>
    </Card>
  );
}

export default function DamagesEditor({ listingId }: { listingId: string }) {
  const { message } = App.useApp();
  const { data, isLoading, mutate } = useSWR<any[]>(`/listings/${listingId}/damages`, fetcher);
  const [adding, setAdding] = useState(false);

  if (isLoading) return <Spin />;
  const damages = data || [];

  const addDamage = async () => {
    setAdding(true);
    try {
      await api.post(`/listings/${listingId}/damages`, { opis: '', kwota: null });
      mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setAdding(false);
    }
  };

  return (
    <div>
      <Button type="primary" icon={<PlusOutlined />} loading={adding} onClick={addDamage} style={{ marginBottom: 16 }}>
        Dodaj szkodę
      </Button>
      {damages.length === 0 ? (
        <Empty description="Brak zgłoszonych szkód" />
      ) : (
        damages.map((d) => <DamageRow key={d.id} damage={d} onChange={mutate} />)
      )}
    </div>
  );
}
