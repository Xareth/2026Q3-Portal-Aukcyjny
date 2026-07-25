'use client';

/**
 * Opis: Formularz danych pojazdu (dodawanie/edycja ogłoszenia). Pola pogrupowane
 * w sekcje. Daty konwertowane dayjs↔ISO. Zwraca wszystkie wartości z formularza.
 */
import React from 'react';
import { Form, Input, InputNumber, Select, Switch, Button, Card, Row, Col } from 'antd';
import dayjs from 'dayjs';
import { DatePicker } from 'antd';
import {
  FUEL_OPTIONS, GEARBOX_OPTIONS, DRIVE_OPTIONS, WHEELS_SEASON_OPTIONS,
} from '@/lib/format';

const { TextArea } = Input;

interface ListingFormProps {
  initialValues?: any;
  onSubmit: (values: any) => Promise<void>;
  submitting: boolean;
  submitLabel?: string;
}

// Pola typu data — konwersja string→dayjs przy wczytaniu i dayjs→ISO przy zapisie.
const DATE_FIELDS = ['dataRejestracji', 'data1stRejestracji'];

function toFormValues(initial: any): any {
  if (!initial) return {};
  const v: any = { ...initial };
  for (const f of DATE_FIELDS) {
    v[f] = initial[f] ? dayjs(initial[f]) : undefined;
  }
  // Liczby mogą przyjść jako string z API — Number() dla InputNumber.
  const numFields = [
    'rokProdukcji', 'przebieg', 'silnikPojemnosc', 'moc', 'liczbaMiejsc', 'liczbaDrzwi',
    'stanBaterii', 'cenaNetto', 'cenaBrutto', 'vat', 'vatStawka',
  ];
  for (const f of numFields) {
    v[f] = initial[f] === null || initial[f] === undefined ? undefined : Number(initial[f]);
  }
  return v;
}

export default function ListingForm({ initialValues, onSubmit, submitting, submitLabel }: ListingFormProps) {
  const [form] = Form.useForm();

  const handleFinish = async (values: any) => {
    const payload: any = { ...values };
    for (const f of DATE_FIELDS) {
      payload[f] = values[f] ? (values[f] as dayjs.Dayjs).toISOString() : null;
    }
    await onSubmit(payload);
  };

  const cardStyle: React.CSSProperties = { marginBottom: 16 };
  const col = { xs: 24, sm: 12, lg: 8 };
  const numberProps = { style: { width: '100%' } };

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={toFormValues(initialValues)}
      onFinish={handleFinish}
      requiredMark
    >
      <Card size="small" title="Identyfikacja" style={cardStyle}>
        <Row gutter={16}>
          <Col {...col}>
            <Form.Item name="vin" label="VIN" rules={[{ required: true, message: 'VIN jest wymagany' }]}>
              <Input placeholder="WVWZZZ..." />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="marka" label="Marka" rules={[{ required: true, message: 'Marka jest wymagana' }]}>
              <Input placeholder="np. Volkswagen" />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="model" label="Model" rules={[{ required: true, message: 'Model jest wymagany' }]}>
              <Input placeholder="np. Passat" />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="wersja" label="Wersja">
              <Input />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="numerRejestracyjny" label="Nr rejestracyjny">
              <Input />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      <Card size="small" title="Rejestracja i przebieg" style={cardStyle}>
        <Row gutter={16}>
          <Col {...col}>
            <Form.Item name="rokProdukcji" label="Rok produkcji">
              <InputNumber {...numberProps} min={1900} max={2100} />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="data1stRejestracji" label="Data 1. rejestracji">
              <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="dataRejestracji" label="Data rejestracji">
              <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="przebieg" label="Przebieg (km)">
              <InputNumber {...numberProps} min={0} />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      <Card size="small" title="Silnik i napęd" style={cardStyle}>
        <Row gutter={16}>
          <Col {...col}>
            <Form.Item name="silnikPojemnosc" label="Pojemność (cm³)">
              <InputNumber {...numberProps} min={0} />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="silnikNazwa" label="Nazwa silnika">
              <Input />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="moc" label="Moc (KM)">
              <InputNumber {...numberProps} min={0} />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="rodzajPaliwa" label="Rodzaj paliwa">
              <Select allowClear options={FUEL_OPTIONS} placeholder="Wybierz" />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="skrzyniaRodzaj" label="Skrzynia biegów">
              <Select allowClear options={GEARBOX_OPTIONS} placeholder="Wybierz" />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="skrzyniaNazwa" label="Nazwa skrzyni">
              <Input />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="naped" label="Napęd">
              <Select allowClear options={DRIVE_OPTIONS} placeholder="Wybierz" />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="stanBaterii" label="Stan baterii (%)">
              <InputNumber {...numberProps} min={0} max={100} />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      <Card size="small" title="Nadwozie i wygląd" style={cardStyle}>
        <Row gutter={16}>
          <Col {...col}>
            <Form.Item name="nadwozie" label="Nadwozie">
              <Input />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="segment" label="Segment">
              <Input />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="kolorZewnetrzny" label="Kolor zewnętrzny">
              <Input />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="kolorNazwa" label="Nazwa koloru">
              <Input />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="tapicerkaRodzaj" label="Rodzaj tapicerki">
              <Input />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="tapicerkaNazwa" label="Nazwa tapicerki">
              <Input />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="kola" label="Koła">
              <Input />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="kolaSezon" label="Sezon opon">
              <Select allowClear options={WHEELS_SEASON_OPTIONS} placeholder="Wybierz" />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="liczbaMiejsc" label="Liczba miejsc">
              <InputNumber {...numberProps} min={0} />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="liczbaDrzwi" label="Liczba drzwi">
              <InputNumber {...numberProps} min={0} />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="czyPowypadkowy" label="Powypadkowy" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      <Card size="small" title="Zakup i cena" style={cardStyle}>
        <Row gutter={16}>
          <Col {...col}>
            <Form.Item name="rodzajZakupu" label="Rodzaj zakupu">
              <Input />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="cenaNetto" label="Cena netto (zł)">
              <InputNumber {...numberProps} min={0} />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="cenaBrutto" label="Cena brutto (zł)">
              <InputNumber {...numberProps} min={0} />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="vat" label="VAT (zł)">
              <InputNumber {...numberProps} min={0} />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="vatStawka" label="Stawka VAT (%)">
              <InputNumber {...numberProps} min={0} max={100} />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item name="opis" label="Opis">
              <TextArea rows={5} />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      <Form.Item>
        <Button type="primary" htmlType="submit" loading={submitting} size="large">
          {submitLabel || 'Zapisz'}
        </Button>
      </Form.Item>
    </Form>
  );
}
