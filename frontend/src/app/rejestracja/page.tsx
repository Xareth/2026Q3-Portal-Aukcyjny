'use client';

/**
 * Opis: Wniosek o rejestrację dealera. Nie tworzy konta od razu — wysyła wniosek,
 * który administrator akceptuje lub odrzuca. Po akceptacji użytkownik dostaje
 * e-mail z linkiem do ustawienia hasła.
 */
import React, { useState } from 'react';
import { Form, Input, Button, Card, Typography, App, Result } from 'antd';
import Link from 'next/link';
import api, { apiError } from '@/lib/api';

const { Title, Text } = Typography;
const { TextArea } = Input;

export default function RegisterPage() {
  const { message } = App.useApp();
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const onFinish = async (values: any) => {
    setLoading(true);
    try {
      await api.post('/registration-requests', values);
      setSubmitted(true);
    } catch (e) {
      message.error(apiError(e, 'Nie udało się złożyć wniosku'));
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="auth-bg">
        <Card className="glass-panel" style={{ width: 460 }}>
          <Result
            status="success"
            title="Wniosek złożony"
            subTitle="Dziękujemy! Twój wniosek o rejestrację trafił do administratora. Po akceptacji otrzymasz e-mail z linkiem do ustawienia hasła."
            extra={<Link href="/login"><Button type="primary">Wróć do logowania</Button></Link>}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="auth-bg">
      <Card className="glass-panel" style={{ width: 460 }}>
        <Title level={3} style={{ textAlign: 'center', marginBottom: 4 }}>
          Wniosek o rejestrację
        </Title>
        <Text type="secondary" style={{ display: 'block', textAlign: 'center', marginBottom: 24 }}>
          Złóż wniosek — po akceptacji administratora dostaniesz dostęp do licytacji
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
          <Form.Item name="message" label="Wiadomość (opcjonalnie)">
            <TextArea rows={3} placeholder="Np. czym się zajmujecie, skąd o nas wiecie..." />
          </Form.Item>
          <Form.Item style={{ marginBottom: 12 }}>
            <Button type="primary" htmlType="submit" loading={loading} block size="large">
              Złóż wniosek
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
