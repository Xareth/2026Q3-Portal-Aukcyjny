'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import {
  App,
  Alert,
  Button,
  Collapse,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Spin,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd';
import api, { apiError } from '@/lib/api';
import { fetcher } from '@/lib/swr';

const { Title, Text } = Typography;

type FieldType = 'BOOLEAN' | 'ENUM' | 'MULTI' | 'TEXT';

interface DictField {
  id: string;
  groupId: string;
  code: string;
  name: string;
  type: FieldType;
  options: string[];
  order: number;
  isActive: boolean;
}

interface DictGroup {
  id: string;
  code: string;
  name: string;
  order: number;
  isActive: boolean;
  fields: DictField[];
}

interface GroupFormValues {
  code: string;
  name: string;
  order?: number;
  isActive: boolean;
}

interface FieldFormValues {
  code: string;
  name: string;
  type: FieldType;
  options?: string[];
  order?: number;
  isActive: boolean;
}

const TYPE_LABELS: Record<FieldType, string> = {
  BOOLEAN: 'Tak/Nie',
  ENUM: 'Lista (1)',
  MULTI: 'Lista (wiele)',
  TEXT: 'Tekst',
};

const TYPE_COLORS: Record<FieldType, string> = {
  BOOLEAN: 'blue',
  ENUM: 'geekblue',
  MULTI: 'purple',
  TEXT: 'default',
};

const TYPE_OPTIONS = (Object.keys(TYPE_LABELS) as FieldType[]).map((t) => ({
  value: t,
  label: TYPE_LABELS[t],
}));

