'use client';

/**
 * Opis: Podgląd regulaminu portalu dla wszystkich zalogowanych użytkowników.
 * Treść ustawia administrator w Ustawieniach → Regulamin.
 */
import React from 'react';
import useSWR from 'swr';
import { Card, Typography, Spin, Empty } from 'antd';
import { FileTextOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import { formatDateTime } from '@/lib/format';

const { Title, Text, Paragraph } = Typography;

export default function RegulaminPage() {
  const { data, isLoading } = useSWR<{ regulamin: string; updatedAt: string | null }>('/settings/regulamin', fetcher);

  return (
    <div style={{ maxWidth: 860, margin: '0 auto' }}>
      <Title level={3} style={{ marginTop: 0 }}>
        <FileTextOutlined /> Regulamin
      </Title>
      {data?.updatedAt && (
        <Text type="secondary" style={{ fontSize: 12 }}>Ostatnia aktualizacja: {formatDateTime(data.updatedAt)}</Text>
      )}
      <Card className="apple-card" style={{ marginTop: 12 }}>
        {isLoading ? (
          <Spin size="large" style={{ display: 'block', margin: '40px auto' }} />
        ) : data?.regulamin ? (
          <Paragraph style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{data.regulamin}</Paragraph>
        ) : (
          <Empty description="Regulamin nie został jeszcze uzupełniony" />
        )}
      </Card>
    </div>
  );
}
