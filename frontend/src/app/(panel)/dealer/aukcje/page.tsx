'use client';

import React from 'react';
import useSWR from 'swr';
import { useRouter } from 'next/navigation';
import { Row, Col, Card, Tag, Typography, Statistic, Button, Empty, Spin, Alert } from 'antd';
import { FireOutlined, CarOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import { formatPLN, formatNumber, label, FUEL_LABELS } from '@/lib/format';
import Countdown from '@/components/Countdown';

const { Title, Text } = Typography;

export default function DealerAuctionsPage() {
  const router = useRouter();
  const { data, error, isLoading } = useSWR('/auctions/live', fetcher, { refreshInterval: 15000 });

  if (isLoading) return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;
  if (error) return <Alert type="error" message="Nie udało się pobrać aukcji" />;

  const auctions = data || [];

  return (
    <div>
      <Title level={3} style={{ marginTop: 0 }}>Aktywne aukcje</Title>
      <Text type="secondary">Licytujesz kwotę brutto. Widoczna jest tylko aktualnie najwyższa oferta.</Text>

      {auctions.length === 0 ? (
        <Empty style={{ marginTop: 60 }} description="Brak aktywnych aukcji" />
      ) : (
        <Row gutter={[16, 16]} style={{ marginTop: 20 }}>
          {auctions.map((a: any) => (
            <Col key={a.id} xs={24} sm={12} lg={8} xxl={6}>
              <Card
                hoverable
                className="vehicle-card"
                onClick={() => router.push(`/dealer/aukcje/${a.id}`)}
                cover={
                  a.listing.mainPhoto ? (
                    <img src={a.listing.mainPhoto} alt="" style={{ height: 180, objectFit: 'cover' }} />
                  ) : (
                    <div style={{ height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0a0a' }}>
                      <CarOutlined style={{ fontSize: 48, color: '#48484a' }} />
                    </div>
                  )
                }
                styles={{ body: { padding: 16 } }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Text strong style={{ fontSize: 16 }}>{a.listing.marka} {a.listing.model}</Text>
                  {a.amILeading ? <Tag color="green">Prowadzisz</Tag> : a.myBestBid ? <Tag color="orange">Przebity</Tag> : null}
                </div>
                <Text type="secondary" style={{ fontSize: 13 }}>{a.listing.wersja || ' '}</Text>

                <div style={{ marginTop: 6, fontSize: 13, color: '#98989d' }}>
                  {a.listing.rokProdukcji} · {formatNumber(a.listing.przebieg, 'km')} · {label(FUEL_LABELS, a.listing.rodzajPaliwa)} · {a.listing.moc} KM
                </div>

                <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between' }}>
                  <Statistic
                    title={<span style={{ fontSize: 12 }}><FireOutlined /> Najwyższa oferta</span>}
                    value={a.currentHighest ?? 0}
                    formatter={(v) => (a.currentHighest ? formatPLN(Number(v)) : 'brak ofert')}
                    valueStyle={{ fontSize: 18, color: '#0a84ff' }}
                  />
                </div>

                <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#98989d' }}>
                  <Countdown endAt={a.endAt} size="small" />
                  <span>min. następna: {a.minNextBid ? formatPLN(a.minNextBid) : '—'}</span>
                </div>

                <Button type="primary" block style={{ marginTop: 12 }}>Licytuj</Button>
              </Card>
            </Col>
          ))}
        </Row>
      )}
    </div>
  );
}
