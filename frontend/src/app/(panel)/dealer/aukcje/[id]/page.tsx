'use client';

import React, { useState, use, useEffect, useRef } from 'react';
import useSWR from 'swr';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Row, Col, Card, Tag, Typography, Statistic, Button, InputNumber, Divider,
  Spin, Alert, App, Descriptions, Result, Tabs,
} from 'antd';
import { ArrowLeftOutlined, ClockCircleOutlined, FireOutlined, TrophyOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';
import { formatPLN, formatAmountPlain, AUCTION_STATUS } from '@/lib/format';
import Gallery from '@/components/Gallery';
import VehicleSpecs from '@/components/VehicleSpecs';
import EquipmentView from '@/components/EquipmentView';
import DamagesView from '@/components/DamagesView';
import AttachmentsView from '@/components/AttachmentsView';
import AuctionHistoryTimeline from '@/components/AuctionHistoryTimeline';
import Countdown from '@/components/Countdown';

const { Title, Text } = Typography;

export default function DealerAuctionDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { message } = App.useApp();

  // Na tę stronę wchodzi się z dwóch list: „Aktywne aukcje" i „Moje oferty".
  // Bez tego powrót zawsze prowadził na listę aukcji, gubiąc kontekst tej drugiej.
  const zOfert = searchParams.get('wroc') === 'oferty';
  const powrotHref = zOfert ? '/dealer/moje-oferty' : '/dealer/aukcje';
  const powrotLabel = zOfert ? 'Wróć do moich ofert' : 'Wróć do aukcji';
  const { data, error, isLoading, mutate } = useSWR(`/auctions/${id}/view`, fetcher, { refreshInterval: 10000 });
  const { data: history } = useSWR(`/auctions/${id}/public-history`, fetcher, { refreshInterval: 15000 });
  const [amount, setAmount] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Flash, gdy pojawi się nowa (wyższa) najwyższa oferta
  const [flashSeq, setFlashSeq] = useState(0);
  const prevHighest = useRef<number | null>(null);
  useEffect(() => {
    const hi = data?.currentHighest ?? null;
    if (prevHighest.current !== null && hi !== null && hi > prevHighest.current) {
      setFlashSeq((s) => s + 1);
    }
    prevHighest.current = hi;
  }, [data?.currentHighest]);

  if (isLoading) return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;
  // Błąd pokazujemy tylko, gdy NIE mamy żadnych danych. Przy nieudanym odświeżeniu
  // (co 10 s) wcześniejsza wersja zastępowała całą stronę komunikatem, zabierając
  // dealerowi panel licytacji w trakcie trwającej aukcji.
  if (error && !data) return <Alert type="error" message="Nie udało się pobrać aukcji" />;

  const a = data;
  const isActive = a.status === 'ACTIVE';
  const statusMeta = AUCTION_STATUS[a.status as keyof typeof AUCTION_STATUS];

  const placeBid = async () => {
    if (!amount) return;
    if (a.minNextBid && amount < a.minNextBid) {
      message.error(`Minimalna oferta to ${formatPLN(a.minNextBid)}`);
      return;
    }
    setSubmitting(true);
    try {
      const { data: res } = await api.post(`/auctions/${id}/bids`, { amount });
      message.success('Oferta złożona — prowadzisz!');
      if (res?.extended) {
        message.info(`Aukcja przedłużona — do końca pozostało ${res.antiSnipingMinutes} min.`);
      }
      setAmount(null);
      mutate();
    } catch (e) {
      message.error(apiError(e, 'Nie udało się złożyć oferty'));
      mutate();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <Button icon={<ArrowLeftOutlined />} type="text" onClick={() => router.push(powrotHref)} style={{ marginBottom: 12 }}>
        {powrotLabel}
      </Button>

      {error && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="Nie udało się odświeżyć danych"
          description="Pokazane kwoty mogą być nieaktualne. Odśwież stronę przed złożeniem oferty."
        />
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <Title level={1} style={{ margin: 0, fontSize: 26 }}>
          {a.listing.marka} {a.listing.model} <Text type="secondary" style={{ fontSize: 16 }}>{a.listing.wersja}</Text>
        </Title>
        <Tag color={statusMeta.color} style={{ fontSize: 14, padding: '2px 10px' }}>{statusMeta.label}</Tag>
      </div>

      <Row gutter={[20, 20]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={15}>
          <Gallery photos={a.listing.photos || []} />
        </Col>

        <Col xs={24} lg={9}>
          <Card className="apple-card">
            {a.status === 'AWARDED' ? (
              <Result
                status={a.iWon ? 'success' : 'info'}
                icon={<TrophyOutlined />}
                title={a.iWon ? 'Wygrałeś tę aukcję!' : 'Aukcja rozstrzygnięta'}
                subTitle={a.iWon ? 'Importer skontaktuje się w sprawie finalizacji.' : 'Zwycięzcą został inny oferent.'}
              />
            ) : (
              <>
                <div key={flashSeq} className={flashSeq ? 'flash-pulse' : ''} style={{ padding: 4, margin: -4 }}>
                  <Statistic
                    title={<span><FireOutlined /> Aktualnie najwyższa oferta</span>}
                    value={a.currentHighest ?? 0}
                    formatter={(v) => (a.currentHighest ? formatPLN(Number(v)) : 'brak ofert')}
                    valueStyle={{ color: '#0a84ff', fontSize: 30 }}
                  />
                </div>

                {/* Zmiany ceny i statusu ogłaszane czytnikom ekranu */}
                <div aria-live="polite" aria-atomic="true" className="sr-only">
                  {`Najwyższa oferta: ${a.currentHighest ? formatPLN(a.currentHighest) : 'brak ofert'}. `}
                  {a.amILeading ? 'Prowadzisz w tej aukcji.' : a.myBestBid ? 'Twoja oferta została przebita.' : ''}
                </div>

                <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text type="secondary"><ClockCircleOutlined /> Pozostało</Text>
                  <Countdown endAt={a.endAt} size="large" onExpire={() => mutate()} />
                </div>
                <div style={{ marginTop: 6, display: 'flex', justifyContent: 'space-between' }}>
                  <Text type="secondary">Twoja najlepsza oferta</Text>
                  <Text strong>{a.myBestBid ? formatPLN(a.myBestBid) : '—'}</Text>
                </div>
                <div style={{ marginTop: 6, display: 'flex', justifyContent: 'space-between' }}>
                  <Text type="secondary">Twój status</Text>
                  {a.amILeading ? <Tag color="green">Prowadzisz</Tag> : a.myBestBid ? <Tag color="orange">Przebity</Tag> : <Tag>Brak oferty</Tag>}
                </div>

                <Divider style={{ margin: '16px 0' }} />

                {isActive ? (
                  <>
                    <Text type="secondary" style={{ fontSize: 13 }}>
                      Minimalna oferta: <b>{a.minNextBid ? formatPLN(a.minNextBid) : 'dowolna dodatnia'}</b>
                      {' '}(postąpienie {formatPLN(a.minPostapienie)})
                    </Text>
                    <div>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        Oferty przyjmujemy w pełnych złotych, w wielokrotnościach postąpienia.
                      </Text>
                    </div>
                    {a.antiSnipingMinutes > 0 && (
                      <div>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          <ClockCircleOutlined /> Oferta w ostatnich {a.antiSnipingMinutes} min przedłuża aukcję.
                        </Text>
                      </div>
                    )}
                    <InputNumber
                      style={{ width: '100%', marginTop: 8 }}
                      size="large"
                      min={a.minNextBid || 1}
                      step={a.minPostapienie}
                      precision={0}
                      value={amount}
                      onChange={setAmount}
                      addonAfter="zł brutto"
                      aria-label="Kwota oferty w złotych brutto"
                      placeholder={formatAmountPlain(a.minNextBid) || 'Kwota'}
                      formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}
                      parser={(v) => Number((v || '').replace(/\s/g, ''))}
                    />
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <Button onClick={() => setAmount(a.minNextBid || null)}>Min.</Button>
                      <Button type="primary" block loading={submitting} onClick={placeBid} disabled={a.amILeading}>
                        {a.amILeading ? 'Prowadzisz' : 'Złóż ofertę'}
                      </Button>
                    </div>
                    {a.amILeading && <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 6 }}>Już prowadzisz — poczekaj na ewentualne przebicie.</Text>}
                  </>
                ) : (
                  <Alert
                    type={a.amILeading ? 'success' : 'info'}
                    showIcon
                    message={
                      a.amILeading
                        ? 'Aukcja zakończona — prowadzisz'
                        : a.myBestBid
                          ? 'Aukcja zakończona — Twoja oferta została przebita'
                          : 'Aukcja nie przyjmuje obecnie ofert'
                    }
                    description={
                      a.myBestBid
                        ? `Twoja najwyższa oferta: ${formatPLN(a.myBestBid)}. Oczekuje na decyzję importera.`
                        : undefined
                    }
                  />
                )}
              </>
            )}
          </Card>
        </Col>
      </Row>

      <Card style={{ marginTop: 20 }} className="apple-card">
        <Tabs
          items={[
            {
              key: 'specs',
              label: 'Dane pojazdu',
              children: <VehicleSpecs listing={a.listing} />,
            },
            {
              key: 'eq',
              label: 'Wyposażenie',
              children: <EquipmentView equipment={a.listing.equipment || []} />,
            },
            ...((a.listing.damages || []).length > 0
              ? [{ key: 'damages', label: `Szkody (${a.listing.damages.length})`, children: <DamagesView damages={a.listing.damages} /> }]
              : []),
            ...((a.listing.attachments || []).length > 0
              ? [{ key: 'attachments', label: `Załączniki (${a.listing.attachments.length})`, children: <AttachmentsView attachments={a.listing.attachments} /> }]
              : []),
            ...((history || []).length > 0
              ? [{ key: 'history', label: 'Historia', children: <AuctionHistoryTimeline events={history} /> }]
              : []),
            ...(a.listing.opis
              ? [{ key: 'opis', label: 'Opis', children: <Descriptions column={1}><Descriptions.Item>{a.listing.opis}</Descriptions.Item></Descriptions> }]
              : []),
          ]}
        />
      </Card>
    </div>
  );
}
