'use client';

/**
 * Opis: Wybór dostawcy wysyłki e-mail dla całego portalu. Konfiguracja każdego
 * dostawcy siedzi w osobnej karcie poniżej — tutaj decyduje się tylko, który
 * z nich jest używany, i sprawdza, czy faktycznie działa.
 *
 * Wybór trzymany jest w jednym kluczu ustawień (`emailProvider`), żeby nie dało się
 * włączyć dwóch dostawców naraz.
 */
import React, { useEffect, useState } from 'react';
import useSWR from 'swr';
import { Card, Form, Radio, Button, Typography, Tag, Space, App, Alert } from 'antd';
import { SaveOutlined, SendOutlined, MailOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';

const { Paragraph } = Typography;

export type Provider = 'smtp' | 'ses' | 'wzorapi';

const OPISY: Record<Provider, string> = {
  smtp: 'Maile idą przez serwer SMTP z karty „Poczta (SMTP)” poniżej.',
  ses: 'Maile idą bezpośrednio przez Amazon SES — konfiguracja w karcie „Amazon SES”.',
  wzorapi: 'Maile idą przez integrator Wzór API, który wysyła je z SES. Rozwiązanie tymczasowe.',
};

/** Czy dany dostawca ma komplet danych — ta sama reguła co w backendzie. */
function kompletny(p: Provider, data: Record<string, unknown>): boolean {
  if (p === 'ses') return !!(data.sesRegion && data.sesAccessKeyId && data.sesSecretSet && data.sesFrom);
  if (p === 'wzorapi') return !!(data.wzorApiUrl && data.wzorApiTokenSet);
  return !!(data.smtpHost && data.smtpUser && data.smtpPassSet);
}

export default function EmailProviderSettings() {
  const { message } = App.useApp();
  const { data, mutate } = useSWR('/settings', fetcher);
  const [form] = Form.useForm();
  // `wybrany` to tylko nadpisanie z formularza; dopóki jest null, obowiązuje stan z serwera.
  // Dzięki temu po zapisie nie trzeba ręcznie synchronizować dwóch źródeł prawdy.
  const [wybrany, setWybrany] = useState<Provider | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const zapisany = ((data?.emailProvider as Provider) || 'smtp');

  useEffect(() => {
    if (data) form.setFieldsValue({ emailProvider: data.emailProvider || 'smtp' });
  }, [data, form]);

  if (!data) return null;

  const provider = wybrany ?? zapisany;
  const gotowy = kompletny(zapisany, data);
  const brudny = provider !== zapisany;

  const onSave = async (values: { emailProvider: Provider }) => {
    setSaving(true);
    try {
      const { data: fresh } = await api.put('/settings/email-provider', { emailProvider: values.emailProvider });
      message.success('Zapisano dostawcę wysyłki e-mail');
      setWybrany(null); // od teraz znowu rządzi stan z serwera
      await mutate(fresh, { revalidate: false });
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      const { data: res } = await api.post('/settings/email/test');
      if (res.ok) message.success(`Testowy e-mail wysłany do ${res.to}`);
      else message.error(res.error || 'Nie udało się wysłać');
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card
      title={<span><MailOutlined /> Dostawca wysyłki e-mail</span>}
      className="apple-card"
      extra={gotowy ? <Tag color="green">Wysyłka aktywna</Tag> : <Tag color="orange">Wysyłka wyłączona</Tag>}
    >
      <Form form={form} layout="vertical" onFinish={onSave}>
        <Form.Item name="emailProvider" label="Czym portal wysyła powiadomienia i zaproszenia">
          <Radio.Group onChange={(e) => setWybrany(e.target.value)} optionType="button" buttonStyle="solid">
            <Radio.Button value="smtp">SMTP</Radio.Button>
            <Radio.Button value="ses">Amazon SES</Radio.Button>
            <Radio.Button value="wzorapi">Wzór API (SES)</Radio.Button>
          </Radio.Group>
        </Form.Item>

        <Paragraph type="secondary" style={{ fontSize: 12, marginTop: -8 }}>{OPISY[provider]}</Paragraph>

        {brudny && !kompletny(provider, data) && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            message="Wybrany dostawca nie ma jeszcze kompletnej konfiguracji"
            description="Po zapisaniu wysyłka maili będzie wyłączona, dopóki nie uzupełnisz jego danych w karcie poniżej. Linki zaproszeń i resetu hasła nadal zwraca panel."
          />
        )}
        {!brudny && !gotowy && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            message="Wysyłka maili jest wyłączona"
            description="Aktywny dostawca nie ma kompletnej konfiguracji. Portal działa normalnie, ale linki zaproszeń i resetu hasła trzeba przekazywać ręcznie z panelu."
          />
        )}

        <Space>
          <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving} disabled={!brudny}>
            Zapisz dostawcę
          </Button>
          <Button icon={<SendOutlined />} loading={testing} onClick={sendTest} disabled={!gotowy || brudny}>
            Wyślij testowy e-mail
          </Button>
        </Space>
        {brudny && (
          <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 8, marginBottom: 0 }}>
            Zapisz zmianę, aby test dotyczył faktycznie używanego dostawcy.
          </Paragraph>
        )}
      </Form>
    </Card>
  );
}
