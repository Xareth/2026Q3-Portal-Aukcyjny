'use client';

/**
 * Opis: Wybór grup mailingowych, czyli marek ze słownika pojazdów.
 *
 * Używany w dwóch miejscach o różnym znaczeniu tej samej listy:
 *  - karta dealera — marki, którymi handluje (co widzi i o czym dostaje maile),
 *  - formularz aukcji — do których grup kierujemy ofertę.
 */
import React from 'react';
import useSWR from 'swr';
import { Select, Spin } from 'antd';
import { fetcher } from '@/lib/swr';
import type { MailingMake } from '@/types';

interface Props {
  value?: string[];
  onChange?: (value: string[]) => void;
  disabled?: boolean;
  placeholder?: string;
}

export default function MailingGroupsField({ value, onChange, disabled, placeholder }: Props) {
  const { data, isLoading } = useSWR<MailingMake[]>('/car-makes', fetcher);

  return (
    <Select
      mode="multiple"
      allowClear
      disabled={disabled}
      value={value}
      onChange={onChange}
      loading={isLoading}
      notFoundContent={isLoading ? <Spin size="small" /> : 'Brak marek w słowniku'}
      placeholder={placeholder ?? 'Wybierz marki…'}
      // Domyślne filtrowanie Selecta porównuje `value` (u nas identyfikator), więc
      // wpisanie „toy" nie znajdowałoby Toyoty. Szukamy po widocznej nazwie.
      filterOption={(input, option) =>
        String(option?.label ?? '').toLowerCase().includes(input.toLowerCase())
      }
      options={(data || []).map((m) => ({ value: m.id, label: m.name }))}
      style={{ width: '100%' }}
    />
  );
}
