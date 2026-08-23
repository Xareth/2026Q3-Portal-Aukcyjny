'use client';

import React from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import { Row, Col, Card, Tag, Typography, Statistic, Button, Empty, Spin, Alert } from 'antd';
import { FireOutlined, CarOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import { formatPLN, formatNumber, label, FUEL_LABELS } from '@/lib/format';
import Countdown from '@/components/Countdown';

const { Title, Text } = Typography;

export default function DealerAuctionsPage() {
  const { data, error, isLoading } = useSWR('/auctions/live', fetcher, { refreshInterval: 15000 });

  if (isLoading) return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;

  const auctions = data || [];

  return (
    <div>
      <Title level={1} style={{ marginTop: 0, fontSize: 28 }}>Aktywne aukcje</Title>
      <Text type="secondary">Licytujesz kwotę brutto. Widoczna jest tylko aktualnie najwyższa oferta.</Text>

      {/* Błąd odświeżania nie chowa listy — pokazujemy ostrzeżenie nad ostatnimi znanymi danymi. */}
      {error && (
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 16 }}
          message="Nie udało się odświeżyć danych"
          description={
            auctions.length
              ? 'Poniższe ceny mogą być nieaktualne. Odśwież stronę przed złożeniem oferty.'
              : 'Sprawdź połączenie i odśwież stronę.'
          }
        />
      )}

      {/* Zmiany cen ogłaszane czytnikom ekranu bez przerywania pracy użytkownika */}
      <div aria-live="polite" className="sr-only">
        {auctions.length
          ? `Aktywnych aukcji: ${auctions.length}.`
          : 'Brak aktywnych aukcji.'}
      </div>

      {auctions.length === 0 && !error ? (
        <Empty style={{ marginTop: 60 }} description="Brak aktywnych aukcji" />
      ) : (
        <Row gutter={[16, 16]} style={{ marginTop: 20 }}>
          {auctions.map((a: any) => (
            <Col key={a.id} xs={24} sm={12} lg={8} xxl={6}>
              {/* Prawdziwy link: działa Tab, Enter, Ctrl+klik i „kopiuj adres linku" */}
              <Link
                href={`/dealer/aukcje/${a.id}`}
                className="vehicle-card-link"
                aria-label={`${a.listing.marka} ${a.listing.model}${a.listing.wersja ? ` ${a.listing.wersja}` : ''} — otwórz szczegóły aukcji`}
              >
                <Card
                  hoverable
                  className="vehicle-card"
                  cover={
                    a.listing.mainPhoto ? (
                      <img src={a.listing.mainPhoto} alt="" style={{ height: 180, objectFit: 'cover' }} />
                    ) : (
                      <div style={{ height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--surface-sunken)' }}>
                        <CarOutlined style={{ fontSize: 48, color: 'var(--icon-placeholder)' }} />
                      </div>
                    )
                  }
                  styles={{ body: { padding: 16 } }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <Text strong style={{ fontSize: 16 }}>{a.listing.marka} {a.listing.model}</Text>
                    {a.amILeading ? <Tag color="green">Prowadzisz</Tag> : a.myBestBid ? <Tag color="orange">Przebity</Tag> : null}
                  </div>
                  <Text type="secondary" style={{ fontSize: 13 }}>{a.listing.wersja || ' '}</Text>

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

                  {/* Wizualne wezwanie do działania; nawigację obsługuje otaczający link */}
                  <Button type="primary" block style={{ marginTop: 12 }} tabIndex={-1} aria-hidden>
                    Licytuj
                  </Button>
                </Card>
              </Link>
            </Col>
          ))}
        </Row>
      )}
    </div>
  );
}
