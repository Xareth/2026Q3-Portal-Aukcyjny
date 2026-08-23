'use client';

/**
 * Opis: Zapowiedzi (przedaukcje) — pojazdy, które importer planuje wystawić.
 * Licytacja jeszcze się nie zaczęła; lista ma pozwolić dealerowi zaplanować budżet.
 * Widoczne są wyłącznie zapowiedzi z grup mailingowych (marek) danego dealera.
 */
import React from 'react';
import useSWR from 'swr';
import { Row, Col, Card, Tag, Typography, Empty, Spin, Alert } from 'antd';
import { CarOutlined, CalendarOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import { formatNumber, formatDate, label, FUEL_LABELS } from '@/lib/format';

const { Title, Text } = Typography;

interface Announcement {
  id: string;
  plannedAt: string | null;
  listing: {
    marka: string;
    model: string;
    wersja: string | null;
    rokProdukcji: number | null;
    przebieg: number | null;
    rodzajPaliwa: string | null;
    moc: number | null;
    mainPhoto: string | null;
  };
}

/** Odstęp do planowanej daty słowami — to samo brzmienie co w e-mailu z raportem. */
function zaIle(plannedAt: string | null): string {
  if (!plannedAt) return 'termin do potwierdzenia';
  const dni = Math.ceil((new Date(plannedAt).getTime() - Date.now()) / 86_400_000);
  if (dni <= 0) return 'lada dzień';
  if (dni === 1) return 'jutro';
  if (dni < 14) return `za ${dni} dni`;
  if (dni < 60) {
    const tygodnie = Math.round(dni / 7);
    return `za ${tygodnie} ${tygodnie === 1 ? 'tydzień' : 'tygodnie'}`;
  }
  const miesiace = Math.round(dni / 30);
  return `za ${miesiace} ${miesiace === 1 ? 'miesiąc' : miesiace < 5 ? 'miesiące' : 'miesięcy'}`;
}

export default function DealerAnnouncementsPage() {
  const { data, error, isLoading } = useSWR<Announcement[]>('/auctions/announcements', fetcher, {
    refreshInterval: 60000,
  });

  if (isLoading) return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;

  const items = data || [];

  return (
    <div>
      <Title level={1} style={{ marginTop: 0, fontSize: 28 }}>Planowane aukcje</Title>
      <Text type="secondary">
        Pojazdy zapowiedziane przez importera. Licytacja jeszcze nie ruszyła — o starcie powiadomimy osobno.
      </Text>

      {error && (
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 16 }}
          message="Nie udało się odświeżyć zapowiedzi"
          description="Sprawdź połączenie i odśwież stronę."
        />
      )}

      {items.length === 0 && !error ? (
        <Empty
          style={{ marginTop: 60 }}
          description="Brak zapowiedzi. Pojawią się tutaj, gdy importer zaplanuje aukcję w Twoich markach."
        />
      ) : (
        <Row gutter={[16, 16]} style={{ marginTop: 20 }}>
          {items.map((a) => (
            <Col key={a.id} xs={24} sm={12} lg={8} xxl={6}>
              <Card
                className="vehicle-card"
                cover={
                  a.listing.mainPhoto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.listing.mainPhoto} alt="" style={{ height: 180, objectFit: 'cover' }} />
                  ) : (
                    <div style={{ height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--surface-sunken)' }}>
                      <CarOutlined style={{ fontSize: 48, color: 'var(--icon-placeholder)' }} />
                    </div>
                  )
                }
                styles={{ body: { padding: 16 } }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <Text strong style={{ fontSize: 16 }}>{a.listing.marka} {a.listing.model}</Text>
                  <Tag color="purple" style={{ marginInlineEnd: 0 }}>Zapowiedź</Tag>
                </div>
                <Text type="secondary" style={{ fontSize: 13 }}>{a.listing.wersja || ' '}</Text>

                <div style={{ marginTop: 6, fontSize: 13, color: '#98989d' }}>
                  {a.listing.rokProdukcji ?? '—'} · {formatNumber(a.listing.przebieg, 'km')} ·{' '}
                  {label(FUEL_LABELS, a.listing.rodzajPaliwa)} · {a.listing.moc ?? '—'} KM
                </div>

                <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CalendarOutlined style={{ color: '#0a84ff' }} />
                  <div>
                    <Text strong>{zaIle(a.plannedAt)}</Text>
                    <div style={{ fontSize: 12, color: '#98989d' }}>
                      {a.plannedAt ? `planowany termin: ${formatDate(a.plannedAt)}` : 'termin zostanie podany'}
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
          ))}
        </Row>
      )}
    </div>
  );
}
