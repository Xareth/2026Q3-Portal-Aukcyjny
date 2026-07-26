'use client';

/**
 * Opis: Edytor regulaminu portalu (admin). Treść jest widoczna dla wszystkich
 * użytkowników na stronie /regulamin. Zapis przez PUT /settings { regulamin }.
 */
import React, { useEffect, useState } from 'react';
import useSWR from 'swr';
import { Card, Input, Button, Typography, App, Space } from 'antd';
import { SaveOutlined, FileTextOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';
import { formatDateTime } from '@/lib/format';

const { Text, Paragraph } = Typography;
const { TextArea } = Input;

export default function RegulaminSettings() {
  const { message } = App.useApp();
  const { data, mutate } = useSWR<{ regulamin: string; updatedAt: string | null }>('/settings/regulamin', fetcher);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (data && !loaded) {
      setValue(data.regulamin || '');
      setLoaded(true);
    }
  }, [data, loaded]);

  const onSave = async () => {
    setSaving(true);
    try {
      await api.put('/settings', { regulamin: value });
      message.success('Regulamin zapisany');
      mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      className="apple-card"
      title={<span><FileTextOutlined /> Regulamin</span>}
      extra={data?.updatedAt ? <Text type="secondary" style={{ fontSize: 12 }}>ostatnia zmiana: {formatDateTime(data.updatedAt)}</Text> : null}
    >
      <Paragraph type="secondary" style={{ fontSize: 13 }}>
        Treść regulaminu jest widoczna dla wszystkich użytkowników w zakładce „Regulamin". Zwykły tekst — puste linie tworzą akapity.
      </Paragraph>
      <TextArea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        autoSize={{ minRows: 12, maxRows: 30 }}
        placeholder={'§1. Postanowienia ogólne\n\n1. Niniejszy regulamin określa zasady korzystania z portalu aukcyjnego...'}
      />
      <Space style={{ marginTop: 12 }}>
        <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={onSave}>
          Zapisz regulamin
        </Button>
      </Space>
    </Card>
  );
}
