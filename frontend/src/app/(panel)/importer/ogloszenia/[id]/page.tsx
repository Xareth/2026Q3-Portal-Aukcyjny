'use client';

/**
 * Opis: Edycja ogłoszenia. Zakładki: dane pojazdu, wyposażenie, zdjęcia, aukcja.
 * Nagłówek ze zmianą statusu i usuwaniem.
 */
import React, { useMemo, useState, use } from 'react';
import useSWR from 'swr';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Typography, Tabs, Tag, Button, Dropdown, Popconfirm, Spin, Alert, App, Card,
  Descriptions, Form, DatePicker, InputNumber, Switch, Space, Segmented,
} from 'antd';
import type { MenuProps } from 'antd';
import { ArrowLeftOutlined, DeleteOutlined, DownOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';
import { formatPLN, formatDateTime, LISTING_STATUS, AUCTION_STATUS } from '@/lib/format';
import ListingForm from '@/components/ListingForm';
import EquipmentEditor, { equipmentMapToArray } from '@/components/EquipmentEditor';
import GalleryUploader from '@/components/GalleryUploader';
import DamagesEditor from '@/components/DamagesEditor';
import AttachmentsEditor from '@/components/AttachmentsEditor';
import MailingGroupsField from '@/components/MailingGroupsField';

const { Title, Text } = Typography;

interface EquipmentItem {
  id: string;
  value: string;
  fieldId: string;
  field: { id: string; code: string; name: string; type: string; group: { id: string; name: string; order: number } };
}

const STATUS_MENU: { key: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; label: string }[] = [
  { key: 'DRAFT', label: 'Szkic' },
  { key: 'PUBLISHED', label: 'Opublikowane' },
  { key: 'ARCHIVED', label: 'Zarchiwizowane' },
];

/**
 * Formularz wystawienia pojazdu — w dwóch trybach.
 *
 * „Aukcja" to klasyczne wystawienie z harmonogramem licytacji. „Przedaukcja" to
 * sama zapowiedź: pojazd z orientacyjnym terminem, bez licytacji, o którym dealerzy
 * dostają raport z wyprzedzeniem. Harmonogram można dodać później — wtedy zapowiedź
 * zamienia się w normalną aukcję.
 */
function CreateAuctionForm({ listing, onCreated }: { listing: any; onCreated: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [tryb, setTryb] = useState<'auction' | 'preauction'>('auction');
  const [dlaWszystkich, setDlaWszystkich] = useState(true);

  const przedaukcja = tryb === 'preauction';

  const handleFinish = async (values: any) => {
    setSubmitting(true);
    try {
      await api.post('/auctions', {
        listingId: listing.id,
        preAuction: przedaukcja,
        plannedAt: przedaukcja ? (values.plannedAt as dayjs.Dayjs).toISOString() : undefined,
        startAt: !przedaukcja ? (values.startAt as dayjs.Dayjs).toISOString() : undefined,
        endAt: !przedaukcja ? (values.endAt as dayjs.Dayjs).toISOString() : undefined,
        cenaWywolawcza: values.cenaWywolawcza != null ? Number(values.cenaWywolawcza) : undefined,
        minPostapienie: Number(values.minPostapienie),
        antiSnipingMinutes: Number(values.antiSnipingMinutes),
        autostart: !przedaukcja && !!values.autostart,
        targetAll: dlaWszystkich,
        targetMakeIds: dlaWszystkich ? undefined : (values.targetMakeIds ?? []),
      });
      message.success(przedaukcja ? 'Zapowiedź utworzona' : 'Aukcja utworzona');
      onCreated();
    } catch (e) {
      message.error(apiError(e, przedaukcja ? 'Nie udało się utworzyć zapowiedzi' : 'Nie udało się utworzyć aukcji'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card size="small" title="Wystaw pojazd" style={{ maxWidth: 560 }}>
      <Segmented<'auction' | 'preauction'>
        block
        value={tryb}
        onChange={(v) => setTryb(v)}
        options={[
          { label: 'Aukcja', value: 'auction' },
          { label: 'Przedaukcja (zapowiedź)', value: 'preauction' },
        ]}
        style={{ marginBottom: 16 }}
      />

      {przedaukcja && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Zapowiedź bez licytacji"
          description="Dealerzy z wybranych grup zobaczą pojazd na liście zapowiedzi i dostaną raport w progach ustawionych w konfiguracji portalu (domyślnie 60 i 30 dni przed terminem). Harmonogram licytacji dodasz później."
        />
      )}

      <Form
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        initialValues={{
          // Zaokrąglamy w górę: cena brutto bywa z groszami, a aukcja przyjmuje
          // wyłącznie pełne złote (siatka postąpień). Bez tego formularz podstawiał
          // wartość, którą serwer sam odrzucał.
          cenaWywolawcza: listing.cenaBrutto != null ? Math.ceil(Number(listing.cenaBrutto)) : undefined,
          minPostapienie: 500,
          antiSnipingMinutes: 5,
          autostart: false,
          targetMakeIds: [],
        }}
      >
        {przedaukcja ? (
          <Form.Item
            name="plannedAt"
            label="Planowany termin aukcji"
            rules={[{ required: true, message: 'Podaj planowany termin' }]}
            tooltip="Orientacyjna data — służy do zapowiedzi i wyliczenia, kiedy wysłać raport. Nie uruchamia licytacji."
          >
            <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" />
          </Form.Item>
        ) : (
          <>
            <Form.Item name="startAt" label="Początek" rules={[{ required: true, message: 'Podaj datę początku' }]}>
              <DatePicker showTime style={{ width: '100%' }} format="YYYY-MM-DD HH:mm" />
            </Form.Item>
            <Form.Item name="endAt" label="Koniec" rules={[{ required: true, message: 'Podaj datę końca' }]}>
              <DatePicker showTime style={{ width: '100%' }} format="YYYY-MM-DD HH:mm" />
            </Form.Item>
          </>
        )}

        <Form.Item
          name="cenaWywolawcza"
          label={przedaukcja ? 'Orientacyjna cena wywoławcza (zł)' : 'Cena wywoławcza (zł)'}
          rules={przedaukcja ? [] : [{ required: true, message: 'Podaj cenę wywoławczą' }]}
          tooltip="Pełne złote — od tej kwoty liczona jest siatka postąpień."
        >
          <InputNumber style={{ width: '100%' }} min={0} precision={0} />
        </Form.Item>
        <Form.Item
          name="minPostapienie"
          label="Minimalne postąpienie (zł)"
          rules={[{ required: true, message: 'Podaj postąpienie' }]}
        >
          {/* min=1: postąpienie 0 znosiłoby obowiązek przebijania oferty */}
          <InputNumber style={{ width: '100%' }} min={1} precision={0} />
        </Form.Item>
        {!przedaukcja && (
          <Form.Item
            name="antiSnipingMinutes"
            label="Przedłużanie na finiszu (anti-sniping, min)"
            tooltip="Oferta w ostatnich N minutach przesuwa koniec tak, by zostało N minut. 0 = wyłączone."
          >
            <InputNumber style={{ width: '100%' }} min={0} max={120} addonAfter="min" />
          </Form.Item>
        )}

        <Form.Item
          label="Widoczna dla wszystkich dealerów"
          tooltip="Wyłącz, aby skierować ofertę tylko do dealerów handlujących wybranymi markami. Pozostali jej nie zobaczą i nie dostaną maila."
        >
          <Switch checked={dlaWszystkich} onChange={setDlaWszystkich} />
        </Form.Item>
        {!dlaWszystkich && (
          <Form.Item
            name="targetMakeIds"
            label="Grupy mailingowe (marki)"
            rules={[{ required: true, message: 'Wybierz co najmniej jedną markę' }]}
          >
            <MailingGroupsField placeholder="np. Toyota, KGM…" />
          </Form.Item>
        )}

        {!przedaukcja && (
          <Form.Item name="autostart" label="Autostart" valuePropName="checked">
            <Switch />
          </Form.Item>
        )}
        <Form.Item>
          <Button type="primary" htmlType="submit" loading={submitting}>
            {przedaukcja ? 'Utwórz zapowiedź' : 'Utwórz aukcję'}
          </Button>
        </Form.Item>
      </Form>
    </Card>
  );
}

export default function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') === 'auction' ? 'auction' : 'vehicle';
  const { message } = App.useApp();
  const { data: listing, error, isLoading, mutate } = useSWR(`/listings/${id}`, fetcher);

  const [savingVehicle, setSavingVehicle] = useState(false);
  const [savingEquipment, setSavingEquipment] = useState(false);
  const [statusChanging, setStatusChanging] = useState(false);

  // Mapa fieldId→value dla edytora wyposażenia.
  const initialEquipment = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const e of (listing?.equipment || []) as EquipmentItem[]) {
      map[e.fieldId ?? e.field?.id] = e.value;
    }
    return map;
  }, [listing]);

  const [equipment, setEquipment] = useState<Record<string, string>>({});
  const [equipmentReady, setEquipmentReady] = useState(false);

  // Inicjalizacja stanu wyposażenia po wczytaniu ogłoszenia.
  React.useEffect(() => {
    if (listing && !equipmentReady) {
      setEquipment(initialEquipment);
      setEquipmentReady(true);
    }
  }, [listing, equipmentReady, initialEquipment]);

  if (isLoading) return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;
  if (error) return <Alert type="error" message="Nie udało się pobrać ogłoszenia" />;
  if (!listing) return <Alert type="warning" message="Ogłoszenie nie istnieje" />;

  const saveVehicle = async (values: any) => {
    setSavingVehicle(true);
    try {
      await api.patch(`/listings/${id}`, values);
      message.success('Zapisano dane pojazdu');
      mutate();
    } catch (e) {
      message.error(apiError(e, 'Nie udało się zapisać'));
    } finally {
      setSavingVehicle(false);
    }
  };

  const saveEquipment = async () => {
    setSavingEquipment(true);
    try {
      await api.put(`/listings/${id}/equipment`, { equipment: equipmentMapToArray(equipment) });
      message.success('Zapisano wyposażenie');
      mutate();
    } catch (e) {
      message.error(apiError(e, 'Nie udało się zapisać wyposażenia'));
    } finally {
      setSavingEquipment(false);
    }
  };

  const changeStatus = async (newStatus: string) => {
    setStatusChanging(true);
    try {
      await api.patch(`/listings/${id}/status`, { status: newStatus });
      message.success('Zmieniono status');
      mutate();
    } catch (e) {
      message.error(apiError(e, 'Nie udało się zmienić statusu'));
    } finally {
      setStatusChanging(false);
    }
  };

  const deleteListing = async () => {
    try {
      await api.delete(`/listings/${id}`);
      message.success('Ogłoszenie usunięte');
      router.push('/importer/aukcje');
    } catch (e) {
      message.error(apiError(e, 'Nie udało się usunąć ogłoszenia'));
    }
  };

  const statusMeta = LISTING_STATUS[listing.status];
  const statusMenuItems: MenuProps['items'] = STATUS_MENU.map((s) => ({
    key: s.key,
    label: s.label,
    disabled: s.key === listing.status,
  }));

  const auction = listing.auction;

  const tabs = [
    {
      key: 'vehicle',
      label: 'Dane pojazdu',
      children: (
        <ListingForm
          initialValues={listing}
          onSubmit={saveVehicle}
          submitting={savingVehicle}
          submitLabel="Zapisz zmiany"
        />
      ),
    },
    {
      key: 'equipment',
      label: 'Wyposażenie',
      children: (
        <div>
          <div style={{ marginBottom: 16 }}>
            <Button type="primary" loading={savingEquipment} onClick={saveEquipment}>
              Zapisz wyposażenie
            </Button>
          </div>
          <EquipmentEditor value={equipment} onChange={setEquipment} />
        </div>
      ),
    },
    {
      key: 'photos',
      label: 'Zdjęcia',
      children: <GalleryUploader listingId={id} photos={listing.photos || []} onChange={() => mutate()} />,
    },
    {
      key: 'damages',
      label: 'Szkody',
      children: <DamagesEditor listingId={id} />,
    },
    {
      key: 'attachments',
      label: 'Załączniki',
      children: <AttachmentsEditor listingId={id} />,
    },
    {
      key: 'auction',
      label: 'Aukcja',
      children: auction ? (
        <Card size="small" title="Aukcja" style={{ maxWidth: 520 }}>
          <Descriptions column={1} size="small">
            <Descriptions.Item label="Status">
              <Tag color={AUCTION_STATUS[auction.status as keyof typeof AUCTION_STATUS]?.color}>
                {AUCTION_STATUS[auction.status as keyof typeof AUCTION_STATUS]?.label || auction.status}
              </Tag>
            </Descriptions.Item>
            {auction.plannedAt && (
              <Descriptions.Item label="Planowany termin">{formatDateTime(auction.plannedAt)}</Descriptions.Item>
            )}
            {auction.startAt && <Descriptions.Item label="Początek">{formatDateTime(auction.startAt)}</Descriptions.Item>}
            {auction.endAt && <Descriptions.Item label="Koniec">{formatDateTime(auction.endAt)}</Descriptions.Item>}
            {auction.cenaWywolawcza != null && (
              <Descriptions.Item label="Cena wywoławcza">{formatPLN(Number(auction.cenaWywolawcza))}</Descriptions.Item>
            )}
            <Descriptions.Item label="Odbiorcy">
              {auction.targetAll === false ? <Tag color="geekblue">wybrane grupy</Tag> : <Tag>wszyscy dealerzy</Tag>}
            </Descriptions.Item>
          </Descriptions>
          <Button type="primary" style={{ marginTop: 12 }} onClick={() => router.push(`/importer/aukcje/${auction.id}`)}>
            {auction.status === 'PREAUCTION' ? 'Przejdź do zapowiedzi' : 'Przejdź do aukcji'}
          </Button>
        </Card>
      ) : (
        <CreateAuctionForm listing={listing} onCreated={() => mutate()} />
      ),
    },
  ];

  return (
    <div>
      <Button icon={<ArrowLeftOutlined />} type="text" onClick={() => router.push('/importer/aukcje')} style={{ marginBottom: 12 }}>
        Wróć do listy
      </Button>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <Title level={3} style={{ margin: 0 }}>
          {listing.marka} {listing.model}{' '}
          {listing.wersja ? <Text type="secondary" style={{ fontSize: 16 }}>{listing.wersja}</Text> : null}{' '}
          <Tag color={statusMeta?.color}>{statusMeta?.label || listing.status}</Tag>
        </Title>

        <Space>
          <Dropdown
            menu={{ items: statusMenuItems, onClick: ({ key }) => changeStatus(key) }}
            disabled={statusChanging}
          >
            <Button loading={statusChanging}>
              Zmień status <DownOutlined />
            </Button>
          </Dropdown>
          <Popconfirm
            title="Usunąć ogłoszenie?"
            description="Tej operacji nie można cofnąć."
            okText="Usuń"
            cancelText="Anuluj"
            onConfirm={deleteListing}
          >
            <Button danger icon={<DeleteOutlined />}>
              Usuń
            </Button>
          </Popconfirm>
        </Space>
      </div>

      <Tabs style={{ marginTop: 16 }} items={tabs} defaultActiveKey={initialTab} />
    </div>
  );
}
