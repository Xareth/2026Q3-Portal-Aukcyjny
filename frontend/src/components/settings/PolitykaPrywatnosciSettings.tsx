'use client';

/**
 * Opis: Edytor polityki prywatności (admin). Treść jest widoczna dla wszystkich
 * użytkowników na stronie /polityka-prywatnosci, na którą powołuje się Regulamin.
 * Zapis przez PUT /settings { politykaPrywatnosci }.
 */
import React, { useEffect, useState } from 'react';
import useSWR from 'swr';
import { Card, Input, Button, Typography, App, Space, Alert } from 'antd';
import { SaveOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';
import { formatDateTime } from '@/lib/format';

const { Text, Paragraph } = Typography;
const { TextArea } = Input;

export default function PolitykaPrywatnosciSettings() {
  const { message } = App.useApp();
  const { data, mutate } = useSWR<{ politykaPrywatnosci: string; updatedAt: string | null }>(
    '/settings/polityka-prywatnosci',
    fetcher,
  );
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (data && !loaded) {
      setValue(data.politykaPrywatnosci || '');
      setLoaded(true);
    }
  }, [data, loaded]);

  const onSave = async () => {
    setSaving(true);
    try {
      await api.put('/settings', { politykaPrywatnosci: value });
      message.success('Polityka prywatności zapisana');
      mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  const empty = loaded && !value.trim();

  return (
    <Card
      className="apple-card"
      title={<span><SafetyCertificateOutlined /> Polityka prywatności</span>}
      extra={data?.updatedAt && data.politykaPrywatnosci
        ? <Text type="secondary" style={{ fontSize: 12 }}>ostatnia zmiana: {formatDateTime(data.updatedAt)}</Text>
        : null}
    >
      {empty && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="Polityka prywatności nie jest uzupełniona"
          description="Portal przetwarza dane osobowe, a Regulamin powołuje się na odrębną politykę prywatności. Bez tej treści strona /polityka-prywatnosci jest pusta."
        />
      )}
      <Paragraph type="secondary" style={{ fontSize: 13 }}>
        Treść jest widoczna dla wszystkich użytkowników w zakładce „Polityka prywatności". Zwykły tekst — puste linie tworzą akapity.
      </Paragraph>
      <TextArea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        autoSize={{ minRows: 12, maxRows: 30 }}
        placeholder={'1. Administrator danych\n\nAdministratorem danych osobowych jest...'}
      />
      <Space style={{ marginTop: 12 }}>
        <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={onSave}>
          Zapisz politykę prywatności
        </Button>
      </Space>
    </Card>
  );
}
