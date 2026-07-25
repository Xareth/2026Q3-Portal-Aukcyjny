'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import {
  Table, Tag, Typography, Spin, Alert, Button, App, Segmented, Space,
  Modal, Form, Input, Select, Switch, Popconfirm,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PlusOutlined, EditOutlined, KeyOutlined, DeleteOutlined, MailOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';
import { formatDate } from '@/lib/format';

const { Title, Text, Paragraph } = Typography;

type Role = 'ADMIN' | 'IMPORTER_EDITOR' | 'DEALER';

interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  companyName: string;
  nip: string;
  phone: string;
  createdAt: string;
}

interface UserForm {
  fullName: string;
  email: string;
  password?: string;
  role: Role;
  companyName?: string;
  nip?: string;
  phone?: string;
  isActive: boolean;
  sendInvite: boolean;
}

interface InviteResult {
  link: string;
  emailed: boolean;
}

const ROLE_META: Record<Role, { label: string; color: string }> = {
  ADMIN: { label: 'Administrator', color: 'red' },
  IMPORTER_EDITOR: { label: 'Importer (wystawiający)', color: 'blue' },
  DEALER: { label: 'Dealer', color: 'green' },
};

const ROLE_OPTIONS = (Object.keys(ROLE_META) as Role[]).map((value) => ({
  value,
  label: ROLE_META[value].label,
}));

const FILTER_OPTIONS: { value: 'ALL' | Role; label: string }[] = [
  { value: 'ALL', label: 'Wszyscy' },
  ...ROLE_OPTIONS,
];

