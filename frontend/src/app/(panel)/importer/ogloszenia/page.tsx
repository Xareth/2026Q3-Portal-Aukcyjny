'use client';

/**
 * Opis: Lista ogłoszeń importera — wyszukiwanie, filtr statusu, tabela z akcjami.
 */
import React, { useState } from 'react';
import useSWR from 'swr';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Table, Tag, Typography, Button, Input, Select, Space, Spin, Alert } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CarOutlined, PlusOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import { formatPLN, formatNumber, LISTING_STATUS, AUCTION_STATUS } from '@/lib/format';

const { Title, Text } = Typography;

const STATUS_OPTIONS = [
  { value: '', label: 'Wszystkie statusy' },
  { value: 'DRAFT', label: 'Szkic' },
  { value: 'PUBLISHED', label: 'Opublikowane' },
  { value: 'ARCHIVED', label: 'Zarchiwizowane' },
];

interface Photo {
  id: string;
  url: string;
  isMain: boolean;
}

interface ListingRow {
  id: string;
  status: string;
  vin: string;
  numerRejestracyjny: string | null;
  rokProdukcji: number | null;
  marka: string;
  model: string;
  wersja: string | null;
  przebieg: number | null;
  rodzajPaliwa: string | null;
  cenaBrutto: number | null;
  createdAt: string;
  photos: Photo[];
  auction: { id: string; status: string; endAt: string } | null;
  _count: { photos: number };
}

export default function ImporterListingsPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (search) params.set('search', search);
  const qs = params.toString();
  const { data, error, isLoading } = useSWR<ListingRow[]>(`/listings${qs ? `?${qs}` : ''}`, fetcher);

  const columns: ColumnsType<ListingRow> = [
    {
      title: 'Zdjęcie',
      key: 'photo',
      width: 90,
      render: (_, r) => {
        const url = r.photos?.[0]?.url;
        return url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" style={{ width: 64, height: 44, objectFit: 'cover', borderRadius: 6 }} />
        ) : (
          <div
            style={{
              width: 64, height: 44, borderRadius: 6, display: 'flex', alignItems: 'center',
              justifyContent: 'center', background: 'rgba(255,255,255,0.06)',
            }}
          >
            <CarOutlined style={{ fontSize: 20, color: '#98989d' }} />
          </div>
        );
      },
    },
    {
      title: 'Pojazd',
      key: 'vehicle',
      render: (_, r) => (
        <div>
          <Text strong>
            {r.marka} {r.model}
          </Text>
          {r.wersja ? <Text type="secondary"> {r.wersja}</Text> : null}
          <div style={{ fontSize: 12, color: '#98989d' }}>{r.rokProdukcji || '—'}</div>
        </div>
      ),
    },
    {
      title: 'VIN',
      dataIndex: 'vin',
      key: 'vin',
      render: (vin: string) => <Text style={{ fontSize: 12 }}>{vin}</Text>,
    },
    {
      title: 'Przebieg',
      dataIndex: 'przebieg',
      key: 'przebieg',
      align: 'right',
      render: (v: number | null) => formatNumber(v, 'km'),
    },
    {
      title: 'Cena brutto',
      dataIndex: 'cenaBrutto',
      key: 'cenaBrutto',
      align: 'right',
      render: (v: number | null) => formatPLN(v),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (s: string) => {
        const meta = LISTING_STATUS[s];
        return <Tag color={meta?.color}>{meta?.label || s}</Tag>;
      },
    },
    {
      title: 'Aukcja',
      key: 'auction',
      render: (_, r) => {
        if (!r.auction) return <Text type="secondary">—</Text>;
        const meta = AUCTION_STATUS[r.auction.status as keyof typeof AUCTION_STATUS];
        return (
          <Link href={`/importer/aukcje/${r.auction.id}`}>
            <Tag color={meta?.color}>{meta?.label || r.auction.status}</Tag>
          </Link>
        );
      },
    },
    {
      title: '',
      key: 'action',
      align: 'right',
      render: (_, r) => (
        <Button size="small" onClick={() => router.push(`/importer/ogloszenia/${r.id}`)}>
          Edytuj
        </Button>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <Title level={3} style={{ marginTop: 0 }}>
          Ogłoszenia
        </Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push('/importer/ogloszenia/nowe')}>
          Nowe ogłoszenie
        </Button>
      </div>

      <Space style={{ marginBottom: 16 }} wrap>
        <Input.Search
          placeholder="Szukaj (marka, model, VIN...)"
          allowClear
          style={{ width: 280 }}
          onSearch={(v) => setSearch(v)}
        />
        <Select
          value={status}
          options={STATUS_OPTIONS}
          style={{ width: 200 }}
          onChange={(v) => setStatus(v)}
        />
      </Space>

      {isLoading ? (
        <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />
      ) : error ? (
        <Alert type="error" message="Nie udało się pobrać ogłoszeń" />
      ) : (
        <Table<ListingRow>
          rowKey="id"
          columns={columns}
          dataSource={data || []}
          pagination={{ pageSize: 20, hideOnSinglePage: true }}
        />
      )}
    </div>
  );
}
