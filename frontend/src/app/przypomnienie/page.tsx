'use client';

/**
 * Opis: Publiczna strona "nie pamiętam hasła". Wysyła e-mail z linkiem do ustawienia hasła.
 * Nie ujawnia, czy konto istnieje.
 */
import React, { useState } from 'react';
import { Form, Input, Button, Card, Typography, App, Result } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import Link from 'next/link';
import api, { apiError } from '@/lib/api';

const { Title, Text } = Typography;

export default function ForgotPasswordPage() {
  const { message } = App.useApp();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const onFinish = async (values: { email: string }) => {
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email: values.email });
      setSent(true);
    } catch (e: any) {
      if (e?.response?.status === 429) {
        message.error('Zbyt wiele prób, spróbuj później');
      } else {
        message.error(apiError(e));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-bg">
      <Card className="glass-panel" style={{ width: 420 }}>
        {sent ? (
          <>
            <Result
              status="success"
              title="Sprawdź skrzynkę"
              subTitle="Jeśli konto istnieje, wysłaliśmy e-mail z linkiem do ustawienia hasła."
            />
            <div style={{ textAlign: 'center' }}>
              <Text type="secondary">
                <Link href="/login">Wróć do logowania</Link>
              </Text>
            </div>
          </>
        ) : (
          <>
            <div style={{ textAlign: 'center', marginBottom: 24 }}>
              <Title level={3} style={{ marginTop: 12, marginBottom: 4 }}>
                Nie pamiętasz hasła?
              </Title>
              <Text type="secondary">
                Podaj adres e-mail, a wyślemy link do ustawienia nowego hasła.
              </Text>
            </div>
            <Form name="forgot" onFinish={onFinish} layout="vertical" requiredMark={false}>
              <Form.Item
                name="email"
                rules={[
                  { required: true, message: 'Podaj adres e-mail' },
                  { type: 'email', message: 'Niepoprawny e-mail' },
                ]}
              >
                <Input prefix={<UserOutlined />} placeholder="E-mail" size="large" autoComplete="username" />
              </Form.Item>
              <Form.Item style={{ marginBottom: 12 }}>
                <Button type="primary" htmlType="submit" loading={loading} block size="large">
                  Wyślij link
                </Button>
              </Form.Item>
            </Form>
            <div style={{ textAlign: 'center' }}>
              <Text type="secondary">
                <Link href="/login">Wróć do logowania</Link>
              </Text>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
