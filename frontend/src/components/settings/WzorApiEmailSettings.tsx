'use client';

/**
 * Opis: Integracja wysyłki e-mail przez Wzór API (Amazon SES) — rozwiązanie
 * TYMCZASOWE do pokazania pełnej funkcjonalności. Maile lecą przez integrator
 * (np. integrator.motortest.pl → SES z domeny motortest.pl). Token nie wraca z serwera.
 */
import React, { useEffect, useState } from 'react';
import useSWR from 'swr';
import { Card, Form, Input, Radio, Button, Typography, Tag, Space, App, Alert } from 'antd';
import { SaveOutlined, SendOutlined, CloudServerOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';

const { Text, Paragraph } = Typography;

export default function WzorApiEmailSettings() {
  const { message } = App.useApp();
  const { data, mutate } = useSWR('/settings', fetcher);
  const [form] = Form.useForm();
  const [provider, setProvider] = useState<'smtp' | 'wzorapi'>('smtp');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (data) {
      const p = (data.emailProvider as 'smtp' | 'wzorapi') || 'smtp';
      setProvider(p);
      form.setFieldsValue({ emailProvider: p, wzorApiUrl: data.wzorApiUrl || '', wzorApiToken: '' });
    }
  }, [data, form]);

  if (!data) return null;
  const active = provider === 'wzorapi' && !!data.wzorApiUrl && !!data.wzorApiTokenSet;

  const onSave = async (values: any) => {
    setSaving(true);
    try {
      const payload: any = {
        emailProvider: values.emailProvider,
        wzorApiUrl: values.wzorApiUrl || '',
      };
      if (values.wzorApiToken) payload.wzorApiToken = values.wzorApiToken;
      const { data: fresh } = await api.put('/settings/email-provider', payload);
      message.success('Zapisano ustawienia dostawcy e-mail');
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
      extra={active ? <Tag color="green">Aktywne</Tag> : <Tag>Nieaktywne</Tag>}
    >
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        message="Rozwiązanie tymczasowe (demo)"
        description="Do pokazania pełnej funkcjonalności maile mogą lecieć przez Twój Wzór API (integrator), który wysyła je z Amazon SES (domena motortest.pl). Wybierz dostawcę Wzór API (SES), podaj adres serwera i token API (scope module:email:write). Token jest zapisywany bezpiecznie i nie wraca do przeglądarki."
      />
      <Form form={form} layout="vertical" onFinish={onSave}>
        <Form.Item name="emailProvider" label="Dostawca wysyłki e-mail">
          <Radio.Group onChange={(e) => setProvider(e.target.value)} optionType="button" buttonStyle="solid">
            <Radio.Button value="smtp">SMTP</Radio.Button>
            <Radio.Button value="wzorapi">Wzór API (SES)</Radio.Button>
          </Radio.Group>
        </Form.Item>

        <Form.Item
          name="wzorApiUrl"
          label="Adres serwera Wzór API"
          tooltip="Bazowy URL integratora. Wysyłka idzie na POST {URL}/api/email/send"
        >
          <Input placeholder="https://integrator.motortest.pl" disabled={provider !== 'wzorapi'} />
        </Form.Item>
        <Form.Item
          name="wzorApiToken"
          label="Token API (Bearer)"
          tooltip="Klucz z panelu Wzór API ze scope module:email:write. Zostaw puste, aby nie zmieniać."
        >
          <Input.Password
            placeholder={data.wzorApiTokenSet ? '•••••••• (ustawiony — zostaw puste, by nie zmieniać)' : 'wklej token API'}
            autoComplete="new-password"
            disabled={provider !== 'wzorapi'}
          />
        </Form.Item>

        <Space>
          <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving}>Zapisz dostawcę</Button>
          <Button icon={<SendOutlined />} loading={testing} onClick={sendTest} disabled={!active}>
            Wyślij testowy e-mail
          </Button>
        </Space>
        {provider === 'wzorapi' && !active && (
          <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 8, marginBottom: 0 }}>
            Uzupełnij adres serwera i token, zapisz — wtedy test będzie dostępny.
          </Paragraph>
        )}
        {provider === 'smtp' && (
          <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 8, marginBottom: 0 }}>
            Wybrano SMTP — maile idą przez ustawienia SMTP powyżej.
          </Paragraph>
        )}
      </Form>
    </Card>
  );
}
