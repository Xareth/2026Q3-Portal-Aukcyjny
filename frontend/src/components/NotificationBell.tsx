'use client';

/**
 * Opis: Dzwonek powiadomień w pasku górnym. Odpytuje /notifications co 20 s,
 * pokazuje licznik nieprzeczytanych i listę; kliknięcie oznacza jako przeczytane
 * i przenosi do aukcji. Trasa aukcji zależy od roli (importer/dealer).
 */
import React, { useState, useEffect, useRef } from 'react';
import useSWR from 'swr';
import { useRouter } from 'next/navigation';
import { Badge, Button, Popover, List, Typography, Empty, Spin, App } from 'antd';
import {
  BellOutlined, DollarOutlined, WarningOutlined, TrophyOutlined, ClockCircleOutlined,
  StopOutlined, RedoOutlined, InfoCircleOutlined, UserAddOutlined, CalendarOutlined,
} from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import { plural } from '@/lib/format';
import api from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { pushActive, fireBrowserNotification } from '@/lib/push';

const { Text } = Typography;

interface Notif {
  id: string;
  type: string;
  title: string;
  body: string;
  auctionId: string | null;
  isRead: boolean;
  createdAt: string;
}

function ago(d: string): string {
  const ms = Date.now() - new Date(d).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'przed chwilą';
  if (m < 60) return `${m} min temu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ${plural(h, ['godzinę', 'godziny', 'godzin'])} temu`;
  const days = Math.floor(h / 24);
  return `${days} ${plural(days, ['dzień', 'dni', 'dni'])} temu`;
}

/**
 * Dokąd prowadzi kliknięcie w powiadomienie.
 *
 * Zapowiedź przedaukcyjna jest wyjątkiem: dealer nie ma dostępu do jej karty
 * (aukcja jeszcze nie ruszyła, `/dealer/aukcje/:id` odpowiada 404), więc kierujemy
 * go na listę planowanych aukcji. Importer ma normalną kartę aukcji.
 */
function celPowiadomienia(n: Notif, isImporter: boolean): string | null {
  if (n.type === 'REGISTRATION_REQUEST') return '/importer/uzytkownicy';
  if (!n.auctionId) return null;
  if (isImporter) return `/importer/aukcje/${n.auctionId}`;
  if (n.type === 'PREAUCTION_ANNOUNCED') return '/dealer/zapowiedzi';
  return `/dealer/aukcje/${n.auctionId}`;
}

function typeIcon(type: string) {
  switch (type) {
    case 'BID_PLACED': return <DollarOutlined style={{ color: '#34c759' }} />;
    case 'OUTBID': return <WarningOutlined style={{ color: '#ff9f0a' }} />;
    case 'AUCTION_WON': return <TrophyOutlined style={{ color: '#d4b106' }} />;
    case 'AUCTION_ENDED': return <ClockCircleOutlined style={{ color: '#0a84ff' }} />;
    case 'AUCTION_CANCELLED': return <StopOutlined style={{ color: '#ff453a' }} />;
    case 'AUCTION_RELISTED': return <RedoOutlined style={{ color: '#0a84ff' }} />;
    case 'AUCTION_NEW': return <TrophyOutlined style={{ color: '#34c759' }} />;
    case 'PREAUCTION_ANNOUNCED': return <CalendarOutlined style={{ color: '#bf5af2' }} />;
    case 'REGISTRATION_REQUEST': return <UserAddOutlined style={{ color: '#0a84ff' }} />;
    default: return <InfoCircleOutlined style={{ color: '#98989d' }} />;
  }
}

