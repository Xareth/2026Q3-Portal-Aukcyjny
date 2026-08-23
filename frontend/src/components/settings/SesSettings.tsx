'use client';

/**
 * Opis: Pełna konfiguracja Amazon SES — portal wysyła maile bezpośrednio przez AWS
 * (API SESv2, klucze IAM). Sekret nigdy nie wraca z serwera; puste pole = bez zmian.
 *
 * Obok formularza jest diagnostyka konta (piaskownica/produkcja, limity dobowe,
 * zweryfikowani nadawcy) — bo „maile nie dochodzą” prawie zawsze sprowadza się do
 * jednej z tych trzech rzeczy, a bez odpytania AWS nie widać której.
 */
import React, { useEffect, useState } from 'react';
import useSWR from 'swr';
import {
  Card, Form, Input, Select, Button, Typography, Tag, Space, App, Alert, Row, Col,
  Descriptions, Progress, Popconfirm, Divider,
} from 'antd';
import {
  SaveOutlined, SendOutlined, AmazonOutlined, ApiOutlined, DeleteOutlined,
  CheckCircleTwoTone, WarningTwoTone,
} from '@ant-design/icons';
import { fetcher } from '@/lib/swr';
import api, { apiError } from '@/lib/api';

const { Text, Paragraph } = Typography;

// Musi zgadzać się z listą SES_REGIONS w backendzie (settings.routes.ts).
const REGIONY = [
  { value: 'eu-central-1', label: 'eu-central-1 — Frankfurt' },
  { value: 'eu-west-1', label: 'eu-west-1 — Irlandia' },
  { value: 'eu-west-2', label: 'eu-west-2 — Londyn' },
  { value: 'eu-west-3', label: 'eu-west-3 — Paryż' },
  { value: 'eu-north-1', label: 'eu-north-1 — Sztokholm' },
  { value: 'eu-south-1', label: 'eu-south-1 — Mediolan' },
  { value: 'us-east-1', label: 'us-east-1 — Wirginia Płn.' },
  { value: 'us-east-2', label: 'us-east-2 — Ohio' },
  { value: 'us-west-1', label: 'us-west-1 — Kalifornia Płn.' },
  { value: 'us-west-2', label: 'us-west-2 — Oregon' },
  { value: 'ca-central-1', label: 'ca-central-1 — Kanada' },
  { value: 'sa-east-1', label: 'sa-east-1 — São Paulo' },
  { value: 'ap-south-1', label: 'ap-south-1 — Mumbaj' },
  { value: 'ap-southeast-1', label: 'ap-southeast-1 — Singapur' },
  { value: 'ap-southeast-2', label: 'ap-southeast-2 — Sydney' },
  { value: 'ap-northeast-1', label: 'ap-northeast-1 — Tokio' },
  { value: 'ap-northeast-2', label: 'ap-northeast-2 — Seul' },
  { value: 'ap-northeast-3', label: 'ap-northeast-3 — Osaka' },
  { value: 'me-south-1', label: 'me-south-1 — Bahrajn' },
  { value: 'af-south-1', label: 'af-south-1 — Kapsztad' },
];

interface SesStatus {
  ok: boolean;
  error?: string;
  productionAccess?: boolean;
  sendingEnabled?: boolean;
  enforcementStatus?: string;
  max24HourSend?: number;
  sentLast24Hours?: number;
  maxSendRate?: number;
  identities?: { identity: string; type: string; verified: boolean }[];
  fromVerified?: boolean;
}

