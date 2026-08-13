'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import {
  Table, Tag, Typography, Spin, Alert, Button, App, Segmented, Space,
  Modal, Form, Input, Select, Switch, Popconfirm, Upload, Badge, Tabs, Empty, Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined, EditOutlined, KeyOutlined, DeleteOutlined, MailOutlined,
  DownloadOutlined, UploadOutlined, CheckOutlined, CloseOutlined, LockOutlined,
} from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { formatDate, formatDateTime } from '@/lib/format';
import MailingGroupsField from '@/components/MailingGroupsField';
import type { MailingMake } from '@/types';

const { Title, Text, Paragraph } = Typography;

type Role = 'ADMIN' | 'IMPORTER_EDITOR' | 'DEALER';

interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  /** Konto techniczne — nie do usunięcia ani dezaktywacji (odzyskiwanie dostępu). */
  isProtected?: boolean;
  companyName: string;
  nip: string;
  phone: string;
  createdAt: string;
  /** Marki dealera = jego grupy mailingowe (co widzi i o czym dostaje maile). */
  makes?: MailingMake[];
}

interface RegRequest {
  id: string;
  email: string;
  fullName: string;
  companyName: string | null;
  nip: string | null;
  phone: string | null;
  message: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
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
  makeIds?: string[];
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

const REQ_STATUS: Record<RegRequest['status'], { label: string; color: string }> = {
  PENDING: { label: 'Oczekuje', color: 'orange' },
  APPROVED: { label: 'Zaakceptowany', color: 'green' },
  REJECTED: { label: 'Odrzucony', color: 'red' },
};

export default function UsersPage() {
  const { message } = App.useApp();
  const currentUser = useAuthStore((s) => s.user);
  const isAdmin = currentUser?.role === 'ADMIN';
  const { data, error, isLoading, mutate } = useSWR<User[]>('/users', fetcher);
  const { data: requests, mutate: mutateReq } = useSWR<RegRequest[]>(isAdmin ? '/registration-requests' : null, fetcher);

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
  // Rola wybrana w otwartym formularzu — grupy mailingowe dotyczą tylko dealerów,
  // więc pole pojawia się i znika razem ze zmianą roli, bez zamykania okna.
  const [formRole, setFormRole] = useState<Role>('DEALER');

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any | null>(null);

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
  const pendingReqs = (requests || []).filter((r) => r.status === 'PENDING');

  const openCreate = () => {
    setEditing(null);
    userForm.resetFields();
    userForm.setFieldsValue({ role: 'DEALER', isActive: true, sendInvite: true, makeIds: [] });
    setSendInvite(true);
    setFormRole('DEALER');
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
      makeIds: (u.makes || []).map((m) => m.id),
    });
    setFormRole(u.role);
    setUserOpen(true);
  };

  const saveUser = async () => {
    const values = await userForm.validateFields();
    setSavingUser(true);
    try {
      // Grupy wysyłamy tylko dla dealerów. Dla pozostałych ról pole nie jest
      // widoczne, więc przesłanie jego wartości oznaczałoby zapisanie tego, co
      // przypadkiem zostało w formularzu po zmianie roli.
      const makeIds = values.role === 'DEALER' ? (values.makeIds ?? []) : [];
      if (editing) {
        await api.patch(`/users/${editing.id}`, {
          fullName: values.fullName,
          role: values.role,
          companyName: values.companyName,
          nip: values.nip,
          phone: values.phone,
          isActive: values.isActive,
          makeIds,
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
          makeIds,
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

  // ── Excel: pobierz szablon / importuj ──────────────────────────────────────
  const downloadTemplate = async () => {
    try {
      const res = await api.get('/users/template.xlsx', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'uzytkownicy-szablon.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const importExcel = async (file: File) => {
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { data } = await api.post('/users/import', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setImportResult(data);
      await mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setImporting(false);
    }
  };

  // ── Wnioski o rejestrację ──────────────────────────────────────────────────
  const approveReq = async (id: string) => {
    try {
      const { data } = await api.post(`/registration-requests/${id}/approve`);
      message.success('Wniosek zaakceptowany — konto utworzone, wysłano zaproszenie');
      handleInviteResult(data?.invite as InviteResult | undefined);
      await Promise.all([mutateReq(), mutate()]);
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const rejectReq = async (id: string) => {
    try {
      await api.post(`/registration-requests/${id}/reject`, {});
      message.success('Wniosek odrzucony');
      await mutateReq();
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
      title: 'Marki (grupy mailingowe)',
      key: 'makes',
      width: 240,
      render: (_, u) => {
        if (u.role !== 'DEALER') return <Text type="secondary">—</Text>;
        const makes = u.makes || [];
        if (!makes.length) {
          return (
            <Tooltip title="Dealer bez marek widzi tylko aukcje udostępnione wszystkim i nie dostaje maili o aukcjach kierowanych do grup.">
              <Tag color="orange">Brak marek</Tag>
            </Tooltip>
          );
        }
        return (
          <Space size={[4, 4]} wrap>
            {makes.map((m) => (
              <Tag key={m.id} color="geekblue" style={{ marginInlineEnd: 0 }}>{m.name}</Tag>
            ))}
          </Space>
        );
      },
    },
    {
      title: 'Status',
      dataIndex: 'isActive',
      key: 'isActive',
      render: (active: boolean, u) => (
        <Space size={4}>
          {active ? <Tag color="green">Aktywny</Tag> : <Tag color="default">Nieaktywny</Tag>}
          {u.isProtected && <Tag color="gold">Techniczne</Tag>}
        </Space>
      ),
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
          {u.isProtected ? (
            // Konto techniczne — API i tak odmówi usunięcia, ale przycisk kuszący
            // do kliknięcia tylko myli. Zamiast niego wyjaśnienie, czemu go nie ma.
            <Tooltip title="Konto techniczne służy do odzyskania dostępu do portalu — nie można go usunąć ani dezaktywować.">
              <Button size="small" disabled icon={<LockOutlined />}>
                Chronione
              </Button>
            </Tooltip>
          ) : (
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
          )}
        </Space>
      ),
    },
  ];

  const reqColumns: ColumnsType<RegRequest> = [
    {
      title: 'Wnioskujący',
      key: 'who',
      render: (_, r) => (
        <div>
          <Text strong>{r.fullName}</Text>
          <div style={{ fontSize: 12, color: '#98989d' }}>{r.email}</div>
        </div>
      ),
    },
    {
      title: 'Firma',
      key: 'company',
      render: (_, r) =>
        r.companyName ? (
          <div>
            <Text>{r.companyName}</Text>
            {r.nip ? <div style={{ fontSize: 12, color: '#98989d' }}>NIP: {r.nip}</div> : null}
          </div>
        ) : (
          '—'
        ),
    },
    { title: 'Telefon', dataIndex: 'phone', key: 'phone', render: (v: string) => v || '—' },
    {
      title: 'Wiadomość',
      dataIndex: 'message',
      key: 'message',
      render: (v: string) => (v ? <Text style={{ fontSize: 12 }}>{v}</Text> : <Text type="secondary">—</Text>),
    },
    { title: 'Złożono', dataIndex: 'createdAt', key: 'createdAt', render: (d: string) => formatDateTime(d) },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (s: RegRequest['status']) => <Tag color={REQ_STATUS[s].color}>{REQ_STATUS[s].label}</Tag>,
    },
    {
      title: 'Akcje',
      key: 'action',
      render: (_, r) =>
        r.status === 'PENDING' ? (
          <Space>
            <Popconfirm
              title="Zaakceptować wniosek?"
              description="Utworzy konto dealera i wyśle zaproszenie (link do ustawienia hasła)."
              okText="Akceptuj"
              cancelText="Anuluj"
              onConfirm={() => approveReq(r.id)}
            >
              <Button type="primary" size="small" icon={<CheckOutlined />}>
                Akceptuj
              </Button>
            </Popconfirm>
            <Popconfirm
              title="Odrzucić wniosek?"
              okText="Odrzuć"
              cancelText="Anuluj"
              okButtonProps={{ danger: true }}
              onConfirm={() => rejectReq(r.id)}
            >
              <Button danger size="small" icon={<CloseOutlined />}>
                Odrzuć
              </Button>
            </Popconfirm>
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
  ];

  const usersTab = (
    <>
      <Segmented<'ALL' | Role>
        options={FILTER_OPTIONS}
        value={roleFilter}
        onChange={(v) => setRoleFilter(v)}
        style={{ margin: '8px 0 16px' }}
      />
      <Table<User>
        rowKey="id"
        dataSource={users}
        columns={columns}
        pagination={false}
        locale={{ emptyText: 'Brak użytkowników' }}
      />
    </>
  );

  const requestsTab = (
    <Table<RegRequest>
      rowKey="id"
      dataSource={requests || []}
      columns={reqColumns}
      pagination={false}
      locale={{ emptyText: <Empty description="Brak wniosków o rejestrację" /> }}
    />
  );

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <Title level={3} style={{ margin: 0 }}>
          Użytkownicy
        </Title>
        <Space wrap>
          {isAdmin && (
            <>
              <Button icon={<DownloadOutlined />} onClick={downloadTemplate}>
                Pobierz szablon Excel
              </Button>
              <Upload showUploadList={false} accept=".xlsx" beforeUpload={(f) => { importExcel(f as File); return false; }}>
                <Button icon={<UploadOutlined />} loading={importing}>
                  Importuj z Excela
                </Button>
              </Upload>
            </>
          )}
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            Nowy użytkownik
          </Button>
        </Space>
      </div>

      {isAdmin ? (
        <Tabs
          style={{ marginTop: 8 }}
          items={[
            { key: 'users', label: 'Użytkownicy', children: usersTab },
            {
              key: 'requests',
              label: (
                <Badge count={pendingReqs.length} size="small" offset={[12, -2]}>
                  <span>Wnioski o rejestrację</span>
                </Badge>
              ),
              children: requestsTab,
            },
          ]}
        />
      ) : (
        <div style={{ marginTop: 16 }}>{usersTab}</div>
      )}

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
                { min: 10, message: 'Hasło musi mieć co najmniej 10 znaków' },
              { pattern: /\p{L}/u, message: 'Hasło musi zawierać co najmniej jedną literę' },
              { pattern: /\d/, message: 'Hasło musi zawierać co najmniej jedną cyfrę' },
              ]}
            >
              <Input.Password />
            </Form.Item>
          )}
          <Form.Item
            name="role"
            label="Rola"
            rules={[{ required: true, message: 'Wybierz rolę' }]}
            extra={editing?.isProtected ? 'Konto techniczne zawsze pozostaje administratorem.' : undefined}
          >
            <Select
              options={ROLE_OPTIONS}
              disabled={editing?.isProtected}
              onChange={(v: Role) => setFormRole(v)}
            />
          </Form.Item>
          {formRole === 'DEALER' && (
            <Form.Item
              name="makeIds"
              label="Marki (grupy mailingowe)"
              tooltip="Dealer widzi aukcje kierowane do tych marek i dostaje o nich e-maile. Aukcje udostępnione wszystkim widzi niezależnie od tej listy."
              extra="Puste = tylko aukcje udostępnione wszystkim dealerom."
            >
              <MailingGroupsField placeholder="np. Toyota, KGM…" />
            </Form.Item>
          )}
          <Form.Item name="companyName" label="Firma">
            <Input />
          </Form.Item>
          <Form.Item name="nip" label="NIP">
            <Input />
          </Form.Item>
          <Form.Item name="phone" label="Telefon">
            <Input />
          </Form.Item>
          <Form.Item
            name="isActive"
            label="Aktywny"
            valuePropName="checked"
            extra={editing?.isProtected ? 'Konta technicznego nie można dezaktywować — służy do odzyskania dostępu.' : undefined}
          >
            <Switch disabled={editing?.isProtected} />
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
              { min: 10, message: 'Hasło musi mieć co najmniej 10 znaków' },
              { pattern: /\p{L}/u, message: 'Hasło musi zawierać co najmniej jedną literę' },
              { pattern: /\d/, message: 'Hasło musi zawierać co najmniej jedną cyfrę' },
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
          message="SMTP nie jest skonfigurowany — przekaż ten link użytkownikowi ręcznie."
          style={{ marginBottom: 16 }}
        />
        {inviteLink && (
          <Paragraph copyable={{ text: inviteLink }} style={{ wordBreak: 'break-all' }}>
            {inviteLink}
          </Paragraph>
        )}
      </Modal>

      <Modal
        title="Wynik importu z Excela"
        open={!!importResult}
        onCancel={() => setImportResult(null)}
        footer={[
          <Button key="close" type="primary" onClick={() => setImportResult(null)}>
            Zamknij
          </Button>,
        ]}
      >
        {importResult && (
          <div>
            <Space size="middle" style={{ marginBottom: 12 }}>
              <Tag color="green">Utworzono: {importResult.summary?.created ?? 0}</Tag>
              <Tag color="orange">Pominięto: {importResult.summary?.skipped ?? 0}</Tag>
              <Tag color="red">Błędy: {importResult.summary?.errors ?? 0}</Tag>
            </Space>
            {(importResult.skipped?.length > 0) && (
              <Paragraph style={{ marginBottom: 6 }}>
                <Text type="secondary">Pominięte (już istnieją): </Text>
                {importResult.skipped.map((s: any) => s.email).join(', ')}
              </Paragraph>
            )}
            {(importResult.errors?.length > 0) && (
              <div>
                <Text type="secondary">Błędy:</Text>
                <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                  {importResult.errors.map((e: any, i: number) => (
                    <li key={i} style={{ fontSize: 13 }}>Wiersz {e.row}{e.email ? ` (${e.email})` : ''}: {e.reason}</li>
                  ))}
                </ul>
              </div>
            )}
            {importResult.summary?.created > 0 && (
              <Alert
                type="success"
                showIcon
                style={{ marginTop: 12 }}
                message="Nowi użytkownicy dostali e-mail z linkiem do ustawienia hasła (jeśli SMTP jest skonfigurowany)."
              />
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
