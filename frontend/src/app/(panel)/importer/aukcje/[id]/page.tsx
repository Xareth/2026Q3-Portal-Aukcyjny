'use client';

import React, { useState, use, useEffect, useRef } from 'react';
import useSWR from 'swr';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import {
  Row, Col, Card, Tag, Typography, Button, Spin, Alert, App, Tabs, Table, Empty,
  Popconfirm, Modal, Form, DatePicker, InputNumber, Descriptions, Space, Timeline,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ArrowLeftOutlined, EditOutlined, PlayCircleOutlined, StopOutlined, RedoOutlined } from '@ant-design/icons';
import Countdown from '@/components/Countdown';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';
import { formatPLN, formatDateTime, AUCTION_STATUS } from '@/lib/format';
import type { AuctionStatus } from '@/types';
import Gallery from '@/components/Gallery';
import VehicleSpecs from '@/components/VehicleSpecs';
import EquipmentView from '@/components/EquipmentView';
import DamagesView from '@/components/DamagesView';
import AttachmentsView from '@/components/AttachmentsView';

const { Title, Text } = Typography;

interface AuctionEvent {
  id: string;
  type: string;
  message: string;
  amount: number | null;
  actorName: string | null;
  createdAt: string;
}

function historyColor(type: string): string {
  switch (type) {
    case 'AWARDED': return 'green';
    case 'BID': return 'green';
    case 'CANCELLED': return 'red';
    case 'LISTING_EDIT': return 'purple';
    case 'ENDED':
    case 'EXTENDED':
    case 'RELISTED':
    case 'STARTED': return 'blue';
    default: return 'gray';
  }
}

function HistoryTimeline({ events }: { events: AuctionEvent[] }) {
  if (!events || events.length === 0) return <Empty description="Brak zdarzeń w historii" />;
  return (
    <Timeline
      items={events.map((e) => ({
        color: historyColor(e.type),
        children: (
          <div>
            <Text>{e.message}</Text>
            <div style={{ fontSize: 12, color: '#98989d' }}>
              {formatDateTime(e.createdAt)}{e.actorName ? ` · ${e.actorName}` : ''}
            </div>
          </div>
        ),
      }))}
    />
  );
}

interface Bid {
  id: string;
  amount: number;
  createdAt: string;
  isAwarded: boolean;
  dealer: { id: string; fullName: string; companyName: string; email: string; phone: string };
}

interface AuctionDetail {
  id: string;
  status: AuctionStatus;
  storedStatus: AuctionStatus;
  startAt: string;
  endAt: string;
  cenaWywolawcza: number | null;
  minPostapienie: number;
  antiSnipingMinutes: number;
  awardedBidId: string | null;
  awardedAt: string | null;
  listing: any;
  bids: Bid[];
}

interface ScheduleForm {
  startAt: dayjs.Dayjs;
  endAt: dayjs.Dayjs;
  cenaWywolawcza: number | null;
  minPostapienie: number;
  antiSnipingMinutes: number;
}