export default function UsersPage() {
  const { message } = App.useApp();
  const { data, error, isLoading, mutate } = useSWR<User[]>('/users', fetcher);

  const [roleFilter, setRoleFilter] = useState<'ALL' | Role>('ALL');

  const [userOpen, setUserOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [savingUser, setSavingUser] = useState(false);
  const [userForm] = Form.useForm<UserForm>();

  const [resetOpen, setResetOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [savingReset, setSavingReset] = useState(false);
  const [resetForm] = Form.useForm<{ newPassword: string }>();

  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [sendInvite, setSendInvite] = useState(true);

  const handleInviteResult = (invite: InviteResult | undefined | null) => {
    if (!invite) return;
    if (invite.emailed) {
      message.success('Zaproszenie wysłane e-mailem');
    } else {
      setInviteLink(invite.link);
    }
  };

  if (isLoading) return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;
  if (error) return <Alert type="error" message="Nie udało się pobrać użytkowników" />;

  const users = (data || []).filter((u) => roleFilter === 'ALL' || u.role === roleFilter);

  const openCreate = () => {
    setEditing(null);
    userForm.resetFields();
    userForm.setFieldsValue({ role: 'DEALER', isActive: true, sendInvite: true });
    setSendInvite(true);
    setUserOpen(true);
  };

  const openEdit = (u: User) => {
    setEditing(u);
    userForm.resetFields();
    userForm.setFieldsValue({
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      companyName: u.companyName,
      nip: u.nip,
      phone: u.phone,
      isActive: u.isActive,
    });
    setUserOpen(true);
  };

  const saveUser = async () => {
    const values = await userForm.validateFields();
    setSavingUser(true);
    try {
      if (editing) {
        await api.patch(`/users/${editing.id}`, {
          fullName: values.fullName,
          role: values.role,
          companyName: values.companyName,
          nip: values.nip,
          phone: values.phone,
          isActive: values.isActive,
        });
        message.success('Zapisano zmiany');
      } else {
        const payload: Record<string, unknown> = {
          email: values.email,
          fullName: values.fullName,
          role: values.role,
          companyName: values.companyName,
          nip: values.nip,
          phone: values.phone,
          isActive: values.isActive,
        };
        if (values.sendInvite) {
          payload.sendInvite = true;
        } else {
          payload.password = values.password;
        }
        const { data } = await api.post('/users', payload);
        message.success('Utworzono użytkownika');
        if (values.sendInvite) handleInviteResult(data?.invite as InviteResult | undefined);
      }
      setUserOpen(false);
      await mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setSavingUser(false);
    }
  };

  const openReset = (u: User) => {
    setResetTarget(u);
    resetForm.resetFields();
    setResetOpen(true);
  };

  const saveReset = async () => {
    if (!resetTarget) return;
    const values = await resetForm.validateFields();
    setSavingReset(true);
    try {
      await api.post(`/users/${resetTarget.id}/reset-password`, { newPassword: values.newPassword });
      message.success('Hasło zmienione');
      setResetOpen(false);
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setSavingReset(false);
    }
  };

  const resendInvite = async (u: User) => {
    try {
      const { data } = await api.post(`/users/${u.id}/invite`);
      handleInviteResult(data as InviteResult);
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const remove = async (u: User) => {
    try {
      await api.delete(`/users/${u.id}`);
      message.success('Użytkownik usunięty');
      await mutate();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const columns: ColumnsType<User> = [
    {
      title: 'Użytkownik',
      key: 'user',
      render: (_, u) => (
        <div>
          <Text strong>{u.fullName}</Text>
          <div style={{ fontSize: 12, color: '#98989d' }}>{u.email}</div>
        </div>
      ),
    },
    {
      title: 'Rola',
      dataIndex: 'role',
      key: 'role',
      render: (r: Role) => <Tag color={ROLE_META[r].color}>{ROLE_META[r].label}</Tag>,
    },
    {
      title: 'Firma',
      key: 'company',
      render: (_, u) =>
        u.companyName ? (
          <div>
            <Text>{u.companyName}</Text>
            {u.role === 'DEALER' && u.nip ? (
              <div style={{ fontSize: 12, color: '#98989d' }}>NIP: {u.nip}</div>
            ) : null}
          </div>
        ) : (
          '—'
        ),
    },
    {
      title: 'Telefon',
      dataIndex: 'phone',
      key: 'phone',
      render: (v: string) => v || '—',
    },
    {
      title: 'Status',
      dataIndex: 'isActive',
      key: 'isActive',
      render: (active: boolean) =>
        active ? <Tag color="green">Aktywny</Tag> : <Tag color="default">Nieaktywny</Tag>,
    },
    {
      title: 'Utworzono',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (d: string) => formatDate(d),
    },
    {
      title: 'Akcje',
      key: 'action',
      render: (_, u) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(u)}>
            Edytuj
          </Button>
          <Button size="small" icon={<KeyOutlined />} onClick={() => openReset(u)}>
            Reset hasła
          </Button>
          <Button size="small" icon={<MailOutlined />} onClick={() => resendInvite(u)}>
            Wyślij zaproszenie ponownie
          </Button>
          <Popconfirm
            title="Usunąć użytkownika?"
            description="Tej operacji nie można cofnąć."
            okText="Usuń"
            cancelText="Anuluj"
            okButtonProps={{ danger: true }}
            onConfirm={() => remove(u)}
          >
            <Button size="small" danger icon={<DeleteOutlined />}>
              Usuń
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <Title level={3} style={{ margin: 0 }}>
          Użytkownicy
        </Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          Nowy użytkownik
        </Button>
      </div>

      <Segmented<'ALL' | Role>
        options={FILTER_OPTIONS}
        value={roleFilter}
        onChange={(v) => setRoleFilter(v)}
        style={{ margin: '16px 0' }}
      />

      <Table<User>
        rowKey="id"
        dataSource={users}
        columns={columns}
        pagination={false}
        locale={{ emptyText: 'Brak użytkowników' }}
      />

      <Modal
        title={editing ? 'Edytuj użytkownika' : 'Nowy użytkownik'}
        open={userOpen}
        onCancel={() => setUserOpen(false)}
        onOk={saveUser}
        confirmLoading={savingUser}
        okText="Zapisz"
        cancelText="Anuluj"
        destroyOnClose
      >
        <Form form={userForm} layout="vertical">
          <Form.Item
            name="fullName"
            label="Imię i nazwisko"
            rules={[{ required: true, message: 'Podaj imię i nazwisko' }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="email"
            label="E-mail"
            rules={[
              { required: true, message: 'Podaj adres e-mail' },
              { type: 'email', message: 'Nieprawidłowy adres e-mail' },
            ]}
          >
            <Input disabled={!!editing} />
          </Form.Item>
          {!editing && (
            <Form.Item
              name="sendInvite"
              label="Wyślij zaproszenie e-mail (link do ustawienia hasła)"
              valuePropName="checked"
            >
              <Switch onChange={(v) => setSendInvite(v)} />
            </Form.Item>
          )}
          {!editing && !sendInvite && (
            <Form.Item
              name="password"
              label="Hasło"
              rules={[
                { required: true, message: 'Podaj hasło' },
                { min: 6, message: 'Hasło musi mieć co najmniej 6 znaków' },
              ]}
            >
              <Input.Password />
            </Form.Item>
          )}
          <Form.Item
            name="role"
            label="Rola"
            rules={[{ required: true, message: 'Wybierz rolę' }]}
          >
            <Select options={ROLE_OPTIONS} />
          </Form.Item>
          <Form.Item name="companyName" label="Firma">
            <Input />
          </Form.Item>
          <Form.Item name="nip" label="NIP">
            <Input />
          </Form.Item>
          <Form.Item name="phone" label="Telefon">
            <Input />
          </Form.Item>
          <Form.Item name="isActive" label="Aktywny" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={resetTarget ? `Reset hasła — ${resetTarget.fullName}` : 'Reset hasła'}
        open={resetOpen}
        onCancel={() => setResetOpen(false)}
        onOk={saveReset}
        confirmLoading={savingReset}
        okText="Zmień hasło"
        cancelText="Anuluj"
        destroyOnClose
      >
        <Form form={resetForm} layout="vertical">
          <Form.Item
            name="newPassword"
            label="Nowe hasło"
            rules={[
              { required: true, message: 'Podaj nowe hasło' },
              { min: 6, message: 'Hasło musi mieć co najmniej 6 znaków' },
            ]}
          >
            <Input.Password />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Link do ustawienia hasła"
        open={!!inviteLink}
        onCancel={() => setInviteLink(null)}
        footer={[
          <Button key="close" type="primary" onClick={() => setInviteLink(null)}>
            Zamknij
          </Button>,
        ]}
      >
        <Alert
          type="warning"
          showIcon
          message="SMTP nie jest skonfigurowany — przekaż ten link dealerowi ręcznie."
          style={{ marginBottom: 16 }}
        />
        {inviteLink && (
          <Paragraph copyable={{ text: inviteLink }} style={{ wordBreak: 'break-all' }}>
            {inviteLink}
          </Paragraph>
        )}
      </Modal>
    </div>
  );
}
