'use client';

/**
 * Opis: Zunifikowany lejek importera — jedna tabela łącząca ogłoszenia i aukcje
 * w jeden proces (od szkicu do rozstrzygnięcia). Na górze aukcje wymagające
 * uwagi/trwające, niżej ogłoszenia przygotowane, na dole zamknięte.
 */
import React, { useMemo, useState } from 'react';
import useSWR from 'swr';
import { useRouter } from 'next/navigation';
import { Table, Tag, Typography, Segmented, Button, Input, Space, Spin, Alert } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CarOutlined, PlusOutlined, TrophyOutlined, EditOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import { formatPLN, formatNumber, formatDateTime } from '@/lib/format';
import Countdown from '@/components/Countdown';

const { Title, Text } = Typography;

type Stage =
  | 'ENDED' | 'ACTIVE' | 'SCHEDULED' | 'PREAUCTION' | 'READY' | 'DRAFT'
  | 'AWARDED' | 'CANCELLED' | 'ARCHIVED';

// Metadane etapów lejka (kolejność = ranga z backendu).
const STAGE: Record<Stage, { label: string; color: string; group: FilterGroup }> = {
  ENDED: { label: 'Do rozstrzygnięcia', color: 'orange', group: 'attention' },
  ACTIVE: { label: 'Trwa licytacja', color: 'green', group: 'live' },
  SCHEDULED: { label: 'Zaplanowana', color: 'blue', group: 'scheduled' },
  PREAUCTION: { label: 'Zapowiedź', color: 'purple', group: 'announced' },
  READY: { label: 'Gotowe do aukcji', color: 'cyan', group: 'prep' },
  DRAFT: { label: 'Szkic', color: 'default', group: 'prep' },
  AWARDED: { label: 'Rozstrzygnięta', color: 'gold', group: 'closed' },
  CANCELLED: { label: 'Anulowana', color: 'red', group: 'closed' },
  ARCHIVED: { label: 'Zarchiwizowane', color: 'default', group: 'closed' },
};

type FilterGroup = 'attention' | 'live' | 'scheduled' | 'announced' | 'prep' | 'closed';
type FilterValue = 'ALL' | FilterGroup;

const FILTERS: { label: string; value: FilterValue }[] = [
  { label: 'Wszystko', value: 'ALL' },
  { label: 'Do decyzji', value: 'attention' },
  { label: 'Trwają', value: 'live' },
  { label: 'Zaplanowane', value: 'scheduled' },
  { label: 'Zapowiedzi', value: 'announced' },
  { label: 'Przygotowane', value: 'prep' },
  { label: 'Zamknięte', value: 'closed' },
];

interface PipelineRow {
  listingId: string;
  stage: Stage;
  stageRank: number;
  listing: {
    id: string;
    marka: string;
    model: string;
    wersja: string | null;
    rokProdukcji: number | null;
    przebieg: number | null;
    vin: string;
    status: string;
    cenaBrutto: number | null;
    mainPhoto: string | null;
  };
  auction: {
    id: string;
    status: Stage;
    startAt: string | null;
    endAt: string | null;
    plannedAt: string | null;
    targetAll: boolean;
    cenaWywolawcza: number | null;
    bidsCount: number;
    currentHighest: number | null;
    awardedAmount: number | null;
  } | null;
}