export default function NotificationBell() {
  const router = useRouter();
  const { notification } = App.useApp();
  const user = useAuthStore((s) => s.user);
  const [open, setOpen] = useState(false);
  // Backend zwraca domyślnie 30 pozycji; „Pokaż starsze" podnosi limit, żeby
  // licznik nieprzeczytanych nigdy nie wskazywał na niedostępne powiadomienia.
  const [limit, setLimit] = useState(30);
  const { data, isLoading, mutate } = useSWR<{ items: Notif[]; unreadCount: number }>(
    user ? `/notifications?limit=${limit}` : null,
    fetcher,
    { refreshInterval: 15000 },
  );

  // Wykrywanie NOWYCH powiadomień między odpytaniami → toast (wpływający po prawej)
  // lub push systemowy przeglądarki, gdy karta jest w tle i push jest włączony.
  const seen = useRef<Set<string>>(new Set());
  const primed = useRef(false);
  const role = user?.role;
  useEffect(() => {
    const items = data?.items;
    if (!items) return;
    if (!primed.current) {
      items.forEach((i) => seen.current.add(i.id));
      primed.current = true;
      return;
    }
    const fresh = items.filter((i) => !seen.current.has(i.id));
    if (!fresh.length) return;
    fresh.forEach((i) => seen.current.add(i.id));
    const toShow = fresh.filter((i) => !i.isRead);
    if (!toShow.length) return;

    const routeFor = (n: Notif) => celPowiadomienia(n, role !== 'DEALER');
    const hidden = typeof document !== 'undefined' && document.hidden;

    if (toShow.length > 3) {
      const title = 'Nowe powiadomienia';
      const body = `${toShow.length} nowych zdarzeń w aukcjach`;
      if (hidden && pushActive()) fireBrowserNotification(title, body);
      else notification.open({ message: title, description: body, placement: 'bottomRight', duration: 5 });
      return;
    }

    [...toShow].reverse().forEach((i) => {
      const route = routeFor(i);
      const go = () => { if (route) router.push(route); };
      if (hidden && pushActive()) {
        fireBrowserNotification(i.title, i.body, undefined, go);
      } else {
        notification.open({
          message: i.title,
          description: i.body,
          placement: 'bottomRight',
          duration: 5,
          icon: typeIcon(i.type),
          onClick: go,
          key: i.id,
        });
      }
    });
  }, [data, notification, router, role]);

  if (!user) return null;

  const items = data?.items || [];
  const unread = data?.unreadCount || 0;
  const isImporter = user.role !== 'DEALER';

  const openNotif = async (n: Notif) => {
    setOpen(false);
    if (!n.isRead) {
      try { await api.post(`/notifications/${n.id}/read`); } catch { /* ignore */ }
      mutate();
    }
    const target = celPowiadomienia(n, isImporter);
    if (target) router.push(target);
  };

  const markAll = async () => {
    try { await api.post('/notifications/read-all'); } catch { /* ignore */ }
    mutate();
  };

  const content = (
    <div style={{ width: 340 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 4px 8px' }}>
        <Text strong>Powiadomienia</Text>
        {unread > 0 && <Button type="link" size="small" onClick={markAll} style={{ padding: 0 }}>Oznacz wszystkie</Button>}
      </div>
      {isLoading ? (
        <Spin style={{ display: 'block', margin: '24px auto' }} />
      ) : items.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Brak powiadomień" style={{ margin: '16px 0' }} />
      ) : (
        <List
          size="small"
          style={{ maxHeight: 380, overflow: 'auto' }}
          dataSource={items}
          renderItem={(n) => (
            <List.Item
              onClick={() => openNotif(n)}
              style={{
                cursor: 'pointer',
                padding: '8px 6px',
                borderRadius: 8,
                background: n.isRead ? 'transparent' : 'rgba(10,132,255,0.08)',
              }}
            >
              <List.Item.Meta
                avatar={typeIcon(n.type)}
                title={<span style={{ fontWeight: n.isRead ? 400 : 600, fontSize: 13 }}>{n.title}</span>}
                description={
                  <div>
                    <div style={{ fontSize: 12, color: '#c7c7cc' }}>{n.body}</div>
                    <div style={{ fontSize: 11, color: '#8e8e93', marginTop: 2 }}>{ago(n.createdAt)}</div>
                  </div>
                }
              />
            </List.Item>
          )}
        />
      )}
      {items.length >= limit && limit < 100 && (
        <Button
          type="link"
          size="small"
          block
          onClick={() => setLimit((l) => Math.min(l + 30, 100))}
        >
          Pokaż starsze
        </Button>
      )}
      {items.length >= 100 && unread > items.length && (
        <Text type="secondary" style={{ fontSize: 11, display: 'block', textAlign: 'center', padding: '4px 0' }}>
          Pokazano 100 najnowszych. Użyj „Oznacz wszystkie", aby wyzerować licznik.
        </Text>
      )}
    </div>
  );

  return (
    <Popover content={content} trigger="click" placement="bottomRight" open={open} onOpenChange={setOpen}>
      <Badge count={unread} size="small" overflowCount={99}>
        <Button type="text" icon={<BellOutlined style={{ fontSize: 18 }} />} aria-label="Powiadomienia" />
      </Badge>
    </Popover>
  );
}
