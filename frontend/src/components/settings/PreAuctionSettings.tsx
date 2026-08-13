'use client';

/**
 * Opis: Progi automatycznej wysyłki zapowiedzi przedaukcyjnych — ile dni przed
 * planowanym terminem dealerzy dostają raport „planowana aukcja za…".
 *
 * Wartość trzymana jest jako lista dni po przecinku (np. „60,30”), bo tak samo
 * czyta ją sweeper po stronie serwera. Pusta lista = automat wyłączony; zapowiedzi
 * można wtedy wysyłać wyłącznie ręcznie z karty przedaukcji.
 */
import React, { useEffect, useState } from 'react';
import useSWR from 'swr';
import { Card, Form, Input, Button, App, Alert, Space, Tag } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';

/** Rozbiera „60, 30” na [60, 30]; odsiewa śmieci i duplikaty, sortuje malejąco. */
function parseProgi(raw: string): number[] {
  const liczby = raw
    .split(',')
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 3650);
  return [...new Set(liczby)].sort((a, b) => b - a);
}

export default function PreAuctionSettings() {
  const { message } = App.useApp();
  const { data, mutate } = useSWR<{ preAuctionReportDays?: string }>('/settings', fetcher);
  const [form] = Form.useForm<{ preAuctionReportDays: string }>();
  const [saving, setSaving] = useState(false);
  const [podglad, setPodglad] = useState<number[]>([]);

  useEffect(() => {
    if (!data) return;
    const wartosc = data.preAuctionReportDays ?? '60,30';
    form.setFieldsValue({ preAuctionReportDays: wartosc });
    setPodglad(parseProgi(wartosc));
  }, [data, form]);

  const onSave = async (values: { preAuctionReportDays: string }) => {
    setSaving(true);
    try {
      // Normalizujemy przed zapisem, żeby w bazie nie lądowało „60, 30, 30, abc”.
      const progi = parseProgi(values.preAuctionReportDays || '');
      await api.put('/settings', { preAuctionReportDays: progi.join(',') });
      form.setFieldsValue({ preAuctionReportDays: progi.join(',') });
      setPodglad(progi);
      message.success('Zapisano progi wysyłki zapowiedzi');
      await mutate();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Zapowiedzi przedaukcyjne" className="apple-card">
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Kiedy wysyłać raport o planowanych aukcjach"
        description="Podaj progi w dniach przed planowanym terminem, po przecinku. Każdy próg wysyła się raz na przedaukcję, do dealerów z jej grup mailingowych. Niezależnie od progów zapowiedź można wysłać ręcznie z karty przedaukcji."
      />
      <Form form={form} layout="vertical" onFinish={onSave}>
        <Form.Item
          name="preAuctionReportDays"
          label="Progi wysyłki (dni przed terminem)"
          extra="Np. 60,30 — dwa miesiące i miesiąc przed aukcją. Puste = wysyłka tylko ręczna."
        >
          <Input
            placeholder="60,30"
            onChange={(e) => setPodglad(parseProgi(e.target.value))}
          />
        </Form.Item>

        {podglad.length > 0 && (
          <Space wrap style={{ marginBottom: 16 }}>
            {podglad.map((d) => (
              <Tag key={d} color="purple">
                {d} dni przed ({Math.round(d / 30) >= 1 ? `~${Math.round(d / 30)} mies.` : `~${Math.round(d / 7)} tyg.`})
              </Tag>
            ))}
          </Space>
        )}

        <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving}>
          Zapisz progi
        </Button>
      </Form>
    </Card>
  );
}
