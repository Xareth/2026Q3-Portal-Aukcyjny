'use client';

/**
 * Opis: Widok szkód komunikacyjnych (dealer/importer) — opis, kwota i zdjęcia (tylko odczyt).
 */
import React from 'react';
import { Card, Image, Tag, Typography, Empty, Space } from 'antd';
import { WarningOutlined } from '@ant-design/icons';
import { formatPLN } from '@/lib/format';

const { Text } = Typography;

export default function DamagesView({ damages }: { damages: any[] }) {
  if (!damages || damages.length === 0) {
    return <Empty description="Brak zgłoszonych szkód" />;
  }

  const total = damages.reduce((s, d) => s + (Number(d.kwota) || 0), 0);

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <Text type="secondary">Łączna szacowana kwota szkód: </Text>
        <Text strong style={{ color: '#ff9f0a' }}>{formatPLN(total)}</Text>
      </div>
      {damages.map((d, i) => (
        <Card key={d.id} size="small" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <Text strong><WarningOutlined style={{ color: '#ff9f0a' }} /> Szkoda {i + 1}</Text>
              <div style={{ marginTop: 4 }}>
                <Text>{d.opis || <Text type="secondary">bez opisu</Text>}</Text>
              </div>
            </div>
            {d.kwota != null && <Tag color="orange" style={{ fontSize: 14 }}>{formatPLN(Number(d.kwota))}</Tag>}
          </div>
          {(d.photos || []).length > 0 && (
            <div style={{ marginTop: 10 }}>
              <Space wrap>
                <Image.PreviewGroup>
                  {d.photos.map((p: any) => (
                    <Image key={p.id} src={p.url} width={96} height={72} style={{ objectFit: 'cover', borderRadius: 6 }} />
                  ))}
                </Image.PreviewGroup>
              </Space>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
