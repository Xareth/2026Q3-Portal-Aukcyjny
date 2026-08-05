'use client';

/**
 * Opis: Widok załączników ogłoszenia (dealer/importer) — lista dokumentów do
 * otwarcia/pobrania. Pliki serwowane pod /uploads (nowa karta).
 */
import React from 'react';
import { List, Typography, Empty, Button } from 'antd';
import {
  FilePdfOutlined, FileImageOutlined, FileWordOutlined, FileExcelOutlined,
  FileZipOutlined, FileTextOutlined, FileOutlined, DownloadOutlined,
} from '@ant-design/icons';

const { Text } = Typography;

export function fileIcon(mime?: string | null, name?: string) {
  const m = (mime || '').toLowerCase();
  const n = (name || '').toLowerCase();
  if (m.includes('pdf') || n.endsWith('.pdf')) return <FilePdfOutlined style={{ color: '#ff453a', fontSize: 20 }} />;
  if (m.startsWith('image/')) return <FileImageOutlined style={{ color: '#0a84ff', fontSize: 20 }} />;
  if (m.includes('word') || n.endsWith('.doc') || n.endsWith('.docx')) return <FileWordOutlined style={{ color: '#0a84ff', fontSize: 20 }} />;
  if (m.includes('excel') || m.includes('spreadsheet') || m.includes('csv') || n.endsWith('.xls') || n.endsWith('.xlsx') || n.endsWith('.csv'))
    return <FileExcelOutlined style={{ color: '#34c759', fontSize: 20 }} />;
  if (m.includes('zip') || n.endsWith('.zip')) return <FileZipOutlined style={{ color: '#ffd60a', fontSize: 20 }} />;
  if (m.startsWith('text/')) return <FileTextOutlined style={{ color: '#98989d', fontSize: 20 }} />;
  return <FileOutlined style={{ color: '#98989d', fontSize: 20 }} />;
}

export function fileSize(bytes?: number | null) {
  if (bytes === null || bytes === undefined) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default function AttachmentsView({ attachments }: { attachments: any[] }) {
  if (!attachments || attachments.length === 0) return <Empty description="Brak załączników" />;
  return (
    <List
      dataSource={attachments}
      renderItem={(a) => (
        <List.Item
          actions={[
            <Button key="open" type="link" href={a.url} download={a.originalName} target="_blank" rel="noopener noreferrer" icon={<DownloadOutlined />}>
              Otwórz
            </Button>,
          ]}
        >
          <List.Item.Meta
            avatar={fileIcon(a.mimeType, a.originalName)}
            title={<a href={a.url} download={a.originalName} target="_blank" rel="noopener noreferrer">{a.originalName}</a>}
            description={<Text type="secondary" style={{ fontSize: 12 }}>{fileSize(a.size)}</Text>}
          />
        </List.Item>
      )}
    />
  );
}
