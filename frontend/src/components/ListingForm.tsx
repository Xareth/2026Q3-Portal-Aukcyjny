'use client';

/**
 * Opis: Formularz danych pojazdu (dodawanie/edycja ogłoszenia). Pola pogrupowane w sekcje.
 * - marka/model, paliwo, segment, kolor, rodzaj zakupu, VAT — ze słowników
 * - pola baterii pokazują się, gdy wybrany rodzaj paliwa ma flagę „pokazuj pola baterii"
 * - netto/brutto przeliczają się wg rodzaju zakupu (VAT pełny → wg wybranej stawki)
 */
import React from 'react';
import useSWR from 'swr';
import { Form, Input, InputNumber, Select, Switch, Button, Card, Row, Col, App } from 'antd';
import dayjs from 'dayjs';
import { GEARBOX_OPTIONS, DRIVE_OPTIONS, WHEELS_SEASON_OPTIONS } from '@/lib/format';
import { fetcher } from '@/lib/swr';
import MakeModelFields from '@/components/MakeModelFields';
import YearFirstDatePicker from '@/components/YearFirstDatePicker';

const { TextArea } = Input;

interface ListingFormProps {
  initialValues?: any;
  onSubmit: (values: any) => Promise<void>;
  submitting: boolean;
  submitLabel?: string;
}

const DATE_FIELDS = ['data1stRejestracji'];