export default function SesSettings() {
  const { message } = App.useApp();
  const { data, mutate } = useSWR('/settings', fetcher);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<SesStatus | null>(null);

  useEffect(() => {
    if (data) {
      form.setFieldsValue({
        sesRegion: data.sesRegion || 'eu-central-1',
        sesAccessKeyId: data.sesAccessKeyId || '',
        sesSecretAccessKey: '',
        sesFrom: data.sesFrom || '',
        sesFromName: data.sesFromName || '',
        sesConfigurationSet: data.sesConfigurationSet || '',
      });
    }
  }, [data, form]);

  if (!data) return null;

  const wybrany = data.emailProvider === 'ses';
  const kompletny = !!(data.sesRegion && data.sesAccessKeyId && data.sesSecretSet && data.sesFrom);
  const aktywny = wybrany && kompletny;

  const onSave = async (values: Record<string, string>, ustawJakoDostawce = false) => {
    setSaving(true);
    try {
      const payload: Record<string, string> = {
        sesRegion: values.sesRegion,
        sesAccessKeyId: values.sesAccessKeyId || '',
        sesFrom: values.sesFrom || '',
        sesFromName: values.sesFromName || '',
        sesConfigurationSet: values.sesConfigurationSet || '',
      };
      if (values.sesSecretAccessKey) payload.sesSecretAccessKey = values.sesSecretAccessKey;
      if (ustawJakoDostawce) payload.emailProvider = 'ses';
      const { data: fresh } = await api.put('/settings/ses', payload);
      message.success(ustawJakoDostawce ? 'Zapisano — maile idą teraz przez Amazon SES' : 'Ustawienia SES zapisane');
      // Wynik poprzedniej diagnostyki dotyczy starych danych — mógłby zapewniać,
      // że wszystko gra, choć właśnie wkleiliśmy inny klucz.
      setStatus(null);
      await mutate(fresh, { revalidate: false });
      form.setFieldValue('sesSecretAccessKey', '');
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  const usunKlucze = async () => {
    try {
      const { data: fresh } = await api.delete('/settings/ses/klucze');
      message.success('Klucze IAM usunięte z bazy');
      await mutate(fresh, { revalidate: false });
      setStatus(null);
    } catch (e) {
      message.error(apiError(e));
    }
  };

  const sprawdzPolaczenie = async () => {
    setChecking(true);
    try {
      const { data: res } = await api.get('/settings/ses/status');
      setStatus(res);
      if (res.ok) message.success('Połączenie z AWS SES działa');
      else message.error(res.error || 'Nie udało się połączyć z SES');
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setChecking(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      const { data: res } = await api.post('/settings/email/test');
      if (res.ok) message.success(`Testowy e-mail wysłany do ${res.to}`);
      else message.error(res.error || 'Nie udało się wysłać');
    } catch (e) {
      message.error(apiError(e));
    } finally {
      setTesting(false);
    }
  };

  const wykorzystanie = status?.max24HourSend
    ? Math.round(((status.sentLast24Hours ?? 0) / status.max24HourSend) * 100)
    : 0;

  return (
    <Card
      title={<span><AmazonOutlined /> Amazon SES (wysyłka bezpośrednia)</span>}
      className="apple-card"
      extra={
        aktywny ? <Tag color="green">Aktywne</Tag>
          : kompletny ? <Tag color="blue">Skonfigurowane (nieaktywne)</Tag>
            : <Tag>Nieskonfigurowane</Tag>
      }
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Portal wysyła maile prosto z Twojego konta AWS"
        description={
          <>
            Utwórz w IAM użytkownika z uprawnieniami <Text code>ses:SendEmail</Text>,{' '}
            <Text code>ses:GetAccount</Text> i <Text code>ses:ListEmailIdentities</Text>, wygeneruj klucz
            dostępu i wklej go poniżej. Adres nadawcy (lub jego domena) musi być zweryfikowany w SES
            w wybranym regionie. Secret Access Key jest zapisywany po stronie serwera i nigdy nie wraca do przeglądarki.
          </>
        }
      />

      {data.sesFromEnv && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="Klucze pochodzą ze zmiennych środowiskowych serwera"
          description="W bazie nie ma zapisanego Access Key ID, więc portal używa zmiennych SES_ACCESS_KEY_ID / AWS_ACCESS_KEY_ID. Wpisanie kluczy w tym formularzu je nadpisze."
        />
      )}

      <Form form={form} layout="vertical" onFinish={(v) => onSave(v)}>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item
              name="sesRegion"
              label="Region AWS"
              tooltip="Region, w którym zweryfikowano domenę nadawcy. Tożsamości SES nie są współdzielone między regionami."
              rules={[{ required: true, message: 'Wybierz region' }]}
            >
              <Select options={REGIONY} showSearch optionFilterProp="label" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="sesConfigurationSet"
              label="Configuration Set (opcjonalnie)"
              tooltip="Zestaw konfiguracji SES — zbiera statystyki odbić i skarg. Zostaw puste, jeśli nie używasz."
            >
              <Input placeholder="np. portal-aukcyjny" />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item name="sesAccessKeyId" label="Access Key ID">
              <Input placeholder="AKIA..." autoComplete="off" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="sesSecretAccessKey"
              label="Secret Access Key"
              tooltip="Zostaw puste, aby nie zmieniać zapisanego sekretu."
            >
              <Input.Password
                placeholder={data.sesSecretSet ? '•••••••• (ustawiony — zostaw puste, by nie zmieniać)' : 'wklej Secret Access Key'}
                autoComplete="new-password"
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item
              name="sesFrom"
              label="Adres nadawcy (From)"
              tooltip="Musi być zweryfikowany w SES — sam adres albo cała domena."
            >
              <Input placeholder="aukcje@motortest.pl" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="sesFromName" label="Nazwa nadawcy" tooltip="Widoczna w skrzynce odbiorcy zamiast samego adresu.">
              <Input placeholder="Portal Aukcyjny" />
            </Form.Item>
          </Col>
        </Row>

        <Space wrap>
          <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving}>
            Zapisz
          </Button>
          {!wybrany && (
            <Button
              icon={<SaveOutlined />}
              loading={saving}
              onClick={() => form.validateFields().then((v) => onSave(v, true))}
            >
              Zapisz i ustaw jako dostawcę
            </Button>
          )}
          <Button icon={<ApiOutlined />} loading={checking} onClick={sprawdzPolaczenie} disabled={!kompletny}>
            Sprawdź połączenie z AWS
          </Button>
          <Button icon={<SendOutlined />} loading={testing} onClick={sendTest} disabled={!aktywny}>
            Wyślij testowy e-mail
          </Button>
          {data.sesSecretSet && data.sesAccessKeyId && (
            <Popconfirm
              title="Usunąć klucze IAM z bazy?"
              description="Portal wróci do kluczy ze zmiennych środowiskowych, a jeśli ich nie ma — wysyłka przez SES przestanie działać."
              okText="Usuń"
              cancelText="Anuluj"
              onConfirm={usunKlucze}
            >
              <Button danger icon={<DeleteOutlined />}>Usuń klucze</Button>
            </Popconfirm>
          )}
        </Space>

        {!kompletny && (
          <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 8, marginBottom: 0 }}>
            Uzupełnij region, klucze IAM i adres nadawcy, zapisz — wtedy dostępne będą test połączenia i wysyłka próbna.
          </Paragraph>
        )}
        {kompletny && !wybrany && (
          <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 8, marginBottom: 0 }}>
            Konfiguracja jest kompletna, ale maile idą teraz innym dostawcą. Użyj „Zapisz i ustaw jako dostawcę”
            albo przełącz wybór w karcie dostawcy poczty.
          </Paragraph>
        )}
      </Form>

      {status && (
        <>
          <Divider titlePlacement="start" style={{ fontSize: 13 }}>Stan konta SES</Divider>
          {!status.ok ? (
            <Alert type="error" showIcon message="Połączenie nieudane" description={status.error} />
          ) : (
            <>
              {status.productionAccess === false && (
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginBottom: 12 }}
                  message="Konto w piaskownicy SES"
                  description="AWS przyjmie maile wyłącznie na adresy zweryfikowane w SES — dealerzy ich nie dostaną. Poproś AWS o dostęp produkcyjny (Request production access)."
                />
              )}
              {status.sendingEnabled === false && (
                <Alert
                  type="error"
                  showIcon
                  style={{ marginBottom: 12 }}
                  message="Wysyłka wstrzymana przez AWS"
                  description={`Status egzekwowania: ${status.enforcementStatus || 'nieznany'}. Sprawdź wskaźniki odbić i skarg w konsoli SES.`}
                />
              )}
              {status.fromVerified === false && (
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginBottom: 12 }}
                  message="Adres nadawcy nie jest zweryfikowany"
                  description="W tym regionie nie znaleziono zweryfikowanej tożsamości pasującej do adresu nadawcy ani jego domeny. Wysyłka będzie odrzucana."
                />
              )}

              <Descriptions column={{ xs: 1, md: 2 }} size="small" bordered>
                <Descriptions.Item label="Dostęp produkcyjny">
                  {status.productionAccess
                    ? <><CheckCircleTwoTone twoToneColor="#34c759" /> Tak</>
                    : <><WarningTwoTone twoToneColor="#ff9f0a" /> Piaskownica</>}
                </Descriptions.Item>
                <Descriptions.Item label="Wysyłka włączona">
                  {status.sendingEnabled
                    ? <><CheckCircleTwoTone twoToneColor="#34c759" /> Tak</>
                    : <><WarningTwoTone twoToneColor="#ff453a" /> Nie</>}
                </Descriptions.Item>
                <Descriptions.Item label="Limit dobowy">
                  {status.max24HourSend === -1 ? 'bez limitu' : (status.max24HourSend ?? '—')}
                </Descriptions.Item>
                <Descriptions.Item label="Maks. tempo">
                  {status.maxSendRate ? `${status.maxSendRate}/s` : '—'}
                </Descriptions.Item>
              </Descriptions>

              {!!status.max24HourSend && status.max24HourSend > 0 && (
                <div style={{ marginTop: 12 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Wysłano w ciągu 24 h: {status.sentLast24Hours ?? 0} z {status.max24HourSend}
                  </Text>
                  <Progress percent={wykorzystanie} size="small" status={wykorzystanie > 90 ? 'exception' : 'normal'} />
                </div>
              )}

              {!!status.identities?.length && (
                <div style={{ marginTop: 12 }}>
                  <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>
                    Zweryfikowani nadawcy w regionie {data.sesRegion}:
                  </Text>
                  <Space wrap size={[6, 6]}>
                    {status.identities.map((i) => (
                      <Tag key={i.identity} color={i.verified ? 'green' : 'default'}>
                        {i.identity}{i.type === 'DOMAIN' ? ' (domena)' : ''}
                      </Tag>
                    ))}
                  </Space>
                </div>
              )}
            </>
          )}
        </>
      )}
    </Card>
  );
}
