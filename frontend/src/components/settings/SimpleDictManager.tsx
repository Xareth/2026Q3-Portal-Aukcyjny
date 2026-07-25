'use client';

/**
 * Opis: Generyczny edytor słownika prostego (FUEL / SEGMENT / COLOR / VAT / PURCHASE_TYPE).
 * Edycja nazwy inline (scalanie duplikatów po stronie API), przełączniki/wartości zależne od typu.
 */
import React, { useState } from 'react';
import useSWR from 'swr';
import { Table, Button, Input, Space, Typography, Switch, InputNumber, Popconfirm, App, Spin, Alert, Tag } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';

const { Text } = Typography;

type Kind = 'FUEL' | 'SEGMENT' | 'COLOR' | 'VAT' | 'PURCHASE_TYPE';

const CONFIG: Record<Kind, { color?: boolean; num?: string; flag?: { key: string; label: string } }> = {
  FUEL: { flag: { key: 'showsBattery', label: 'Pola baterii' } },
  SEGMENT: {},
  COLOR: { color: true },
  VAT: { num: 'Stawka %' },
  PURCHASE_TYPE: { flag: { key: 'appliesVat', label: 'Rozlicza VAT' } },
};

export default function SimpleDictManager({ kind }: { kind: Kind }) {
  const { message } = App.useApp();
  const cfg = CONFIG[kind];
  const { data, error, isLoading, mutate } = useSWR<any[]>(`/dictionaries/${kind}?all=1`, fetcher);
  const [newName, setNewName] = useState('');
  const [newNum, setNewNum] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);

  if (isLoading) return <Spin />;
  if (error) return <Alert type="error" message="Nie udało się pobrać słownika" />;

  const patch = async (id: string, body: any) => {
    try {
      const { data: res } = await api.patch(`/dictionaries/item/${id}`, body);
      if (res?.merged) message.info('Nazwa już istniała — scalono pozycje.');
      mutate();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const add = async () => {
    const name = newName.trim();
    if (!name) return;
    setAdding(true);
    try {
      const body: any = { name };
      if (cfg.num) body.numValue = newNum ?? 0;
      await api.post(`/dictionaries/${kind}`, body);
      setNewName('');
      setNewNum(null);
      mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setAdding(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await api.delete(`/dictionaries/item/${id}`);
      mutate();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const columns: any[] = [
    {
      title: 'Nazwa',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, r: any) => (
        <Space>
          {cfg.color && (
            <span style={{ display: 'inline-block', width: 16, height: 16, borderRadius: 4, background: r.colorHex || '#888', border: '1px solid rgba(255,255,255,0.25)' }} />
          )}
          <Text editable={{ onChange: (v) => v.trim() && v !== name && patch(r.id, { name: v }), tooltip: 'Edytuj nazwę' }}>{name}</Text>
        </Space>
      ),
    },
  ];

  if (cfg.color) {
    columns.push({
      title: 'Kolor',
      key: 'color',
      width: 120,
      render: (_: any, r: any) => (
        <input
          type="color"
          value={r.colorHex || '#888888'}
          onChange={(e) => patch(r.id, { colorHex: e.target.value })}
          style={{ width: 40, height: 26, background: 'none', border: 'none', cursor: 'pointer' }}
        />
      ),
    });
  }
  if (cfg.num) {
    columns.push({
      title: cfg.num,
      key: 'num',
      width: 130,
      render: (_: any, r: any) => (
        <InputNumber size="small" min={0} max={100} value={r.numValue} onChange={(v) => patch(r.id, { numValue: v })} />
      ),
    });
  }
  if (cfg.flag) {
    columns.push({
      title: cfg.flag.label,
      key: 'flag',
      width: 140,
      render: (_: any, r: any) => (
        <Switch size="small" checked={!!r[cfg.flag!.key]} onChange={(c) => patch(r.id, { [cfg.flag!.key]: c })} />
      ),
    });
  }
  columns.push({
    title: 'Aktywne',
    key: 'isActive',
    width: 90,
    render: (_: any, r: any) => <Switch size="small" checked={r.isActive} onChange={(c) => patch(r.id, { isActive: c })} />,
  });
  columns.push({
    title: '',
    key: 'action',
    width: 50,
    render: (_: any, r: any) => (
      <Popconfirm title="Usunąć pozycję?" okText="Usuń" okButtonProps={{ danger: true }} onConfirm={() => remove(r.id)}>
        <Button type="text" size="small" danger icon={<DeleteOutlined />} />
      </Popconfirm>
    ),
  });

  return (
    <div>
      <Space style={{ marginBottom: 12 }}>
        <Input placeholder="Nowa pozycja" value={newName} onChange={(e) => setNewName(e.target.value)} onPressEnter={add} style={{ width: 220 }} />
        {cfg.num && <InputNumber placeholder="%" min={0} max={100} value={newNum} onChange={setNewNum} />}
        <Button type="primary" icon={<PlusOutlined />} loading={adding} onClick={add}>Dodaj</Button>
      </Space>
      <Table
        rowKey="id"
        size="small"
        columns={columns}
        dataSource={data || []}
        pagination={false}
        locale={{ emptyText: 'Pusto' }}
      />
      {kind === 'FUEL' && <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>„Pola baterii" włączone → w formularzu ogłoszenia dla tego paliwa pokażą się pola: stan / pojemność / rodzaj baterii.</Text>}
      {kind === 'PURCHASE_TYPE' && <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>„Rozlicza VAT" włączone → netto/brutto liczą się wg wybranej stawki VAT (np. „VAT pełny").</Text>}
    </div>
  );
}
