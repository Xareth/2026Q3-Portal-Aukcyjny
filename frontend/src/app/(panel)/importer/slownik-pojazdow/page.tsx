'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import {
  Card, Collapse, Typography, Tag, Button, Input, Space, Popconfirm, App, Spin, Alert, Empty,
} from 'antd';
import { PlusOutlined, DeleteOutlined, CarOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';

const { Title, Text } = Typography;

interface Make {
  id: string;
  name: string;
  models: { id: string; name: string }[];
}

function ModelList({ make, onChanged }: { make: Make; onChanged: () => void }) {
  const { message } = App.useApp();
  const [newModel, setNewModel] = useState('');
  const [adding, setAdding] = useState(false);

  const renameModel = async (id: string, name: string) => {
    if (!name.trim()) return;
    try {
      const { data } = await api.patch(`/car-models/${id}`, { name });
      if (data.merged) message.info('Nazwa już istniała — scalono z istniejącym modelem.');
      onChanged();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const deleteModel = async (id: string) => {
    try {
      await api.delete(`/car-models/${id}`);
      onChanged();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const addModel = async () => {
    const name = newModel.trim();
    if (!name) return;
    setAdding(true);
    try {
      await api.post('/car-models', { makeId: make.id, name });
      setNewModel('');
      onChanged();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setAdding(false);
    }
  };

  return (
    <div>
      {make.models.length === 0 && <Text type="secondary">Brak modeli.</Text>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 4 }}>
        {make.models.map((m) => (
          <div key={m.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 8px', borderRadius: 6, background: 'rgba(255,255,255,0.03)' }}>
            <Text editable={{ onChange: (v) => renameModel(m.id, v), tooltip: 'Edytuj nazwę' }} style={{ marginBottom: 0 }}>
              {m.name}
            </Text>
            <Popconfirm title="Usunąć model?" okText="Usuń" okButtonProps={{ danger: true }} onConfirm={() => deleteModel(m.id)}>
              <Button type="text" size="small" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          </div>
        ))}
      </div>
      <Space style={{ marginTop: 10 }}>
        <Input
          size="small"
          placeholder="Nowy model"
          value={newModel}
          onChange={(e) => setNewModel(e.target.value)}
          onPressEnter={addModel}
          style={{ width: 200 }}
        />
        <Button size="small" icon={<PlusOutlined />} loading={adding} onClick={addModel}>Dodaj model</Button>
      </Space>
    </div>
  );
}

export default function VehicleDictionaryPage() {
  const { message } = App.useApp();
  const { data, error, isLoading, mutate } = useSWR<Make[]>('/car-makes', fetcher);
  const [newMake, setNewMake] = useState('');
  const [addingMake, setAddingMake] = useState(false);

  if (isLoading) return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;
  if (error) return <Alert type="error" message="Nie udało się pobrać słownika" />;

  const makes = data || [];

  const renameMake = async (id: string, name: string) => {
    if (!name.trim()) return;
    try {
      const { data: res } = await api.patch(`/car-makes/${id}`, { name });
      if (res.merged) message.info('Marka o tej nazwie już istniała — scalono (modele przeniesione).');
      mutate();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const deleteMake = async (id: string) => {
    try {
      await api.delete(`/car-makes/${id}`);
      mutate();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const addMake = async () => {
    const name = newMake.trim();
    if (!name) return;
    setAddingMake(true);
    try {
      await api.post('/car-makes', { name });
      setNewMake('');
      mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setAddingMake(false);
    }
  };

  const items = makes.map((mk) => ({
    key: mk.id,
    label: (
      <Space>
        <Text strong editable={{ onChange: (v) => renameMake(mk.id, v), tooltip: 'Edytuj nazwę marki' }} style={{ marginBottom: 0 }}>
          {mk.name}
        </Text>
        <Tag>{mk.models.length}</Tag>
      </Space>
    ),
    extra: (
      <Popconfirm
        title="Usunąć markę?"
        description="Usunie też wszystkie jej modele."
        okText="Usuń"
        okButtonProps={{ danger: true }}
        onConfirm={() => deleteMake(mk.id)}
      >
        <Button type="text" size="small" danger icon={<DeleteOutlined />} onClick={(e) => e.stopPropagation()} />
      </Popconfirm>
    ),
    children: <ModelList make={mk} onChanged={mutate} />,
  }));

  return (
    <div>
      <Title level={3} style={{ marginTop: 0 }}>
        <CarOutlined /> Słownik marek i modeli
      </Title>
      <Text type="secondary">
        Kliknij nazwę, aby ją edytować. Jeśli po zmianie powstałby duplikat, wpisy zostaną scalone.
      </Text>

      <Card size="small" style={{ margin: '16px 0' }}>
        <Space>
          <Input
            placeholder="Nowa marka"
            value={newMake}
            onChange={(e) => setNewMake(e.target.value)}
            onPressEnter={addMake}
            style={{ width: 240 }}
          />
          <Button type="primary" icon={<PlusOutlined />} loading={addingMake} onClick={addMake}>
            Dodaj markę
          </Button>
        </Space>
      </Card>

      {makes.length === 0 ? (
        <Empty description="Słownik jest pusty" />
      ) : (
        <Collapse items={items} collapsible="icon" />
      )}
    </div>
  );
}
