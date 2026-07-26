'use client';

/**
 * Opis: Przełącznik powiadomień push w przeglądarce (per-użytkownik). Włączenie
 * prosi o zgodę przeglądarki. Preferencja w localStorage. Zob. lib/push.ts.
 */
import React, { useEffect, useState } from 'react';
import { Card, Switch, Typography, App, Space, Tag, Button } from 'antd';
import { BellOutlined } from '@ant-design/icons';
import { pushSupported, pushPref, permissionState, enablePush, disablePush, fireBrowserNotification } from '@/lib/push';

const { Text, Paragraph } = Typography;

export default function PushSettings() {
  const { message } = App.useApp();
  const [enabled, setEnabled] = useState(false);
  const [perm, setPerm] = useState<string>('default');
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    setSupported(pushSupported());
    setEnabled(pushPref());
    setPerm(permissionState());
  }, []);

  const toggle = async (checked: boolean) => {
    if (checked) {
      const state = await enablePush();
      setPerm(permissionState());
      if (state === 'granted') {
        setEnabled(true);
        message.success('Powiadomienia push włączone');
      } else if (state === 'denied') {
        setEnabled(false);
        message.warning('Przeglądarka zablokowała powiadomienia — odblokuj je w ustawieniach witryny.');
      } else if (state === 'unsupported') {
        setEnabled(false);
        message.error('Ta przeglądarka nie obsługuje powiadomień.');
      } else {
        setEnabled(false);
      }
    } else {
      disablePush();
      setEnabled(false);
      message.info('Powiadomienia push wyłączone');
    }
  };

  const test = () => fireBrowserNotification('Portal Aukcyjny', 'To jest testowe powiadomienie push ✅');

  return (
    <Card title={<span><BellOutlined /> Powiadomienia w przeglądarce</span>} className="apple-card">
      <Paragraph type="secondary" style={{ fontSize: 13 }}>
        Pokazuj powiadomienia systemowe o nowych ofertach i zdarzeniach aukcji, gdy portal jest otwarty
        (także na innej karcie). Przy pierwszym włączeniu przeglądarka zapyta o zgodę.
      </Paragraph>
      <Space wrap size="middle">
        <Switch checked={enabled} onChange={toggle} disabled={!supported} />
        <Text>{enabled ? 'Włączone' : 'Wyłączone'}</Text>
        {perm === 'denied' && <Tag color="red">Zablokowane w przeglądarce</Tag>}
        {!supported && <Tag>Brak wsparcia w tej przeglądarce</Tag>}
        {enabled && perm === 'granted' && <Button size="small" onClick={test}>Wyślij testowe</Button>}
      </Space>
    </Card>
  );
}
