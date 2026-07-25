'use client';

/**
 * Opis: Tworzenie nowego ogłoszenia. Po zapisie przekierowanie do edycji,
 * aby dodać zdjęcia i wyposażenie.
 */
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Typography, App, Button } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import api, { apiError } from '@/lib/api';
import ListingForm from '@/components/ListingForm';

const { Title } = Typography;

export default function NewListingPage() {
  const router = useRouter();
  const { message } = App.useApp();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (values: any) => {
    setSubmitting(true);
    try {
      const { data } = await api.post('/listings', values);
      message.success('Ogłoszenie utworzone');
      router.push(`/importer/ogloszenia/${data.id}`);
    } catch (e) {
      message.error(apiError(e, 'Nie udało się utworzyć ogłoszenia'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <Button icon={<ArrowLeftOutlined />} type="text" onClick={() => router.push('/importer/ogloszenia')} style={{ marginBottom: 12 }}>
        Wróć do ogłoszeń
      </Button>
      <Title level={3} style={{ marginTop: 0 }}>
        Nowe ogłoszenie
      </Title>
      <ListingForm onSubmit={handleSubmit} submitting={submitting} submitLabel="Utwórz ogłoszenie" />
    </div>
  );
}
