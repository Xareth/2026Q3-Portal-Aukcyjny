'use client';

import React from 'react';
import { Card, Tag, Empty, Typography } from 'antd';
import { CheckCircleFilled } from '@ant-design/icons';
import { displayEquipmentValue, isPositive } from '@/lib/equipment';

const { Text } = Typography;

interface EqItem {
  id: string;
  value: string;
  field: { id: string; code: string; name: string; type: any; group: { id: string; name: string; order: number } };
}

/** Wyświetla wyposażenie ogłoszenia pogrupowane wg grup słownika. */
export default function EquipmentView({ equipment }: { equipment: EqItem[] }) {
  if (!equipment || equipment.length === 0) {
    return <Empty description="Brak zaznaczonego wyposażenia" />;
  }

  // Grupowanie
  const groups = new Map<string, { name: string; order: number; items: EqItem[] }>();
  for (const e of equipment) {
    const g = e.field.group;
    if (!groups.has(g.id)) groups.set(g.id, { name: g.name, order: g.order, items: [] });
    groups.get(g.id)!.items.push(e);
  }
  const sorted = [...groups.values()].sort((a, b) => a.order - b.order);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
      {sorted.map((g) => (
        <Card key={g.name} size="small" title={g.name} styles={{ body: { padding: 12 } }}>
          {g.items.map((e) => {
            const positive = isPositive(e.field.type, e.value);
            return (
              <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', gap: 8 }}>
                <Text type={positive ? undefined : 'secondary'} style={{ fontSize: 13 }}>
                  {positive && <CheckCircleFilled style={{ color: '#30d158', marginRight: 6 }} />}
                  {e.field.name}
                </Text>
                <Text style={{ fontSize: 13, textAlign: 'right' }} type={positive ? undefined : 'secondary'}>
                  {displayEquipmentValue(e.field.type, e.value)}
                </Text>
              </div>
            );
          })}
        </Card>
      ))}
    </div>
  );
}