function toFormValues(initial: any): any {
  if (!initial) return {};
  const v: any = { ...initial };
  for (const f of DATE_FIELDS) v[f] = initial[f] ? dayjs(initial[f]) : undefined;
  const numFields = [
    'rokProdukcji', 'przebieg', 'silnikPojemnosc', 'moc', 'liczbaMiejsc', 'liczbaDrzwi',
    'stanBaterii', 'pojemnoscBaterii', 'cenaNetto', 'cenaBrutto', 'vat', 'vatStawka',
  ];
  for (const f of numFields) v[f] = initial[f] === null || initial[f] === undefined ? undefined : Number(initial[f]);
  return v;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export default function ListingForm({ initialValues, onSubmit, submitting, submitLabel }: ListingFormProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm();

  const { data: fuelDict } = useSWR<any[]>('/dictionaries/FUEL', fetcher);
  const { data: segmentDict } = useSWR<any[]>('/dictionaries/SEGMENT', fetcher);
  const { data: colorDict } = useSWR<any[]>('/dictionaries/COLOR', fetcher);
  const { data: vatDict } = useSWR<any[]>('/dictionaries/VAT', fetcher);
  const { data: purchaseDict } = useSWR<any[]>('/dictionaries/PURCHASE_TYPE', fetcher);

  const rodzajPaliwa = Form.useWatch('rodzajPaliwa', form);
  const rodzajZakupu = Form.useWatch('rodzajZakupu', form);

  const showBattery = !!(fuelDict || []).find((f) => f.name === rodzajPaliwa)?.showsBattery;
  const appliesVat = !!(purchaseDict || []).find((p) => p.name === rodzajZakupu)?.appliesVat;

  const currentRate = () => (appliesVat ? Number(form.getFieldValue('vatStawka')) || 0 : 0);

  const applyPrices = (source: 'netto' | 'brutto', val: any, rate: number) => {
    const num = Number(val);
    if (source === 'netto') {
      const netto = Number.isFinite(num) ? num : 0;
      const brutto = round2(netto * (1 + rate / 100));
      form.setFieldsValue({ cenaNetto: val, cenaBrutto: brutto, vat: round2(brutto - netto) });
    } else {
      const brutto = Number.isFinite(num) ? num : 0;
      const netto = rate > 0 ? round2(brutto / (1 + rate / 100)) : brutto;
      form.setFieldsValue({ cenaNetto: netto, cenaBrutto: val, vat: round2(brutto - netto) });
    }
  };

  const onNettoChange = (v: any) => applyPrices('netto', v, currentRate());
  const onBruttoChange = (v: any) => applyPrices('brutto', v, currentRate());
  const onVatRateChange = (v: any) => {
    form.setFieldValue('vatStawka', v);
    applyPrices('brutto', form.getFieldValue('cenaBrutto'), appliesVat ? Number(v) || 0 : 0);
  };
  const onPurchaseChange = (v: any) => {
    form.setFieldValue('rodzajZakupu', v);
    const applies = !!(purchaseDict || []).find((p) => p.name === v)?.appliesVat;
    let rate = applies ? Number(form.getFieldValue('vatStawka')) || 0 : 0;
    if (applies && !rate) { rate = 23; form.setFieldValue('vatStawka', 23); } // domyślnie 23% dla VAT pełny
    applyPrices('brutto', form.getFieldValue('cenaBrutto'), rate);
  };

  const handleFinish = async (values: any) => {
    const payload: any = { ...values };
    for (const f of DATE_FIELDS) payload[f] = values[f] ? (values[f] as dayjs.Dayjs).toISOString() : null;
    await onSubmit(payload);
  };

  const cardStyle: React.CSSProperties = { marginBottom: 16 };
  const col = { xs: 24, sm: 12, lg: 8, xl: 6, xxl: 4 };
  const numberProps = { style: { width: '100%' } };

  const opts = (d: any[] | undefined) => (d || []).map((x) => ({ value: x.name, label: x.name }));

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={toFormValues(initialValues)}
      onFinish={handleFinish}
      // Formularz ma ~35 pól na pięciu kartach, a przycisk zapisu jest na dole.
      // Bez tego błąd walidacji pola poza ekranem wyglądał jak „przycisk nic nie robi".
      scrollToFirstError={{ behavior: 'smooth', block: 'center' }}
      onFinishFailed={({ errorFields }) => {
        const ile = errorFields.length;
        message.error(
          ile === 1
            ? `Popraw pole: ${errorFields[0].errors[0]}`
            : `Popraw ${ile} pól — pierwsze: ${errorFields[0].errors[0]}`,
        );
      }}
      requiredMark
    >
      <Card size="small" title="Identyfikacja" style={cardStyle}>
        <Row gutter={16}>
          <Col {...col}>
            <Form.Item
              name="vin"
              label="VIN"
              normalize={(v) => (v ?? '').toUpperCase().trim()}
              rules={[
                { required: true, message: 'VIN jest wymagany' },
                {
                  pattern: /^[A-HJ-NPR-Z0-9]{17}$/,
                  message: 'VIN musi mieć 17 znaków (bez liter I, O, Q)',
                },
              ]}
            >
              <Input placeholder="WVWZZZ..." maxLength={17} />
            </Form.Item>
          </Col>
          <MakeModelFields />
          <Col {...col}>
            <Form.Item name="wersja" label="Wersja"><Input /></Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item
              name="numerRejestracyjny"
              label="Nr rejestracyjny"
              normalize={(v) => (v ?? '').toUpperCase()}
              rules={[{ pattern: /^[A-Z0-9 ]{4,10}$/, message: 'Nieprawidłowy numer rejestracyjny' }]}
            >
              <Input maxLength={10} />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      <Card size="small" title="Rejestracja i przebieg" style={cardStyle}>
        <Row gutter={16}>
          <Col {...col}>
            <Form.Item name="rokProdukcji" label="Rok produkcji"><InputNumber {...numberProps} min={1900} max={new Date().getFullYear() + 1} /></Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="data1stRejestracji" label="Data pierwszej rejestracji">
              <YearFirstDatePicker
                style={{ width: '100%' }}
                format="YYYY-MM-DD"
                placeholder="Wybierz rok → miesiąc → dzień"
                disabledDate={(current) => !!current && current.isAfter(dayjs(), 'day')}
              />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="przebieg" label="Przebieg (km)"><InputNumber {...numberProps} min={0} max={2000000} /></Form.Item>
          </Col>
        </Row>
      </Card>

      <Card size="small" title="Silnik i napęd" style={cardStyle}>
        <Row gutter={16}>
          <Col {...col}>
            <Form.Item name="silnikPojemnosc" label="Pojemność (cm³)"><InputNumber {...numberProps} min={0} max={20000} /></Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="silnikNazwa" label="Nazwa silnika"><Input /></Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="moc" label="Moc (KM)"><InputNumber {...numberProps} min={0} max={2000} /></Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="rodzajPaliwa" label="Rodzaj paliwa">
              <Select showSearch allowClear optionFilterProp="label" placeholder="Wybierz" options={opts(fuelDict)} />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="skrzyniaRodzaj" label="Skrzynia biegów">
              <Select allowClear options={GEARBOX_OPTIONS} placeholder="Wybierz" />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="skrzyniaNazwa" label="Nazwa skrzyni"><Input /></Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="naped" label="Napęd">
              <Select allowClear options={DRIVE_OPTIONS} placeholder="Wybierz" />
            </Form.Item>
          </Col>

          {/* Pola baterii — pokazują się dla paliw oznaczonych w słowniku */}
          {showBattery && (
            <>
              <Col {...col}>
                <Form.Item name="stanBaterii" label="Stan baterii (%)" preserve={false}>
                  <InputNumber {...numberProps} min={0} max={100} />
                </Form.Item>
              </Col>
              <Col {...col}>
                <Form.Item name="pojemnoscBaterii" label="Pojemność baterii (kWh)" preserve={false}>
                  <InputNumber {...numberProps} min={0} step={0.1} />
                </Form.Item>
              </Col>
              <Col {...col}>
                <Form.Item name="rodzajBaterii" label="Rodzaj baterii" preserve={false}>
                  <Input placeholder="np. Li-Ion, LFP, NMC" />
                </Form.Item>
              </Col>
            </>
          )}
        </Row>
      </Card>

      <Card size="small" title="Nadwozie i wygląd" style={cardStyle}>
        <Row gutter={16}>
          <Col {...col}>
            <Form.Item name="nadwozie" label="Nadwozie"><Input /></Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="segment" label="Segment">
              <Select showSearch allowClear optionFilterProp="label" placeholder="Wybierz" options={opts(segmentDict)} />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="kolorZewnetrzny" label="Kolor zewnętrzny">
              <Select
                showSearch
                allowClear
                placeholder="Wybierz"
                filterOption={(input, option) => String(option?.value ?? '').toLowerCase().includes(input.toLowerCase())}
                options={(colorDict || []).map((c) => ({
                  value: c.name,
                  label: (
                    <span>
                      <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, marginRight: 8, verticalAlign: 'middle', background: c.colorHex || '#888', border: '1px solid rgba(255,255,255,0.25)' }} />
                      {c.name}
                    </span>
                  ),
                }))}
              />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="kolorNazwa" label="Nazwa koloru"><Input /></Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="tapicerkaRodzaj" label="Rodzaj tapicerki"><Input /></Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="tapicerkaNazwa" label="Nazwa tapicerki"><Input /></Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="kola" label="Koła"><Input /></Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="kolaSezon" label="Sezon opon">
              <Select allowClear options={WHEELS_SEASON_OPTIONS} placeholder="Wybierz" />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="liczbaMiejsc" label="Liczba miejsc"><InputNumber {...numberProps} min={1} max={100} /></Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="liczbaDrzwi" label="Liczba drzwi"><InputNumber {...numberProps} min={1} max={10} /></Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="czyPowypadkowy" label="Powypadkowy" valuePropName="checked"><Switch /></Form.Item>
          </Col>
        </Row>
      </Card>

      <Card size="small" title="Zakup i cena" style={cardStyle}>
        <Row gutter={16}>
          <Col {...col}>
            <Form.Item name="rodzajZakupu" label="Rodzaj zakupu">
              <Select allowClear placeholder="Wybierz" options={opts(purchaseDict)} onChange={onPurchaseChange} />
            </Form.Item>
          </Col>
          {appliesVat && (
            <Col {...col}>
              <Form.Item name="vatStawka" label="Stawka VAT" preserve={false}>
                <Select
                  placeholder="Wybierz"
                  onChange={onVatRateChange}
                  options={(vatDict || []).map((v) => ({ value: v.numValue, label: v.name }))}
                />
              </Form.Item>
            </Col>
          )}
          <Col {...col}>
            <Form.Item name="cenaNetto" label="Cena netto (zł)">
              <InputNumber {...numberProps} min={0} onChange={onNettoChange} />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="cenaBrutto" label="Cena brutto (zł)">
              <InputNumber {...numberProps} min={0} onChange={onBruttoChange} />
            </Form.Item>
          </Col>
          <Col {...col}>
            <Form.Item name="vat" label="VAT (zł)" tooltip="Wyliczane automatycznie">
              <InputNumber {...numberProps} min={0} disabled />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item name="opis" label="Opis"><TextArea rows={5} /></Form.Item>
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
