'use client';

import React, { useEffect, useState } from 'react';
import useSWR from 'swr';
import { Card, Form, Input, InputNumber, Switch, Button, Typography, Tag, Space, App, Alert } from 'antd';
import { SaveOutlined, SendOutlined, MailOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';

const { Text, Paragraph } = Typography;

/** Konfiguracja poczty (SMTP) — skrzynka noreply importera. Hasło nigdy nie wraca z serwera. */
export default function SmtpSettings() {
  const { message } = App.useApp();
  const { data, mutate } = useSWR('/settings', fetcher);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (data) {
      form.setFieldsValue({
        smtpHost: data.smtpHost,
        smtpPort: data.smtpPort ? Number(data.smtpPort) : 587,
        smtpSecure: data.smtpSecure === 'true',
        smtpUser: data.smtpUser,
        smtpFrom: data.smtpFrom,
        smtpPass: '',
      });
    }
  }, [data, form]);

  if (!data) return null;
  const configured = !!(data.smtpHost && data.smtpUser && data.smtpPassSet);

  const onSave = async (values: any) => {
    setSaving(true);
    try {
      const payload: any = {
        smtpHost: values.smtpHost || '',
        smtpPort: values.smtpPort,
        smtpSecure: !!values.smtpSecure,
        smtpUser: values.smtpUser || '',
        smtpFrom: values.smtpFrom || '',
      };
      if (values.smtpPass) payload.smtpPass = values.smtpPass; // puste = bez zmian
      const { data: fresh } = await api.put('/settings/smtp', payload);
      message.success('Ustawienia SMTP zapisane');
      await mutate(fresh, { revalidate: false });
      form.setFieldValue('smtpPass', '');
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
      title={<span><MailOutlined /> Poczta (SMTP)</span>}
      className="apple-card"
      extra={configured ? <Tag color="green">Skonfigurowane</Tag> : <Tag>Wyłączone</Tag>}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Podłącz skrzynkę noreply importera"
        description="Bez konfiguracji SMTP maile są wyłączone, a linki zaproszeń/resetu zwraca panel. Hasło jest zapisywane bezpiecznie i nie jest zwracane do przeglądarki."
      />
      <Form form={form} layout="vertical" onFinish={onSave}>
        <Form.Item name="smtpHost" label="Serwer SMTP (host)">
          <Input placeholder="smtp.domena.pl" />
        </Form.Item>
        <Space size="large" style={{ display: 'flex' }}>
          <Form.Item name="smtpPort" label="Port" style={{ flex: '0 0 120px' }}>
            <InputNumber min={1} max={65535} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="smtpSecure" label="SSL/TLS (secure)" valuePropName="checked" tooltip="Zwykle: port 465 = wł., port 587 = wył. (STARTTLS)">
            <Switch />
          </Form.Item>
        </Space>
        <Form.Item name="smtpUser" label="Login (użytkownik)">
          <Input placeholder="noreply@domena.pl" autoComplete="off" />
        </Form.Item>
        <Form.Item
          name="smtpPass"
          label="Hasło"
          tooltip="Zostaw puste, aby nie zmieniać zapisanego hasła."
        >
          <Input.Password placeholder={data.smtpPassSet ? '•••••••• (ustawione — zostaw puste, by nie zmieniać)' : 'hasło lub app-password'} autoComplete="new-password" />
        </Form.Item>
        <Form.Item name="smtpFrom" label="Nadawca (From)" tooltip='Np. "Portal Aukcyjny <noreply@domena.pl>"'>
          <Input placeholder="Portal Aukcyjny <noreply@domena.pl>" />
        </Form.Item>

        <Space>
          <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving}>Zapisz SMTP</Button>
          <Button icon={<SendOutlined />} loading={testing} onClick={sendTest} disabled={!configured}>
            Wyślij testowy e-mail
          </Button>
        </Space>
        {!configured && <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 8, marginBottom: 0 }}>Test dostępny po zapisaniu poprawnej konfiguracji.</Paragraph>}
      </Form>
    </Card>
  );
}
