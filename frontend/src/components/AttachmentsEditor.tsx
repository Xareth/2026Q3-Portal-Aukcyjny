'use client';

/**
 * Opis: Edytor załączników ogłoszenia (importer) — dodawanie/usuwanie dokumentów.
 * Pliki są potem widoczne i otwierane na aukcji (AttachmentsView).
 */
import React, { useState } from 'react';
import useSWR from 'swr';
import { List, Button, Upload, App, Typography, Empty, Spin, Popconfirm } from 'antd';
import { UploadOutlined, DeleteOutlined, DownloadOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';
import { fileIcon, fileSize } from '@/components/AttachmentsView';

const { Text, Paragraph } = Typography;

export default function AttachmentsEditor({ listingId }: { listingId: string }) {
  const { message } = App.useApp();
  const { data, isLoading, mutate } = useSWR<any[]>(`/listings/${listingId}/attachments`, fetcher);
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('files', file);
      await api.post(`/listings/${listingId}/attachments`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      message.success('Załącznik dodany');
      mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setUploading(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await api.delete(`/attachments/${id}`);
      mutate();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  if (isLoading) return <Spin />;
  const items = data || [];

  return (
    <div>
      <Paragraph type="secondary" style={{ fontSize: 13 }}>
        Dokumenty ogłoszenia (np. specyfikacja auta, dokumenty szkodowe). Są widoczne i otwierane także
        na aukcji przez dealerów. Dozwolone: PDF, obrazy, Word, Excel, TXT, CSV, ZIP (do 25 MB).
      </Paragraph>
      <Upload showUploadList={false} multiple beforeUpload={(f) => { upload(f as File); return false; }}>
        <Button type="primary" icon={<UploadOutlined />} loading={uploading} style={{ marginBottom: 16 }}>
          Dodaj załącznik
        </Button>
      </Upload>
      {items.length === 0 ? (
        <Empty description="Brak załączników" />
      ) : (
        <List
          dataSource={items}
          renderItem={(a) => (
            <List.Item
              actions={[
                <Button key="open" type="link" href={a.url} target="_blank" rel="noopener noreferrer" icon={<DownloadOutlined />}>
                  Otwórz
                </Button>,
                <Popconfirm
                  key="del"
                  title="Usunąć załącznik?"
                  okText="Usuń"
                  cancelText="Anuluj"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => remove(a.id)}
                >
                  <Button type="text" danger icon={<DeleteOutlined />} />
                </Popconfirm>,
              ]}
            >
              <List.Item.Meta
                avatar={fileIcon(a.mimeType, a.originalName)}
                title={<a href={a.url} target="_blank" rel="noopener noreferrer">{a.originalName}</a>}
                description={<Text type="secondary" style={{ fontSize: 12 }}>{fileSize(a.size)}</Text>}
              />
            </List.Item>
          )}
        />
      )}
    </div>
  );
}
