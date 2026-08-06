'use client';

import React from 'react';
import useSWR from 'swr';
import { useRouter } from 'next/navigation';
import { Table, Tag, Typography, Spin, Alert, Button } from 'antd';
import { fetcher } from '@/lib/swr';
import { formatPLN, AUCTION_STATUS, BID_OUTCOME } from '@/lib/format';
import Countdown from '@/components/Countdown';

const { Title, Text } = Typography;

export default function MyBidsPage() {
  const router = useRouter();
  const { data, error, isLoading } = useSWR('/my/bids', fetcher, { refreshInterval: 15000 });

  if (isLoading) return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;
  if (error) return <Alert type="error" message="Nie udało się pobrać ofert" />;

  const columns = [
    {
      title: 'Pojazd',
      key: 'vehicle',
      render: (_: any, r: any) => (
        <div>
          <Text strong>{r.listing.marka} {r.listing.model}</Text>
          <div><Text type="secondary" style={{ fontSize: 12 }}>{r.listing.wersja} · {r.listing.rokProdukcji}</Text></div>
        </div>
      ),
    },
    {
      title: 'Twoja najlepsza',
      dataIndex: 'myBestBid',
      key: 'myBestBid',
      render: (v: number) => <Text strong>{formatPLN(v)}</Text>,
    },
    {
      title: 'Najwyższa w aukcji',
      dataIndex: 'currentHighest',
      key: 'currentHighest',
      render: (v: number) => formatPLN(v),
    },
    {
      title: 'Wynik',
      dataIndex: 'outcome',
      key: 'outcome',
      render: (o: keyof typeof BID_OUTCOME) => <Tag color={BID_OUTCOME[o].color}>{BID_OUTCOME[o].label}</Tag>,
    },
    {
      title: 'Status aukcji',
      dataIndex: 'status',
      key: 'status',
      render: (s: keyof typeof AUCTION_STATUS) => <Tag color={AUCTION_STATUS[s].color}>{AUCTION_STATUS[s].label}</Tag>,
    },
    {
      title: 'Pozostało',
      dataIndex: 'endAt',
      key: 'endAt',
      render: (v: string, r: any) => (r.status === 'ACTIVE' ? <Countdown endAt={v} size="small" /> : '—'),
    },
    {
      title: '',
      key: 'action',
      render: (_: any, r: any) => (
        <Button size="small" onClick={() => router.push(`/dealer/aukcje/${r.auctionId}?wroc=oferty`)}>Otwórz</Button>
      ),
    },
  ];

  return (
    <div>
      <Title level={3} style={{ marginTop: 0 }}>Moje oferty</Title>
      <Table
        rowKey="auctionId"
        dataSource={data || []}
        columns={columns}
        pagination={false}
        locale={{ emptyText: 'Nie złożyłeś jeszcze żadnej oferty' }}
      />
    </div>
  );
}
