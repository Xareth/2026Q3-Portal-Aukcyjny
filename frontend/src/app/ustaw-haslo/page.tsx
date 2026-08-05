'use client';

/**
 * Opis: Publiczna strona ustawiania hasła z tokenu (zaproszenie INVITE lub reset RESET).
 * Odczytuje token z query, weryfikuje go w API i pozwala ustawić nowe hasło.
 */
import React, { Suspense, useEffect, useState } from 'react';
import { Form, Input, Button, Card, Typography, App, Spin, Alert } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import api, { apiError } from '@/lib/api';

const { Title, Text } = Typography;

type TokenType = 'INVITE' | 'RESET';

interface TokenInfo {
  valid: true;
  type: TokenType;
  email: string;
  fullName: string;
}

function SetPasswordInner() {
  const { message } = App.useApp();
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';

  const [checking, setChecking] = useState(true);
  const [info, setInfo] = useState<TokenInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [form] = Form.useForm<{ newPassword: string; confirm: string }>();

  useEffect(() => {
    let active = true;
    if (!token) {
      setChecking(false);
      setInfo(null);
      return;
    }
    (async () => {
      try {
        const { data } = await api.get(`/auth/token/${token}`);
        if (!active) return;
        if (data?.valid) {
          setInfo(data as TokenInfo);
        } else {
          setInfo(null);
        }
      } catch {
        if (active) setInfo(null);
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  const onFinish = async (values: { newPassword: string }) => {
    setLoading(true);
    try {
      await api.post('/auth/set-password', { token, newPassword: values.newPassword });
      message.success('Hasło ustawione');
      router.push('/login');
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-bg">
      <Card className="glass-panel" style={{ width: 420 }}>
        {checking ? (
          <div style={{ textAlign: 'center', padding: '32px 0' }}>
            <Spin size="large" />
          </div>
        ) : !info ? (
          <div>
            <Alert
              type="error"
              showIcon
              message="Link jest nieprawidłowy lub wygasł"
              style={{ marginBottom: 16 }}
            />
            <div style={{ textAlign: 'center' }}>
              <Text type="secondary">
                <Link href="/przypomnienie">Wyślij nowy link</Link>
                {' · '}
                <Link href="/login">Wróć do logowania</Link>
              </Text>
            </div>
          </div>
        ) : (
          <>
            <div style={{ textAlign: 'center', marginBottom: 24 }}>
              <Title level={3} style={{ marginTop: 12, marginBottom: 4 }}>
                {info.type === 'INVITE' ? 'Ustaw hasło do konta' : 'Ustaw nowe hasło'}
              </Title>
              {info.type === 'INVITE' && (
                <Text type="secondary">
                  Witaj{info.fullName ? `, ${info.fullName}` : ''}! Twój login to {info.email}.
                </Text>
              )}
              {info.type === 'RESET' && info.email && (
                <Text type="secondary">{info.email}</Text>
              )}
            </div>
            <Form form={form} onFinish={onFinish} layout="vertical" requiredMark={false}>
              <Form.Item
                name="newPassword"
                rules={[
                  { required: true, message: 'Podaj hasło' },
                  { min: 10, message: 'Hasło musi mieć co najmniej 10 znaków' },
              { pattern: /\p{L}/u, message: 'Hasło musi zawierać co najmniej jedną literę' },
              { pattern: /\d/, message: 'Hasło musi zawierać co najmniej jedną cyfrę' },
                ]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="Nowe hasło"
                  size="large"
                  autoComplete="new-password"
                />
              </Form.Item>
              <Form.Item
                name="confirm"
                dependencies={['newPassword']}
                rules={[
                  { required: true, message: 'Powtórz hasło' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (!value || getFieldValue('newPassword') === value) {
                        return Promise.resolve();
                      }
                      return Promise.reject(new Error('Hasła nie są takie same'));
                    },
                  }),
                ]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="Powtórz hasło"
                  size="large"
                  autoComplete="new-password"
                />
              </Form.Item>
              <Form.Item style={{ marginBottom: 12 }}>
                <Button type="primary" htmlType="submit" loading={loading} block size="large">
                  Ustaw hasło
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

export default function SetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="auth-bg">
          <Spin size="large" />
        </div>
      }
    >
      <SetPasswordInner />
    </Suspense>
  );
}