export default function ImporterAuctionDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { message } = App.useApp();
  const { data, error, isLoading, mutate } = useSWR(`/auctions/${id}`, fetcher, { refreshInterval: 10000 });
  const { data: history } = useSWR(`/auctions/${id}/history`, fetcher, { refreshInterval: 15000 });
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form] = Form.useForm<ScheduleForm>();

  // Flash najnowszego wiersza oferty, gdy pojawi się nowa oferta
  const [flashBidId, setFlashBidId] = useState<string | null>(null);
  const prevTop = useRef<string | null>(null);
  useEffect(() => {
    const top = (data as AuctionDetail | undefined)?.bids?.[0]?.id ?? null;
    if (prevTop.current !== null && top && top !== prevTop.current) {
      setFlashBidId(top);
      const t = setTimeout(() => setFlashBidId(null), 2200);
      prevTop.current = top;
      return () => clearTimeout(t);
    }
    prevTop.current = top;
  }, [data]);

  if (isLoading) return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;
  if (error) return <Alert type="error" message="Nie udało się pobrać aukcji" />;

  const a = data as AuctionDetail;
  const statusMeta = AUCTION_STATUS[a.status];
  const isFinal = a.status === 'AWARDED' || a.status === 'CANCELLED';
  const canStart = a.storedStatus === 'DRAFT' || a.storedStatus === 'SCHEDULED';
  const winningBid = a.bids.find((b) => b.isAwarded);

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      await mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const start = () =>
    runAction(async () => {
      await api.post(`/auctions/${id}/start`);
      message.success('Aukcja została uruchomiona/zaplanowana');
    });

  const cancel = () =>
    runAction(async () => {
      await api.post(`/auctions/${id}/cancel`);
      message.success('Aukcja anulowana');
    });

  const award = (bidId: string) =>
    runAction(async () => {
      await api.post(`/auctions/${id}/award`, { bidId });
      message.success('Wybrano zwycięzcę aukcji');
    });

  const relist = () =>
    runAction(async () => {
      await api.post(`/auctions/${id}/relist`);
      message.success('Aukcja wystawiona ponownie — licytacja trwa');
    });

  const canRelist = a.status === 'ENDED' || a.status === 'CANCELLED';

  const openEdit = () => {
    form.setFieldsValue({
      startAt: dayjs(a.startAt),
      endAt: dayjs(a.endAt),
      cenaWywolawcza: a.cenaWywolawcza,
      minPostapienie: a.minPostapienie,
      antiSnipingMinutes: a.antiSnipingMinutes,
    });
    setEditOpen(true);
  };

  const saveSchedule = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      await api.patch(`/auctions/${id}`, {
        startAt: values.startAt.toISOString(),
        endAt: values.endAt.toISOString(),
        cenaWywolawcza: values.cenaWywolawcza,
        minPostapienie: values.minPostapienie,
        antiSnipingMinutes: values.antiSnipingMinutes,
      });
      message.success('Harmonogram zaktualizowany');
      setEditOpen(false);
      await mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  const bidColumns: ColumnsType<Bid> = [
    {
      title: 'Lp',
      key: 'lp',
      width: 56,
      render: (_, __, index) => index + 1,
    },
    {
      title: 'Dealer',
      key: 'dealer',
      render: (_, b) => (
        <div>
          <Text strong>{b.dealer.companyName}</Text>
          <div style={{ fontSize: 12, color: '#98989d' }}>{b.dealer.fullName}</div>
          <div style={{ fontSize: 12, color: '#98989d' }}>
            {b.dealer.email} · {b.dealer.phone}
          </div>
        </div>
      ),
    },
    {
      title: 'Kwota brutto',
      dataIndex: 'amount',
      key: 'amount',
      align: 'right',
      render: (amount: number, b) =>
        b.id === winningBid?.id || amount === a.bids[0]?.amount ? (
          <Text strong>{formatPLN(amount)}</Text>
        ) : (
          formatPLN(amount)
        ),
    },
    {
      title: 'Złożono',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (d: string) => formatDateTime(d),
    },
    {
      title: '',
      key: 'action',
      align: 'right',
      render: (_, b) =>
        b.isAwarded ? (
          <Tag color="gold">Zwycięzca</Tag>
        ) : (
          <Popconfirm
            title="Wybrać tę ofertę jako zwycięską?"
            description="Aukcja zostanie rozstrzygnięta."
            okText="Zaakceptuj"
            cancelText="Anuluj"
            onConfirm={() => award(b.id)}
            disabled={isFinal}
          >
            <Button type="primary" size="small" disabled={isFinal}>
              Zaakceptuj (zwycięzca)
            </Button>
          </Popconfirm>
        ),
    },
  ];

  return (
    <div>
      <Button
        icon={<ArrowLeftOutlined />}
        type="text"
        onClick={() => router.push('/importer/aukcje')}
        style={{ marginBottom: 12 }}
      >
        Wróć do aukcji
      </Button>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <Title level={3} style={{ margin: 0 }}>
          {a.listing.marka} {a.listing.model}{' '}
          <Text type="secondary" style={{ fontSize: 16 }}>
            {a.listing.wersja}
          </Text>
        </Title>
        <Tag color={statusMeta.color} style={{ fontSize: 14, padding: '2px 10px' }}>
          {statusMeta.label}
        </Tag>
      </div>

      {a.status === 'AWARDED' && (
        <Alert
          type="success"
          showIcon
          style={{ marginTop: 16 }}
          message="Aukcja rozstrzygnięta"
          description={
            winningBid
              ? `Zwycięzca: ${winningBid.dealer.companyName} (${winningBid.dealer.fullName}) — ${formatPLN(winningBid.amount)}`
              : undefined
          }
        />
      )}

      <Row gutter={[20, 20]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={15}>
          <Gallery photos={a.listing.photos || []} />
        </Col>

        <Col xs={24} lg={9}>
          <Card title="Zarządzanie aukcją" className="apple-card">
            <Descriptions column={1} size="small">
              <Descriptions.Item label="Start">{formatDateTime(a.startAt)}</Descriptions.Item>
              <Descriptions.Item label="Koniec">{formatDateTime(a.endAt)}</Descriptions.Item>
              {a.status === 'ACTIVE' && (
                <Descriptions.Item label="Pozostało">
                  <Countdown endAt={a.endAt} onExpire={() => mutate()} />
                </Descriptions.Item>
              )}
              <Descriptions.Item label="Cena wywoławcza">{formatPLN(a.cenaWywolawcza)}</Descriptions.Item>
              <Descriptions.Item label="Min. postąpienie">{formatPLN(a.minPostapienie)}</Descriptions.Item>
              <Descriptions.Item label="Przedłużanie (anti-sniping)">
                {a.antiSnipingMinutes > 0 ? `${a.antiSnipingMinutes} min` : 'wyłączone'}
              </Descriptions.Item>
              <Descriptions.Item label="Liczba ofert">{a.bids.length}</Descriptions.Item>
            </Descriptions>

            <Space direction="vertical" style={{ width: '100%', marginTop: 8 }}>
              {canStart && (
                <Button type="primary" block icon={<PlayCircleOutlined />} loading={busy} onClick={start}>
                  Uruchom/Zaplanuj
                </Button>
              )}

              {canRelist && (
                <Popconfirm
                  title="Wystawić ponownie?"
                  description="Utworzy nowy cykl aukcji z tymi samymi parametrami (cena, postąpienie, anti-sniping, czas trwania). Poprzednie oferty zostaną wyczyszczone."
                  okText="Wystaw ponownie"
                  cancelText="Wróć"
                  onConfirm={relist}
                >
                  <Button type="primary" block icon={<RedoOutlined />} loading={busy}>
                    Wystaw ponownie
                  </Button>
                </Popconfirm>
              )}

              <Button block icon={<EditOutlined />} onClick={openEdit}>
                Edytuj
              </Button>

              {!isFinal && (
                <Popconfirm
                  title="Anulować aukcję?"
                  description="Tej operacji nie można cofnąć."
                  okText="Anuluj aukcję"
                  cancelText="Wróć"
                  okButtonProps={{ danger: true }}
                  onConfirm={cancel}
                >
                  <Button danger block icon={<StopOutlined />} loading={busy}>
                    Anuluj aukcję
                  </Button>
                </Popconfirm>
              )}
            </Space>
          </Card>
        </Col>
      </Row>

      <Card title="Oferty" className="apple-card" style={{ marginTop: 20 }}>
        {a.bids.length === 0 ? (
          <Empty description="Brak ofert" />
        ) : (
          <Table<Bid>
            rowKey="id"
            columns={bidColumns}
            dataSource={a.bids}
            pagination={false}
            rowClassName={(b) => (b.id === flashBidId ? 'row-flash' : '')}
          />
        )}
      </Card>

      <Card className="apple-card" style={{ marginTop: 20 }}>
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
            {
              key: 'history',
              label: `Historia${history?.length ? ` (${history.length})` : ''}`,
              children: <HistoryTimeline events={history || []} />,
            },
          ]}
        />
      </Card>

      <Modal
        title="Edytuj harmonogram"
        open={editOpen}
        onCancel={() => setEditOpen(false)}
        onOk={saveSchedule}
        confirmLoading={saving}
        okText="Zapisz"
        cancelText="Anuluj"
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="startAt"
            label="Start aukcji"
            rules={[{ required: true, message: 'Podaj datę rozpoczęcia' }]}
          >
            <DatePicker showTime style={{ width: '100%' }} format="YYYY-MM-DD HH:mm" />
          </Form.Item>
          <Form.Item
            name="endAt"
            label="Koniec aukcji"
            rules={[{ required: true, message: 'Podaj datę zakończenia' }]}
          >
            <DatePicker showTime style={{ width: '100%' }} format="YYYY-MM-DD HH:mm" />
          </Form.Item>
          <Form.Item name="cenaWywolawcza" label="Cena wywoławcza (brutto)">
            <InputNumber<number>
              style={{ width: '100%' }}
              min={0}
              addonAfter="zł"
              formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}
              parser={(v) => Number((v || '').replace(/\s/g, ''))}
            />
          </Form.Item>
          <Form.Item
            name="minPostapienie"
            label="Min. postąpienie"
            rules={[{ required: true, message: 'Podaj minimalne postąpienie' }]}
          >
            <InputNumber<number>
              style={{ width: '100%' }}
              min={1}
              addonAfter="zł"
              formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}
              parser={(v) => Number((v || '').replace(/\s/g, ''))}
            />
          </Form.Item>
          <Form.Item
            name="antiSnipingMinutes"
            label="Przedłużanie na finiszu (anti-sniping)"
            tooltip="Oferta w ostatnich N minutach przesuwa koniec tak, by zostało N minut. 0 = wyłączone."
          >
            <InputNumber<number> style={{ width: '100%' }} min={0} max={120} addonAfter="min" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
