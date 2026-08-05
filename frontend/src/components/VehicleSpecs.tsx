'use client';

import React from 'react';
import { Descriptions, Tag } from 'antd';
import {
  formatPLN, formatNumber, formatDate, label,
  FUEL_LABELS, GEARBOX_LABELS, DRIVE_LABELS, WHEELS_SEASON_LABELS,
} from '@/lib/format';

const money = (v: any) => (v === null || v === undefined ? null : Number(v));

export default function VehicleSpecs({ listing }: { listing: any }) {
  const l = listing;
  /**
   * Część pól API nie zwraca dealerowi przed rozstrzygnięciem aukcji (ceny zakupu,
   * nr rejestracyjny). Rozróżniamy `undefined` — pole nieudostępnione, wiersz znika —
   * od `null`, czyli pola pustego w danych, które nadal pokazujemy jako „—".
   */
  const withheld = (v: any) => v === undefined;

  const items = [
    { label: 'Marka', children: l.marka },
    { label: 'Model', children: l.model },
    { label: 'Wersja', children: l.wersja || '—' },
    { label: 'VIN', children: l.vin || '—' },
    { label: 'Nr rejestracyjny', children: l.numerRejestracyjny || '—', hide: withheld(l.numerRejestracyjny) },
    { label: 'Rok produkcji', children: l.rokProdukcji || '—' },
    { label: 'Nadwozie', children: l.nadwozie || '—' },
    { label: 'Segment', children: l.segment || '—' },
    { label: 'Data pierwszej rejestracji', children: formatDate(l.data1stRejestracji) },
    { label: 'Przebieg', children: formatNumber(l.przebieg, 'km') },
    { label: 'Paliwo', children: label(FUEL_LABELS, l.rodzajPaliwa) },
    { label: 'Pojemność', children: l.silnikPojemnosc ? `${formatNumber(l.silnikPojemnosc)} cm³` : '—' },
    { label: 'Silnik', children: l.silnikNazwa || '—' },
    { label: 'Moc', children: l.moc ? `${l.moc} KM` : '—' },
    { label: 'Skrzynia', children: label(GEARBOX_LABELS, l.skrzyniaRodzaj) + (l.skrzyniaNazwa ? ` (${l.skrzyniaNazwa})` : '') },
    { label: 'Napęd', children: label(DRIVE_LABELS, l.naped) },
    { label: 'Kolor', children: [l.kolorZewnetrzny, l.kolorNazwa].filter(Boolean).join(' / ') || '—' },
    { label: 'Tapicerka', children: [l.tapicerkaRodzaj, l.tapicerkaNazwa].filter(Boolean).join(' / ') || '—' },
    { label: 'Koła', children: (l.kola || '—') + (l.kolaSezon ? ` · ${label(WHEELS_SEASON_LABELS, l.kolaSezon)}` : '') },
    { label: 'Liczba miejsc', children: l.liczbaMiejsc || '—' },
    { label: 'Liczba drzwi', children: l.liczbaDrzwi || '—' },
    { label: 'Stan baterii', children: l.stanBaterii ? `${l.stanBaterii}%` : '—' },
    { label: 'Pojemność baterii', children: l.pojemnoscBaterii ? `${l.pojemnoscBaterii} kWh` : '—' },
    { label: 'Rodzaj baterii', children: l.rodzajBaterii || '—' },
    { label: 'Rodzaj zakupu', children: l.rodzajZakupu || '—', hide: withheld(l.rodzajZakupu) },
    { label: 'Cena netto', children: formatPLN(money(l.cenaNetto)), hide: withheld(l.cenaNetto) },
    { label: 'Cena brutto', children: formatPLN(money(l.cenaBrutto)), hide: withheld(l.cenaBrutto) },
    {
      label: 'VAT',
      children: (l.vatStawka != null ? `${l.vatStawka}% ` : '') + (l.vat != null ? `(${formatPLN(money(l.vat))})` : '') || '—',
      hide: withheld(l.vat) && withheld(l.vatStawka),
    },
    { label: 'Stan', children: l.czyPowypadkowy ? <Tag color="red">Powypadkowy</Tag> : <Tag color="green">Bezwypadkowy</Tag> },
  ];

  return (
    <Descriptions
      bordered
      size="small"
      column={{ xs: 1, sm: 2, lg: 3 }}
      items={items
        .filter((it) => !('hide' in it && it.hide))
        .map(({ hide, ...it }: any, i) => ({ key: i, ...it }))}
    />
  );
}
