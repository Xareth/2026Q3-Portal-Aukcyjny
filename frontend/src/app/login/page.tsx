'use client';

import React, { useState } from 'react';
import { Form, Input, Button, Card, Typography, App } from 'antd';
import { UserOutlined, LockOutlined, CarOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api, { apiError } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { useBranding, hasContact } from '@/lib/useBranding';

const { Title, Text } = Typography;

export default function LoginPage() {
  const { message } = App.useApp();
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const b = useBranding();

  const onFinish = async (values: { email: string; password: string }) => {
    setLoading(true);
    try {
      // Token trafia do ciasteczka httpOnly ustawianego przez backend — w odpowiedzi
      // przychodzą wyłącznie dane profilu do wyświetlenia.
      const { data } = await api.post('/auth/login', values);
      setAuth(data.user);
      message.success('Zalogowano pomyślnie');
      router.replace(data.user.role === 'DEALER' ? '/dealer/aukcje' : '/importer/aukcje');
    } catch (e) {
      message.error(apiError(e, 'Błąd logowania'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-bg">
      <Card className="glass-panel" style={{ width: 420 }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          {b.logoUrl ? (
            <img src={b.logoUrl} alt="logo" style={{ maxHeight: 56, maxWidth: 220, objectFit: 'contain' }} />
          ) : (
            <CarOutlined style={{ fontSize: 40, color: '#0a84ff' }} />
          )}
          <Title level={3} style={{ marginTop: 12, marginBottom: 4 }}>
            {b.portalName}
          </Title>
          <Text type="secondary">Aukcje samochodów używanych</Text>
        </div>
        <Form name="login" onFinish={onFinish} layout="vertical" requiredMark={false}>
          <Form.Item
            name="email"
            rules={[
              { required: true, message: 'Podaj adres e-mail' },
              { type: 'email', message: 'Niepoprawny e-mail' },
            ]}
          >
            <Input prefix={<UserOutlined />} placeholder="E-mail" size="large" autoComplete="username" />
          </Form.Item>
          <Form.Item name="password" rules={[{ required: true, message: 'Podaj hasło' }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="Hasło" size="large" autoComplete="current-password" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 12 }}>
            <Button type="primary" htmlType="submit" loading={loading} block size="large">
              Zaloguj się
            </Button>
          </Form.Item>
        </Form>
        <div style={{ textAlign: 'center' }}>
          <Text type="secondary">
            Jesteś dealerem? <Link href="/rejestracja">Zawnioskuj o dostęp</Link>
          </Text>
          <div style={{ marginTop: 4 }}>
            <Link href="/przypomnienie" style={{ fontSize: 13 }}>Nie pamiętasz hasła?</Link>
          </div>
        </div>
        {hasContact(b) && (
          <div style={{ textAlign: 'center', marginTop: 16, paddingTop: 16, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Pomoc:{' '}
              {b.contactPhone && <a href={`tel:${b.contactPhone.replace(/\s/g, '')}`}>{b.contactPhone}</a>}
              {b.contactPhone && b.contactEmail && ' · '}
              {b.contactEmail && <a href={`mailto:${b.contactEmail}`}>{b.contactEmail}</a>}
            </Text>
          </div>
        )}
      </Card>
    </div>
  );
}
