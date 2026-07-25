'use client';

import React, { useState } from 'react';
import { Form, Input, Button, Card, Typography, App } from 'antd';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api, { apiError } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

const { Title, Text } = Typography;

export default function RegisterPage() {
  const { message } = App.useApp();
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);

  const onFinish = async (values: any) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', values);
      setAuth(data.token, data.user);
      message.success('Konto utworzone. Witamy!');
      router.replace('/dealer/aukcje');
    } catch (e) {
      message.error(apiError(e, 'Błąd rejestracji'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-bg">
      <Card className="glass-panel" style={{ width: 460 }}>
        <Title level={3} style={{ textAlign: 'center', marginBottom: 4 }}>
          Rejestracja dealera
        </Title>
        <Text type="secondary" style={{ display: 'block', textAlign: 'center', marginBottom: 24 }}>
          Załóż konto, aby licytować pojazdy
        </Text>
        <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
          <Form.Item name="companyName" label="Nazwa firmy" rules={[{ required: true, message: 'Podaj nazwę firmy' }]}>
            <Input size="large" placeholder="Auto-Salon Sp. z o.o." />
          </Form.Item>
          <Form.Item name="fullName" label="Imię i nazwisko" rules={[{ required: true, message: 'Podaj imię i nazwisko' }]}>
            <Input size="large" placeholder="Jan Kowalski" />
          </Form.Item>
          <Form.Item name="nip" label="NIP">
            <Input size="large" placeholder="1234567890" />
          </Form.Item>
          <Form.Item name="phone" label="Telefon">
            <Input size="large" placeholder="600100200" />
          </Form.Item>
          <Form.Item
            name="email"
            label="E-mail"
            rules={[
              { required: true, message: 'Podaj e-mail' },
              { type: 'email', message: 'Niepoprawny e-mail' },
            ]}
          >
            <Input size="large" placeholder="jan@firma.pl" />
          </Form.Item>
          <Form.Item name="password" label="Hasło" rules={[{ required: true, min: 6, message: 'Min. 6 znaków' }]}>
            <Input.Password size="large" placeholder="••••••" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 12 }}>
            <Button type="primary" htmlType="submit" loading={loading} block size="large">
              Utwórz konto
            </Button>
          </Form.Item>
        </Form>
        <div style={{ textAlign: 'center' }}>
          <Text type="secondary">
            Masz już konto? <Link href="/login">Zaloguj się</Link>
          </Text>
        </div>
      </Card>
    </div>
  );
}
