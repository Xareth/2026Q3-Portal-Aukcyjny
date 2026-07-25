'use client';

/**
 * Opis: DatePicker, który przy otwarciu pokazuje najpierw wybór ROKU, potem MIESIĄCA,
 * a na końcu DNIA (kaskadowo po kliknięciach). Ułatwia wybór dat sprzed wielu lat.
 * Współpracuje z Form.Item (przekazuje value/onChange).
 */
import React, { useState } from 'react';
import { DatePicker } from 'antd';
import type { DatePickerProps } from 'antd';

type PanelMode = 'date' | 'month' | 'year';

export default function YearFirstDatePicker(props: DatePickerProps) {
  const [mode, setMode] = useState<PanelMode>('date');

  return (
    <DatePicker
      {...props}
      mode={mode}
      onOpenChange={(open) => {
        setMode(open ? 'year' : 'date'); // każde otwarcie startuje od roku
        props.onOpenChange?.(open);
      }}
      onPanelChange={(value, newMode) => {
        if (newMode === 'year' || newMode === 'month' || newMode === 'date') {
          setMode(newMode);
        }
        props.onPanelChange?.(value, newMode);
      }}
      onChange={(date, dateString) => {
        setMode('date');
        props.onChange?.(date, dateString);
      }}
    />
  );
}
