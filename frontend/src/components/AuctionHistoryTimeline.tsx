'use client';

/**
 * Opis: Oś czasu historii aukcji (współdzielona: importer = pełna, dealer = publiczna).
 */
import React from 'react';
import { Timeline, Empty, Typography } from 'antd';
import { formatDateTime } from '@/lib/format';

const { Text } = Typography;

function historyColor(type: string): string {
  switch (type) {
    case 'AWARDED':
    case 'BID':
      return 'green';
    case 'CANCELLED':
      return 'red';
    case 'LISTING_EDIT':
      return 'purple';
    case 'ENDED':
    case 'EXTENDED':
    case 'RELISTED':
    case 'STARTED':
    case 'CREATED':
      return 'blue';
    default:
      return 'gray';
  }
}

export default function AuctionHistoryTimeline({ events }: { events: any[] }) {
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