export default function SlownikPage() {
  const { message } = App.useApp();
  const { data, error, isLoading, mutate } = useSWR<DictGroup[]>('/equipment/dictionary?all=1', fetcher);

  const [groupForm] = Form.useForm<GroupFormValues>();
  const [fieldForm] = Form.useForm<FieldFormValues>();

  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<DictGroup | null>(null);
  const [groupSaving, setGroupSaving] = useState(false);

  const [fieldModalOpen, setFieldModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<DictField | null>(null);
  const [fieldGroupId, setFieldGroupId] = useState<string | null>(null);
  const [fieldSaving, setFieldSaving] = useState(false);
  const fieldType = Form.useWatch('type', fieldForm);

  // --- Grupy ---
  const openCreateGroup = () => {
    setEditingGroup(null);
    groupForm.resetFields();
    groupForm.setFieldsValue({ isActive: true, order: 0 });
    setGroupModalOpen(true);
  };

  const openEditGroup = (group: DictGroup) => {
    setEditingGroup(group);
    groupForm.setFieldsValue({
      code: group.code,
      name: group.name,
      order: group.order,
      isActive: group.isActive,
    });
    setGroupModalOpen(true);
  };

  const submitGroup = async () => {
    const values = await groupForm.validateFields();
    setGroupSaving(true);
    try {
      if (editingGroup) {
        await api.patch(`/equipment/groups/${editingGroup.id}`, values);
        message.success('Zapisano grupę');
      } else {
        await api.post('/equipment/groups', values);
        message.success('Utworzono grupę');
      }
      setGroupModalOpen(false);
      await mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setGroupSaving(false);
    }
  };

  const deleteGroup = async (group: DictGroup) => {
    try {
      await api.delete(`/equipment/groups/${group.id}`);
      message.success('Usunięto grupę');
      await mutate();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  // --- Pola ---
  const openCreateField = (groupId: string) => {
    setEditingField(null);
    setFieldGroupId(groupId);
    fieldForm.resetFields();
    fieldForm.setFieldsValue({ type: 'BOOLEAN', isActive: true, order: 0, options: [] });
    setFieldModalOpen(true);
  };

  const openEditField = (field: DictField) => {
    setEditingField(field);
    setFieldGroupId(field.groupId);
    fieldForm.setFieldsValue({
      code: field.code,
      name: field.name,
      type: field.type,
      options: field.options || [],
      order: field.order,
      isActive: field.isActive,
    });
    setFieldModalOpen(true);
  };

  const submitField = async () => {
    const values = await fieldForm.validateFields();
    const isListType = values.type === 'ENUM' || values.type === 'MULTI';
    const payload: Record<string, unknown> = {
      code: values.code,
      name: values.name,
      type: values.type,
      options: isListType ? values.options || [] : [],
      order: values.order,
      isActive: values.isActive,
    };
    setFieldSaving(true);
    try {
      if (editingField) {
        await api.patch(`/equipment/fields/${editingField.id}`, payload);
        message.success('Zapisano pole');
      } else {
        await api.post('/equipment/fields', { ...payload, groupId: fieldGroupId });
        message.success('Utworzono pole');
      }
      setFieldModalOpen(false);
      await mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setFieldSaving(false);
    }
  };

  const deleteField = async (field: DictField) => {
    try {
      await api.delete(`/equipment/fields/${field.id}`);
      message.success('Usunięto pole');
      await mutate();
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const fieldColumns = [
    {
      title: 'Nazwa',
      dataIndex: 'name',
      key: 'name',
      render: (v: string) => <Text strong>{v}</Text>,
    },
    {
      title: 'Kod',
      dataIndex: 'code',
      key: 'code',
      render: (v: string) => <Tag>{v}</Tag>,
    },
    {
      title: 'Typ',
      dataIndex: 'type',
      key: 'type',
      render: (t: FieldType) => <Tag color={TYPE_COLORS[t]}>{TYPE_LABELS[t]}</Tag>,
    },
    {
      title: 'Opcje',
      dataIndex: 'options',
      key: 'options',
      render: (options: string[], r: DictField) => {
        if ((r.type === 'ENUM' || r.type === 'MULTI') && options && options.length > 0) {
          return (
            <Space size={[4, 4]} wrap>
              {options.map((o) => (
                <Tag key={o}>{o}</Tag>
              ))}
            </Space>
          );
        }
        return <Text type="secondary">—</Text>;
      },
    },
    {
      title: 'Aktywne',
      dataIndex: 'isActive',
      key: 'isActive',
      render: (active: boolean) =>
        active ? <Tag color="green">Aktywne</Tag> : <Tag>Nieaktywne</Tag>,
    },
    {
      title: 'Akcje',
      key: 'actions',
      render: (_: unknown, r: DictField) => (
        <Space>
          <Button size="small" onClick={() => openEditField(r)}>
            Edytuj
          </Button>
          <Popconfirm
            title="Usunąć pole?"
            okText="Usuń"
            cancelText="Anuluj"
            okButtonProps={{ danger: true }}
            onConfirm={() => deleteField(r)}
          >
            <Button size="small" danger>
              Usuń
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  if (isLoading) return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;
  if (error) return <Alert type="error" message="Nie udało się pobrać słownika wyposażenia" />;

  const groups = data || [];

  const collapseItems = groups.map((group) => ({
    key: group.id,
    label: (
      <Space>
        <Text strong>{group.name}</Text>
        <Tag>{group.code}</Tag>
        <Text type="secondary">
          {group.fields?.length || 0}{' '}
          {group.fields?.length === 1 ? 'pole' : 'pól'}
        </Text>
        {!group.isActive && <Tag>Nieaktywna</Tag>}
      </Space>
    ),
    extra: (
      <Space onClick={(e) => e.stopPropagation()}>
        <Button
          size="small"
          onClick={(e) => {
            e.stopPropagation();
            openEditGroup(group);
          }}
        >
          Edytuj grupę
        </Button>
        <Button
          size="small"
          type="primary"
          onClick={(e) => {
            e.stopPropagation();
            openCreateField(group.id);
          }}
        >
          Dodaj pole
        </Button>
        <Popconfirm
          title="Usunąć grupę wraz z polami?"
          okText="Usuń"
          cancelText="Anuluj"
          okButtonProps={{ danger: true }}
          onConfirm={() => deleteGroup(group)}
        >
          <Button
            size="small"
            danger
            onClick={(e) => e.stopPropagation()}
          >
            Usuń grupę
          </Button>
        </Popconfirm>
      </Space>
    ),
    children: (
      <Table<DictField>
        rowKey="id"
        size="small"
        dataSource={group.fields || []}
        columns={fieldColumns}
        pagination={false}
        locale={{ emptyText: 'Brak pól w tej grupie' }}
      />
    ),
  }));

  const showOptions = fieldType === 'ENUM' || fieldType === 'MULTI';

  return (
    <div>
      <Space
        style={{ width: '100%', justifyContent: 'space-between', marginBottom: 16 }}
        align="start"
      >
        <div>
          <Title level={3} style={{ marginTop: 0, marginBottom: 4 }}>
            Słownik wyposażenia
          </Title>
          <Text type="secondary">
            Zarządzaj grupami wyposażenia (SHOW_*) oraz ich polami, typami i opcjami.
          </Text>
        </div>
        <Button type="primary" onClick={openCreateGroup}>
          Nowa grupa
        </Button>
      </Space>

      {groups.length === 0 ? (
        <Alert type="info" message="Brak zdefiniowanych grup wyposażenia" />
      ) : (
        <Collapse items={collapseItems} />
      )}

      {/* Modal grupy */}
      <Modal
        title={editingGroup ? 'Edytuj grupę' : 'Nowa grupa'}
        open={groupModalOpen}
        onOk={submitGroup}
        onCancel={() => setGroupModalOpen(false)}
        confirmLoading={groupSaving}
        okText="Zapisz"
        cancelText="Anuluj"
        destroyOnHidden
      >
        <Form form={groupForm} layout="vertical" initialValues={{ isActive: true, order: 0 }}>
          <Form.Item
            name="code"
            label="Kod"
            rules={[{ required: true, message: 'Kod jest wymagany' }]}
          >
            <Input placeholder="np. SHOW_COMFORT" />
          </Form.Item>
          <Form.Item
            name="name"
            label="Nazwa"
            rules={[{ required: true, message: 'Nazwa jest wymagana' }]}
          >
            <Input placeholder="np. Komfort" />
          </Form.Item>
          <Form.Item name="order" label="Kolejność">
            <InputNumber style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="isActive" label="Aktywna" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal pola */}
      <Modal
        title={editingField ? 'Edytuj pole' : 'Nowe pole'}
        open={fieldModalOpen}
        onOk={submitField}
        onCancel={() => setFieldModalOpen(false)}
        confirmLoading={fieldSaving}
        okText="Zapisz"
        cancelText="Anuluj"
        destroyOnHidden
      >
        <Form
          form={fieldForm}
          layout="vertical"
          initialValues={{ type: 'BOOLEAN', isActive: true, order: 0, options: [] }}
        >
          <Form.Item
            name="code"
            label="Kod"
            rules={[{ required: true, message: 'Kod jest wymagany' }]}
          >
            <Input placeholder="np. climate_control" />
          </Form.Item>
          <Form.Item
            name="name"
            label="Nazwa"
            rules={[{ required: true, message: 'Nazwa jest wymagana' }]}
          >
            <Input placeholder="np. Klimatyzacja" />
          </Form.Item>
          <Form.Item
            name="type"
            label="Typ"
            rules={[{ required: true, message: 'Typ jest wymagany' }]}
          >
            <Select options={TYPE_OPTIONS} />
          </Form.Item>
          {showOptions && (
            <Form.Item name="options" label="Opcje">
              <Select
                mode="tags"
                placeholder="Wpisz opcje i zatwierdź Enterem"
                tokenSeparators={[',']}
                open={false}
              />
            </Form.Item>
          )}
          <Form.Item name="order" label="Kolejność">
            <InputNumber style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="isActive" label="Aktywne" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
