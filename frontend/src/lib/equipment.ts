/**
 * Opis: Pomocnicze funkcje do interpretacji wartości wyposażenia (wg typu pola).
 */
import type { EquipmentFieldType } from '@/types';

/** Parsuje wartość MULTI (JSON tablicy) na tablicę stringów; odporne na zwykły tekst. */
export function parseMulti(value: string): string[] {
  if (!value) return [];
  try {
    const arr = JSON.parse(value);
    if (Array.isArray(arr)) return arr.map(String);
  } catch {
    // wartość zapisana jako zwykły tekst rozdzielony przecinkami
  }
  return value.split(',').map((s) => s.trim()).filter(Boolean);
}

/** Czytelna reprezentacja wartości pola wyposażenia. */
export function displayEquipmentValue(type: EquipmentFieldType, value: string): string {
  switch (type) {
    case 'BOOLEAN':
      return value === 'true' ? 'Jest' : 'Brak';
    case 'MULTI':
      return parseMulti(value).join(', ') || '—';
    default:
      return value || '—';
  }
}

/** Czy pole ma „pozytywną" wartość (do podświetlenia). */
export function isPositive(type: EquipmentFieldType, value: string): boolean {
  if (type === 'BOOLEAN') return value === 'true';
  if (type === 'MULTI') return parseMulti(value).length > 0;
  return !!value && value !== 'Brak';
}
