'use client';

/**
 * Opis: Edytor wyposażenia oparty o słownik. Renderuje pola per grupa wg typu
 * (BOOLEAN/ENUM/MULTI/TEXT). Wartości kodowane do stringów wg kontraktu API.
 */
import React from 'react';
import useSWR from 'swr';
import { Collapse, Switch, Select, Input, Spin, Alert, Empty } from 'antd';
import { fetcher } from '@/lib/swr';
import { parseMulti } from '@/lib/equipment';
import type { EquipmentGroup } from '@/types';

interface EquipmentEditorProps {
  value: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
}

/** Konwersja mapy {fieldId→value} na tablicę [{fieldId,value}] (pomija puste). */
export function equipmentMapToArray(value: Record<string, string>): { fieldId: string; value: string }[] {
  const out: { fieldId: string; value: string }[] = [];
  for (const [fieldId, raw] of Object.entries(value || {})) {
    if (raw === undefined || raw === null) continue;
    const v = String(raw);
    // Pomijamy wartości "puste": pusty string, false dla boolean, pusta tablica MULTI.
    if (v === '' || v === 'false' || v === '[]') continue;
    out.push({ fieldId, value: v });
  }
  return out;
}

export default function EquipmentEditor({ value, onChange }: EquipmentEditorProps) {
  const { data, error, isLoading } = useSWR<EquipmentGroup[]>('/equipment/dictionary', fetcher);

  const setField = (fieldId: string, v: string) => {
    onChange({ ...value, [fieldId]: v });
  };

  if (isLoading) return <Spin size="large" style={{ display: 'block', margin: '40px auto' }} />;
  if (error) return <Alert type="error" message="Nie udało się pobrać słownika wyposażenia" />;
  if (!data || data.length === 0) return <Empty description="Brak zdefiniowanego słownika" />;

  const groups = [...data].sort((a, b) => a.order - b.order);

  const items = groups.map((g) => ({
    key: g.id,
    label: g.name,
    children: (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
        {[...g.fields].sort((a, b) => a.order - b.order).map((f) => {
          const current = value[f.id];
          let control: React.ReactNode = null;
          switch (f.type) {
            case 'BOOLEAN':
              control = (
                <Switch
                  checked={current === 'true'}
                  onChange={(checked) => setField(f.id, checked ? 'true' : 'false')}
                />
              );
              break;
            case 'ENUM':
              control = (
                <Select
                  allowClear
                  style={{ width: '100%' }}
                  value={current || undefined}
                  options={(f.options || []).map((o) => ({ value: o, label: o }))}
                  onChange={(v) => setField(f.id, v ?? '')}
                  placeholder="Wybierz"
                />
              );
              break;
            case 'MULTI':
              control = (
                <Select
                  mode="multiple"
                  allowClear
                  style={{ width: '100%' }}
                  value={parseMulti(current || '')}
                  options={(f.options || []).map((o) => ({ value: o, label: o }))}
                  onChange={(arr: string[]) => setField(f.id, JSON.stringify(arr))}
                  placeholder="Wybierz"
                />
              );
              break;
            default: // TEXT
              control = (
                <Input
                  value={current || ''}
                  onChange={(e) => setField(f.id, e.target.value)}
                />
              );
          }
          return (
            <div key={f.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13 }}>{f.name}</span>
              {control}
            </div>
          );
        })}
      </div>
    ),
  }));

  return <Collapse defaultActiveKey={groups.map((g) => g.id)} items={items} />;
}