export default function ImporterPipelinePage() {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterValue>('ALL');
  const [search, setSearch] = useState('');

  const qs = search ? `?search=${encodeURIComponent(search)}` : '';
  const { data, error, isLoading } = useSWR<PipelineRow[]>(`/pipeline${qs}`, fetcher, { refreshInterval: 15000 });

  const rows = useMemo(() => data || [], [data]);

  // Liczniki grup do „chipsów" u góry.
  const counts = useMemo(() => {
    const c: Record<FilterGroup, number> = {
      attention: 0, live: 0, scheduled: 0, announced: 0, prep: 0, closed: 0,
    };
    for (const r of rows) c[STAGE[r.stage].group]++;
    return c;
  }, [rows]);

  const filtered = useMemo(
    () => (filter === 'ALL' ? rows : rows.filter((r) => STAGE[r.stage].group === filter)),
    [rows, filter],
  );

  const columns: ColumnsType<PipelineRow> = [
    {
      title: 'Zdjęcie',
      key: 'photo',
      width: 84,
      render: (_, r) => {
        const url = r.listing.mainPhoto;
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
            {r.listing.marka} {r.listing.model}
          </Text>
          {r.listing.wersja ? <Text type="secondary"> {r.listing.wersja}</Text> : null}
          <div style={{ fontSize: 12, color: '#98989d' }}>
            {r.listing.rokProdukcji || '—'} · {r.listing.vin}
          </div>
        </div>
      ),
    },
    {
      title: 'Etap',
      key: 'stage',
      width: 180,
      render: (_, r) => {
        const s = STAGE[r.stage];
        return (
          <div>
            <Tag color={s.color} style={{ fontWeight: 600 }}>{s.label}</Tag>
            {r.stage === 'ENDED' && (
              <div style={{ fontSize: 11, color: '#ff9f0a', marginTop: 2 }}>wymaga Twojej decyzji</div>
            )}
          </div>
        );
      },
    },
    {
      title: 'Oferty',
      key: 'bids',
      width: 80,
      align: 'right',
      render: (_, r) => (r.auction ? r.auction.bidsCount : <Text type="secondary">—</Text>),
    },
    {
      title: 'Cena / najwyższa',
      key: 'price',
      align: 'right',
      width: 170,
      render: (_, r) => {
        const a = r.auction;
        if (!a) {
          // Ogłoszenie bez aukcji — pokazujemy wycenę importera.
          return (
            <div>
              <Text>{formatPLN(r.listing.cenaBrutto)}</Text>
              <div style={{ fontSize: 11, color: '#98989d' }}>wycena</div>
            </div>
          );
        }
        if (r.stage === 'AWARDED') {
          return (
            <div>
              <Text strong style={{ color: '#d4b106' }}>{formatPLN(a.awardedAmount ?? a.currentHighest)}</Text>
              <div style={{ fontSize: 11, color: '#98989d' }}>sprzedano</div>
            </div>
          );
        }
        return (
          <div>
            {a.currentHighest != null ? (
              <Text strong style={{ color: '#0a84ff' }}>{formatPLN(a.currentHighest)}</Text>
            ) : (
              <Text type="secondary">brak ofert</Text>
            )}
            <div style={{ fontSize: 11, color: '#98989d' }}>wyw. {formatPLN(a.cenaWywolawcza)}</div>
          </div>
        );
      },
    },
    {
      title: 'Czas',
      key: 'time',
      width: 190,
      render: (_, r) => {
        const a = r.auction;
        if (!a) return <Text type="secondary">—</Text>;
        if (r.stage === 'ACTIVE') {
          return (
            <div>
              <Countdown endAt={a.endAt as string} size="small" />
              <div style={{ fontSize: 11, color: '#98989d' }}>do {formatDateTime(a.endAt)}</div>
            </div>
          );
        }
        if (r.stage === 'SCHEDULED') {
          return (
            <div>
              <Text>start</Text>
              <div style={{ fontSize: 11, color: '#98989d' }}>{formatDateTime(a.startAt)}</div>
            </div>
          );
        }
        if (r.stage === 'PREAUCTION') {
          return (
            <div>
              <Text>planowana</Text>
              <div style={{ fontSize: 11, color: '#98989d' }}>
                {a.plannedAt ? formatDateTime(a.plannedAt) : 'termin do ustalenia'}
              </div>
            </div>
          );
        }
        if (r.stage === 'ENDED') {
          return (
            <div>
              <Text type="warning">zakończona</Text>
              <div style={{ fontSize: 11, color: '#98989d' }}>{formatDateTime(a.endAt)}</div>
            </div>
          );
        }
        return <Text type="secondary">—</Text>;
      },
    },
    {
      title: '',
      key: 'action',
      align: 'right',
      width: 200,
      render: (_, r) => {
        if (r.auction) {
          const cta =
            r.stage === 'ENDED' ? 'Rozstrzygnij'
              : r.stage === 'AWARDED' ? 'Szczegóły'
                : r.stage === 'PREAUCTION' ? 'Otwórz zapowiedź'
                  : 'Otwórz aukcję';
          return (
            <Space>
              <Button
                size="small"
                icon={<EditOutlined />}
                onClick={() => router.push(`/importer/ogloszenia/${r.listingId}`)}
              />
              <Button
                type="primary"
                size="small"
                icon={<TrophyOutlined />}
                onClick={() => router.push(`/importer/aukcje/${r.auction!.id}`)}
              >
                {cta}
              </Button>
            </Space>
          );
        }
        // Ogłoszenie bez aukcji — edycja lub wystawienie na aukcję.
        return (
          <Space>
            <Button
              size="small"
              icon={<EditOutlined />}
              onClick={() => router.push(`/importer/ogloszenia/${r.listingId}`)}
            >
              Edytuj
            </Button>
            {r.stage === 'READY' && (
              <Button
                type="primary"
                size="small"
                onClick={() => router.push(`/importer/ogloszenia/${r.listingId}?tab=auction`)}
              >
                Wystaw
              </Button>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <Title level={3} style={{ marginTop: 0, marginBottom: 2 }}>
            Aukcje i ogłoszenia
          </Title>
          <Text type="secondary">Jeden proces — od szkicu ogłoszenia do rozstrzygnięcia aukcji.</Text>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push('/importer/ogloszenia/nowe')}>
          Nowe ogłoszenie
        </Button>
      </div>

      {/* Podsumowanie liczbowe grup */}
      <Space wrap style={{ margin: '16px 0 8px' }}>
        <Tag color="orange">Do decyzji: {counts.attention}</Tag>
        <Tag color="green">Trwają: {counts.live}</Tag>
        <Tag color="blue">Zaplanowane: {counts.scheduled}</Tag>
        <Tag color="purple">Zapowiedzi: {counts.announced}</Tag>
        <Tag color="cyan">Przygotowane: {counts.prep}</Tag>
        <Tag>Zamknięte: {counts.closed}</Tag>
      </Space>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        <Segmented<FilterValue> options={FILTERS} value={filter} onChange={(v) => setFilter(v)} />
        <Input.Search
          placeholder="Szukaj (marka, model, VIN...)"
          allowClear
          style={{ width: 280 }}
          onSearch={(v) => setSearch(v)}
        />
      </div>

      {isLoading ? (
        <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />
      ) : error ? (
        <Alert type="error" message="Nie udało się pobrać danych" />
      ) : (
        <Table<PipelineRow>
          rowKey="listingId"
          columns={columns}
          dataSource={filtered}
          pagination={{ pageSize: 25, hideOnSinglePage: true }}
          onRow={(r) => ({
            style: r.stage === 'ENDED' ? { background: 'rgba(255,159,10,0.07)' } : undefined,
          })}
        />
      )}
    </div>
  );
}
