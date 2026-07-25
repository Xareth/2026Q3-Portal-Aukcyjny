'use client';

import React, { useMemo, useState } from 'react';
import useSWR from 'swr';
import { useRouter } from 'next/navigation';
import { Table, Tag, Typography, Segmented, Button, Spin, Alert, Space } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { fetcher } from '@/lib/swr';
import { formatPLN, formatDateTime, AUCTION_STATUS } from '@/lib/format';
import Countdown from '@/components/Countdown';
import type { AuctionStatus } from '@/types';

const { Title, Text } = Typography;

type StatusFilter = 'ALL' | AuctionStatus;

const STATUS_OPTIONS: { label: string; value: StatusFilter }[] = [
  { label: 'Wszystkie', value: 'ALL' },
  { label: 'Trwa', value: 'ACTIVE' },
  { label: 'Zakończona', value: 'ENDED' },
  { label: 'Rozstrzygnięta', value: 'AWARDED' },
  { label: 'Zaplanowana', value: 'SCHEDULED' },
  { label: 'Szkic', value: 'DRAFT' },
  { label: 'Anulowana', value: 'CANCELLED' },
];

interface AuctionRow {
  id: string;
  status: AuctionStatus;
  storedStatus: AuctionStatus;
  startAt: string;
  endAt: string;
  cenaWywolawcza: number | null;
  minPostapienie: number;
  bidsCount: number;
  currentHighest: number | null;
  awardedBidId: string | null;
  awardedAt: string | null;
  listing: {
    id: string;
    marka: string;
    model: string;
    wersja: string | null;
    rokProdukcji: number | null;
    przebieg: number | null;
    rodzajPaliwa: string | null;
    skrzyniaRodzaj: string | null;
    moc: number | null;
    vin: string;
    cenaBrutto: number | null;
    mainPhoto: string | null;
  };
}

export default function ImporterAuctionsPage() {
  const router = useRouter();
  const { data, error, isLoading } = useSWR('/auctions', fetcher, { refreshInterval: 15000 });
  const [status, setStatus] = useState<StatusFilter>('ALL');

  const auctions: AuctionRow[] = useMemo(() => data || [], [data]);
  const filtered = useMemo(
    () => (status === 'ALL' ? auctions : auctions.filter((a) => a.status === status)),
    [auctions, status],
  );

  const columns: ColumnsType<AuctionRow> = [
    {
      title: 'Pojazd',
      key: 'vehicle',
      render: (_, a) => (
        <div>
          <Text strong>
            {a.listing.marka} {a.listing.model}
          </Text>
          {a.listing.wersja ? <Text type="secondary"> {a.listing.wersja}</Text> : null}
          <div style={{ fontSize: 12, color: '#98989d' }}>{a.listing.rokProdukcji || '—'}</div>
        </div>
      ),
    },
    {
      title: 'VIN',
      dataIndex: ['listing', 'vin'],
      key: 'vin',
      render: (vin: string) => <Text style={{ fontSize: 12 }}>{vin}</Text>,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (s: AuctionStatus) => {
        const meta = AUCTION_STATUS[s];
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: 'Liczba ofert',
      dataIndex: 'bidsCount',
      key: 'bidsCount',
      align: 'right',
    },
    {
      title: 'Najwyższa oferta',
      dataIndex: 'currentHighest',
      key: 'currentHighest',
      align: 'right',
      render: (v: number | null) => (v != null ? formatPLN(v) : 'brak'),
    },
    {
      title: 'Koniec',
      key: 'endAt',
      render: (_, a) => (
        <div>
          <div>{formatDateTime(a.endAt)}</div>
          {a.status === 'ACTIVE' ? <Countdown endAt={a.endAt} size="small" /> : null}
        </div>
      ),
    },
    {
      title: '',
      key: 'action',
      align: 'right',
      render: (_, a) => (
        <Button type="primary" size="small" onClick={() => router.push(`/importer/aukcje/${a.id}`)}>
          Otwórz
        </Button>
      ),
    },
  ];

  if (isLoading) return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;
  if (error) return <Alert type="error" message="Nie udało się pobrać aukcji" />;

  return (
    <div>
      <Title level={3} style={{ marginTop: 0 }}>
        Aukcje
      </Title>

      <Space style={{ marginBottom: 16 }}>
        <Segmented<StatusFilter>
          options={STATUS_OPTIONS}
          value={status}
          onChange={(v) => setStatus(v)}
        />
      </Space>

      <Table<AuctionRow>
        rowKey="id"
        columns={columns}
        dataSource={filtered}
        pagination={{ pageSize: 20, hideOnSinglePage: true }}
      />
    </div>
  );
}
