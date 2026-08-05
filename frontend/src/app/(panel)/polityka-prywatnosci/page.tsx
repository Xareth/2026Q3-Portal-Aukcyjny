'use client';

/**
 * Opis: Polityka prywatności portalu — dokument wymagany przy przetwarzaniu
 * danych osobowych, na który powołuje się Regulamin.
 * Treść ustawia administrator w Ustawieniach → Polityka prywatności.
 */
import React from 'react';
import useSWR from 'swr';
import { Card, Typography, Spin, Empty } from 'antd';
import { SafetyCertificateOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import { formatDateTime } from '@/lib/format';

const { Title, Text, Paragraph } = Typography;

export default function PolitykaPrywatnosciPage() {
  const { data, isLoading } = useSWR<{ politykaPrywatnosci: string; updatedAt: string | null }>(
    '/settings/polityka-prywatnosci',
    fetcher,
  );

  return (
    <div style={{ maxWidth: 860, margin: '0 auto' }}>
      <Title level={1} style={{ marginTop: 0, fontSize: 28 }}>
        <SafetyCertificateOutlined /> Polityka prywatności
      </Title>
      {data?.updatedAt && data.politykaPrywatnosci && (
        <Text type="secondary" style={{ fontSize: 12 }}>
          Ostatnia aktualizacja: {formatDateTime(data.updatedAt)}
        </Text>
      )}
      <Card className="apple-card" style={{ marginTop: 12 }}>
        {isLoading ? (
          <Spin size="large" style={{ display: 'block', margin: '40px auto' }} />
        ) : data?.politykaPrywatnosci ? (
          <Paragraph style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{data.politykaPrywatnosci}</Paragraph>
        ) : (
          <Empty description="Polityka prywatności nie została jeszcze uzupełniona" />
        )}
      </Card>
    </div>
  );
}
