'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import {
  Card, Table, Button, Tag, Space, Typography, App, Modal, Form, Input, Select, Popconfirm, Switch, Alert,
} from 'antd';
import { KeyOutlined, PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

const { Text, Paragraph } = Typography;

const ROLE_COLOR: Record<string, string> = { ADMIN: 'red', IMPORTER_EDITOR: 'blue', DEALER: 'green' };
const ROLE_LABEL: Record<string, string> = { ADMIN: 'Administrator', IMPORTER_EDITOR: 'Importer', DEALER: 'Dealer' };

/** Zarządzanie kluczami API — dostęp programistyczny do API w imieniu wybranego użytkownika. */
export default function ApiKeysManager() {
  const { message } = App.useApp();
  const me = useAuthStore((s) => s.user);
  const { data: keys, mutate } = useSWR('/api-keys', fetcher);
  const { data: users } = useSWR('/users', fetcher);
  const [form] = Form.useForm();
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);

  const openCreate = () => {
    form.setFieldsValue({ name: '', userId: me?.id });
    setCreateOpen(true);
  };

  const create = async () => {
    const values = await form.validateFields();
    setCreating(true);
    try {
      const { data } = await api.post('/api-keys', values);
      setCreateOpen(false);
      setNewKey(data.key); // pokazujemy raz
      await mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setCreating(false);
    }
  };

  const toggle = async (id: string, isActive: boolean) => {
    try {
      await api.patch(`/api-keys/${id}`, { isActive });
      await mutate();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const remove = async (id: string) => {
    try {
      await api.delete(`/api-keys/${id}`);
      message.success('Klucz usunięty');
      await mutate();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const columns = [
    { title: 'Nazwa', dataIndex: 'name', key: 'name' },
    { title: 'Klucz', dataIndex: 'prefix', key: 'prefix', render: (p: string) => <Text code>{p}</Text> },
    {
      title: 'Działa jako',
      key: 'user',
      render: (_: any, r: any) => (
        <span>
          <Tag color={ROLE_COLOR[r.user.role]}>{ROLE_LABEL[r.user.role]}</Tag>
          <Text type="secondary" style={{ fontSize: 12 }}>{r.user.email}</Text>
        </span>
      ),
    },
    {
      title: 'Ostatnio użyty',
      dataIndex: 'lastUsedAt',
      key: 'lastUsedAt',
      render: (v: string) => (v ? new Date(v).toLocaleString('pl-PL') : '—'),
    },
    {
      title: 'Aktywny',
      dataIndex: 'isActive',
      key: 'isActive',
      render: (v: boolean, r: any) => <Switch checked={v} size="small" onChange={(c) => toggle(r.id, c)} />,
    },
    {
      title: '',
      key: 'action',
      align: 'right' as const,
      render: (_: any, r: any) => (
        <Popconfirm title="Usunąć klucz?" description="Aplikacje używające tego klucza stracą dostęp." okText="Usuń" okButtonProps={{ danger: true }} onConfirm={() => remove(r.id)}>
          <Button size="small" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      ),
    },
  ];

  const userOptions = (users || []).map((u: any) => ({
    value: u.id,
    label: `${ROLE_LABEL[u.role]} — ${u.fullName} (${u.email})`,
  }));

  return (
    <Card
      title={<span><KeyOutlined /> Klucze API</span>}
      className="apple-card"
      extra={<Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>Nowy klucz</Button>}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Dostęp programistyczny do API"
        description={<span>Klucz działa „w imieniu" wybranego użytkownika (dziedziczy jego rolę). Użyj nagłówka <Text code>x-api-key: pak_…</Text> lub <Text code>Authorization: Bearer pak_…</Text>.</span>}
      />
      <Table rowKey="id" columns={columns} dataSource={keys || []} pagination={false} locale={{ emptyText: 'Brak kluczy API' }} />

      {/* Modal tworzenia */}
      <Modal title="Nowy klucz API" open={createOpen} onOk={create} confirmLoading={creating} onCancel={() => setCreateOpen(false)} okText="Wygeneruj">
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Nazwa (do czego służy)" rules={[{ required: true, message: 'Podaj nazwę' }]}>
            <Input placeholder="np. Weryfikacja portalu / integracja X" />
          </Form.Item>
          <Form.Item name="userId" label="Działa jako użytkownik" tooltip="Klucz przejmuje rolę i tożsamość tego konta." rules={[{ required: true, message: 'Wybierz użytkownika' }]}>
            <Select showSearch optionFilterProp="label" options={userOptions} placeholder="Wybierz konto" />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal z nowym kluczem — pokazywany raz */}
      <Modal
        title="Klucz API utworzony"
        open={!!newKey}
        onCancel={() => setNewKey(null)}
        footer={[<Button key="ok" type="primary" onClick={() => setNewKey(null)}>Skopiowałem, zamknij</Button>]}
      >
        <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="Skopiuj klucz teraz — nie zobaczysz go ponownie." />
        <Paragraph copyable={{ text: newKey || '' }} style={{ background: 'var(--surface-sunken)', padding: 12, borderRadius: 8, wordBreak: 'break-all', fontFamily: 'monospace' }}>
          {newKey}
        </Paragraph>
      </Modal>
    </Card>
  );
}
