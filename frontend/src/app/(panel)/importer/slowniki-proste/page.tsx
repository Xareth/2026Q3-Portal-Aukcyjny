'use client';

import React from 'react';
import { Typography, Tabs, Card } from 'antd';
import SimpleDictManager from '@/components/settings/SimpleDictManager';

const { Title, Text } = Typography;

export default function SimpleDictsPage() {
  return (
    <div>
      <Title level={3} style={{ marginTop: 0 }}>Cechy pojazdu — słowniki</Title>
      <Text type="secondary">Rodzaje paliwa (z flagą pól baterii), segmenty, kolory, stawki VAT i rodzaje zakupu.</Text>

      <Card style={{ marginTop: 16 }} className="apple-card">
        <Tabs
          items={[
            { key: 'FUEL', label: 'Rodzaje paliwa', children: <SimpleDictManager kind="FUEL" /> },
            { key: 'SEGMENT', label: 'Segmenty', children: <SimpleDictManager kind="SEGMENT" /> },
            { key: 'COLOR', label: 'Kolory', children: <SimpleDictManager kind="COLOR" /> },
            { key: 'VAT', label: 'Stawki VAT', children: <SimpleDictManager kind="VAT" /> },
            { key: 'PURCHASE_TYPE', label: 'Rodzaje zakupu', children: <SimpleDictManager kind="PURCHASE_TYPE" /> },
          ]}
        />
      </Card>
    </div>
  );
}
