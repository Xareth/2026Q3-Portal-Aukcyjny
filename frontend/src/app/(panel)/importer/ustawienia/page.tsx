'use client';

import React, { useEffect, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import {
  Card, Form, Input, Button, Typography, App, Spin, Alert, Upload, Space, Divider, Row, Col,
} from 'antd';
import { UploadOutlined, DeleteOutlined, SaveOutlined, PictureOutlined } from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';
import { BRANDING_KEY } from '@/lib/useBranding';
import { useAuthStore } from '@/stores/authStore';
import SmtpSettings from '@/components/settings/SmtpSettings';
import EmailProviderSettings from '@/components/settings/EmailProviderSettings';
import WzorApiEmailSettings from '@/components/settings/WzorApiEmailSettings';
import SesSettings from '@/components/settings/SesSettings';
import ApiKeysManager from '@/components/settings/ApiKeysManager';
import RegulaminSettings from '@/components/settings/RegulaminSettings';
import PolitykaPrywatnosciSettings from '@/components/settings/PolitykaPrywatnosciSettings';
import PreAuctionSettings from '@/components/settings/PreAuctionSettings';

const { Title, Text } = Typography;
const { TextArea } = Input;

export default function SettingsPage() {
  const { message } = App.useApp();
  const { mutate: globalMutate } = useSWRConfig();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'ADMIN';

  const { data, error, isLoading, mutate } = useSWR(isAdmin ? '/settings' : null, fetcher);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<'logo' | 'favicon' | null>(null);

  useEffect(() => {
    if (data) form.setFieldsValue(data);
  }, [data, form]);

  if (!isAdmin) {
    return <Alert type="warning" showIcon message="Tylko administrator ma dostęp do ustawień portalu." />;
  }
  if (isLoading) return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;
  if (error) return <Alert type="error" message="Nie udało się pobrać ustawień" />;

  const refreshEverywhere = async (fresh: any) => {
    await mutate(fresh, { revalidate: false });
    await globalMutate(BRANDING_KEY); // odśwież branding w całej aplikacji (sidebar, tytuł, favicon)
  };

  const onSave = async (values: any) => {
    setSaving(true);
    try {
      const { data: fresh } = await api.put('/settings', values);
      message.success('Ustawienia zapisane');
      await refreshEverywhere(fresh);
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  const uploadBranding = async (kind: 'logo' | 'favicon', file: File) => {
    setUploading(kind);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { data: fresh } = await api.post(`/settings/${kind}`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      message.success(kind === 'logo' ? 'Logo zaktualizowane' : 'Favicon zaktualizowany');
      await refreshEverywhere(fresh);
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setUploading(null);
    }
  };

  const clearBranding = async (kind: 'logo' | 'favicon') => {
    try {
      const { data: fresh } = await api.delete(`/settings/${kind}`);
      message.success('Usunięto');
      await refreshEverywhere(fresh);
    } catch (e) {
      message.error(apiError(e));
    }
  };

  return (
    <div style={{ maxWidth: 900 }}>
      <Title level={3} style={{ marginTop: 0 }}>Ustawienia portalu</Title>
      <Text type="secondary">Branding i dane kontaktowe widoczne dla wszystkich użytkowników (także na stronie logowania).</Text>

      <Row gutter={[20, 20]} style={{ marginTop: 20 }}>
        {/* Branding graficzny */}
        <Col xs={24} lg={10}>
          <Card title="Logo i favicon" className="apple-card">
            <Text type="secondary" style={{ fontSize: 13 }}>Logo (widoczne w menu i na logowaniu)</Text>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, margin: '10px 0 20px' }}>
              <div style={{ width: 120, height: 60, background: 'var(--surface-sunken)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {data.logoUrl ? (
                  <img src={data.logoUrl} alt="logo" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                ) : (
                  <PictureOutlined style={{ fontSize: 28, color: 'var(--icon-placeholder)' }} />
                )}
              </div>
              <Space direction="vertical">
                <Upload showUploadList={false} accept="image/*" beforeUpload={(f) => { uploadBranding('logo', f as File); return false; }}>
                  <Button icon={<UploadOutlined />} loading={uploading === 'logo'}>Wgraj logo</Button>
                </Upload>
                {data.logoUrl && (
                  <Button size="small" danger icon={<DeleteOutlined />} onClick={() => clearBranding('logo')}>Usuń</Button>
                )}
              </Space>
            </div>

            <Divider style={{ margin: '4px 0 16px' }} />

            <Text type="secondary" style={{ fontSize: 13 }}>Favicon (ikona karty przeglądarki)</Text>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 10 }}>
              <div style={{ width: 48, height: 48, background: 'var(--surface-sunken)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {data.faviconUrl ? (
                  <img src={data.faviconUrl} alt="favicon" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                ) : (
                  <PictureOutlined style={{ fontSize: 20, color: 'var(--icon-placeholder)' }} />
                )}
              </div>
              <Space direction="vertical">
                <Upload showUploadList={false} accept="image/png,image/x-icon,image/svg+xml,image/webp" beforeUpload={(f) => { uploadBranding('favicon', f as File); return false; }}>
                  <Button icon={<UploadOutlined />} loading={uploading === 'favicon'}>Wgraj favicon</Button>
                </Upload>
                {data.faviconUrl && (
                  <Button size="small" danger icon={<DeleteOutlined />} onClick={() => clearBranding('favicon')}>Usuń</Button>
                )}
              </Space>
            </div>
          </Card>
        </Col>

        {/* Dane tekstowe */}
        <Col xs={24} lg={14}>
          <Card title="Nazwa i kontakt" className="apple-card">
            <Form form={form} layout="vertical" onFinish={onSave}>
              <Form.Item name="portalName" label="Nazwa portalu" rules={[{ required: true, message: 'Podaj nazwę portalu' }]}>
                <Input placeholder="Portal Aukcyjny" />
              </Form.Item>

              <Divider titlePlacement="start" style={{ fontSize: 13 }}>Pomoc / kontakt</Divider>
              <Form.Item name="contactPersonName" label="Osoba / dział kontaktowy">
                <Input placeholder="Dział wsparcia" />
              </Form.Item>
              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item name="contactPhone" label="Telefon kontaktowy">
                    <Input placeholder="600 123 456" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="contactEmail" label="E-mail kontaktowy">
                    <Input placeholder="pomoc@firma.pl" />
                  </Form.Item>
                </Col>
              </Row>
              <Form.Item name="helpText" label="Tekst pomocy" tooltip="Np. godziny pracy, instrukcje, informacje dla dealerów.">
                <TextArea rows={4} placeholder="Pomoc czynna pn-pt 8:00-16:00..." />
              </Form.Item>

              <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving}>
                Zapisz ustawienia
              </Button>
            </Form>
          </Card>
        </Col>
      </Row>

      <div style={{ marginTop: 20 }}>
        <RegulaminSettings />
      </div>
      <div style={{ marginTop: 20 }}>
        <PolitykaPrywatnosciSettings />
      </div>
      <div style={{ marginTop: 20 }}>
        <PreAuctionSettings />
      </div>
      {/* Poczta: najpierw wybór dostawcy, potem konfiguracja każdego z nich. */}
      <div style={{ marginTop: 20 }}>
        <EmailProviderSettings />
      </div>
      <div style={{ marginTop: 20 }}>
        <SmtpSettings />
      </div>
      <div style={{ marginTop: 20 }}>
        <SesSettings />
      </div>
      <div style={{ marginTop: 20 }}>
        <WzorApiEmailSettings />
      </div>
      <div style={{ marginTop: 20 }}>
        <ApiKeysManager />
      </div>
    </div>
  );
}
