'use client';

import React, { useEffect, useState } from 'react';
import { Card, Form, Input, Button, Typography, App, Row, Col, Tag, Divider } from 'antd';
import { UserOutlined, LockOutlined, SaveOutlined } from '@ant-design/icons';
import api, { apiError } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import PushSettings from '@/components/settings/PushSettings';

const { Title, Text } = Typography;

const ROLE_LABEL: Record<string, { label: string; color: string }> = {
  ADMIN: { label: 'Administrator', color: 'red' },
  IMPORTER_EDITOR: { label: 'Importer (wystawiający)', color: 'blue' },
  DEALER: { label: 'Dealer', color: 'green' },
};

export default function ProfilePage() {
  const { message } = App.useApp();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const [profileForm] = Form.useForm();
  const [pwdForm] = Form.useForm();
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    if (user) {
      profileForm.setFieldsValue({
        fullName: user.fullName,
        phone: user.phone,
        companyName: user.companyName,
        nip: user.nip,
      });
    }
  }, [user, profileForm]);

  if (!user) return null;
  const isDealer = user.role === 'DEALER';
  const role = ROLE_LABEL[user.role] || { label: user.role, color: 'default' };

  const saveProfile = async (values: any) => {
    setSavingProfile(true);
    try {
      const { data } = await api.patch('/auth/profile', values);
      setUser({ ...user, ...data });
      message.success('Profil zaktualizowany');
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (values: any) => {
    setSavingPwd(true);
    try {
      await api.post('/auth/change-password', {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      message.success('Hasło zmienione');
      pwdForm.resetFields();
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div style={{ maxWidth: 820 }}>
      <Title level={3} style={{ marginTop: 0 }}><UserOutlined /> Mój profil</Title>

      <Row gutter={[20, 20]}>
        <Col xs={24} lg={13}>
          <Card title="Dane profilu" className="apple-card">
            <div style={{ marginBottom: 16 }}>
              <Text type="secondary">E-mail: </Text><Text strong>{user.email}</Text>
              <Tag color={role.color} style={{ marginLeft: 12 }}>{role.label}</Tag>
            </div>
            <Form form={profileForm} layout="vertical" onFinish={saveProfile}>
              <Form.Item name="fullName" label="Imię i nazwisko" rules={[{ required: true, message: 'Podaj imię i nazwisko' }]}>
                <Input />
              </Form.Item>
              <Form.Item name="phone" label="Telefon">
                <Input placeholder="600 100 200" />
              </Form.Item>
              {isDealer && (
                <Row gutter={12}>
                  <Col span={14}>
                    <Form.Item name="companyName" label="Nazwa firmy">
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col span={10}>
                    <Form.Item name="nip" label="NIP">
                      <Input />
                    </Form.Item>
                  </Col>
                </Row>
              )}
              <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={savingProfile}>
                Zapisz dane
              </Button>
            </Form>
          </Card>
        </Col>

        <Col xs={24} lg={11}>
          <Card title={<span><LockOutlined /> Zmiana hasła</span>} className="apple-card">
            <Form form={pwdForm} layout="vertical" onFinish={changePassword}>
              <Form.Item name="currentPassword" label="Aktualne hasło" rules={[{ required: true, message: 'Podaj aktualne hasło' }]}>
                <Input.Password autoComplete="current-password" />
              </Form.Item>
              <Divider style={{ margin: '8px 0 16px' }} />
              <Form.Item name="newPassword" label="Nowe hasło" rules={[
                { required: true, message: 'Podaj nowe hasło' },
                { min: 10, message: 'Hasło musi mieć co najmniej 10 znaków' },
                { pattern: /\p{L}/u, message: 'Hasło musi zawierać co najmniej jedną literę' },
                { pattern: /\d/, message: 'Hasło musi zawierać co najmniej jedną cyfrę' },
              ]}>
                <Input.Password autoComplete="new-password" />
              </Form.Item>
              <Form.Item
                name="confirm"
                label="Powtórz nowe hasło"
                dependencies={['newPassword']}
                rules={[
                  { required: true, message: 'Powtórz hasło' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (!value || getFieldValue('newPassword') === value) return Promise.resolve();
                      return Promise.reject(new Error('Hasła nie są takie same'));
                    },
                  }),
                ]}
              >
                <Input.Password autoComplete="new-password" />
              </Form.Item>
              <Button type="primary" htmlType="submit" icon={<LockOutlined />} loading={savingPwd}>
                Zmień hasło
              </Button>
            </Form>
          </Card>
        </Col>
      </Row>

      <Row gutter={[20, 20]} style={{ marginTop: 20 }}>
        <Col xs={24} lg={13}>
          <PushSettings />
        </Col>
      </Row>
    </div>
  );
}
