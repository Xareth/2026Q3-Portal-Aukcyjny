'use client';

/**
 * Opis: Integracja wysyłki e-mail przez Wzór API (Amazon SES) — rozwiązanie
 * TYMCZASOWE do pokazania pełnej funkcjonalności. Maile lecą przez integrator
 * (np. integrator.motortest.pl → SES z domeny motortest.pl). Token nie wraca z serwera.
 */
import React, { useEffect, useState } from 'react';
import useSWR from 'swr';
import { Card, Form, Input, Button, Typography, Tag, Space, App, Alert } from 'antd';
import { SaveOutlined, SendOutlined, CloudServerOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';
import type { Provider } from '@/components/settings/EmailProviderSettings';

const { Paragraph } = Typography;

export default function WzorApiEmailSettings() {
  const { message } = App.useApp();
  const { data, mutate } = useSWR('/settings', fetcher);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (data) form.setFieldsValue({ wzorApiUrl: data.wzorApiUrl || '', wzorApiToken: '' });
  }, [data, form]);

  if (!data) return null;
  const provider = (data.emailProvider as Provider) || 'smtp';
  const kompletny = !!data.wzorApiUrl && !!data.wzorApiTokenSet;
  const active = provider === 'wzorapi' && kompletny;

  const onSave = async (values: { wzorApiUrl?: string; wzorApiToken?: string }, ustawJakoDostawce = false) => {
    setSaving(true);
    try {
      const payload: Record<string, string> = { wzorApiUrl: values.wzorApiUrl || '' };
      if (values.wzorApiToken) payload.wzorApiToken = values.wzorApiToken;
      if (ustawJakoDostawce) payload.emailProvider = 'wzorapi';
      const { data: fresh } = await api.put('/settings/email-provider', payload);
      message.success(ustawJakoDostawce ? 'Zapisano — maile idą teraz przez Wzór API' : 'Zapisano ustawienia Wzór API');
      await mutate(fresh, { revalidate: false });
      form.setFieldValue('wzorApiToken', '');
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
      title={<span><CloudServerOutlined /> E-mail przez Wzór API (Amazon SES)</span>}
      className="apple-card"
      extra={
        active ? <Tag color="green">Aktywne</Tag>
          : kompletny ? <Tag color="blue">Skonfigurowane (nieaktywne)</Tag>
            : <Tag>Nieskonfigurowane</Tag>
      }
    >
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        message="Rozwiązanie tymczasowe (demo)"
        description="Maile mogą lecieć przez Twój Wzór API (integrator), który wysyła je z Amazon SES (domena motortest.pl). Podaj adres serwera i token API (scope module:email:write). Token jest zapisywany bezpiecznie i nie wraca do przeglądarki. Docelowo lepiej użyć bezpośredniej integracji z SES z karty powyżej."
      />
      <Form form={form} layout="vertical" onFinish={(v) => onSave(v)}>
        <Form.Item
          name="wzorApiUrl"
          label="Adres serwera Wzór API"
          tooltip="Bazowy URL integratora. Wysyłka idzie na POST {URL}/api/email/send"
        >
          <Input placeholder="https://integrator.motortest.pl" />
        </Form.Item>
        <Form.Item
          name="wzorApiToken"
          label="Token API (Bearer)"
          tooltip="Klucz z panelu Wzór API ze scope module:email:write. Zostaw puste, aby nie zmieniać."
        >
          <Input.Password
            placeholder={data.wzorApiTokenSet ? '•••••••• (ustawiony — zostaw puste, by nie zmieniać)' : 'wklej token API'}
            autoComplete="new-password"
          />
        </Form.Item>

        <Space wrap>
          <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving}>Zapisz</Button>
          {provider !== 'wzorapi' && (
            <Button
              icon={<SaveOutlined />}
              loading={saving}
              onClick={() => form.validateFields().then((v) => onSave(v, true))}
            >
              Zapisz i ustaw jako dostawcę
            </Button>
          )}
          <Button icon={<SendOutlined />} loading={testing} onClick={sendTest} disabled={!active}>
            Wyślij testowy e-mail
          </Button>
        </Space>
        {!kompletny && (
          <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 8, marginBottom: 0 }}>
            Uzupełnij adres serwera i token, zapisz — wtedy test będzie dostępny.
          </Paragraph>
        )}
        {kompletny && provider !== 'wzorapi' && (
          <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 8, marginBottom: 0 }}>
            Konfiguracja jest kompletna, ale maile idą teraz innym dostawcą.
          </Paragraph>
        )}
      </Form>
    </Card>
  );
}
