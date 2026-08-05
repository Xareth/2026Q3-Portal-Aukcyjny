/**
 * Opis: Import/eksport użytkowników przez Excel (.xlsx). Szablon do pobrania +
 * masowe tworzenie kont z wgranego pliku (każdy nowy → zaproszenie e-mail).
 */
import ExcelJS from 'exceljs';
import { BadRequestError } from '../../core/exceptions/ApiError.js';
import { UsersService } from './users.service.js';
import { createUserSchema } from './users.schemas.js';

const HEADERS = [
  { header: 'E-mail', key: 'email', width: 32 },
  { header: 'Imię i nazwisko', key: 'fullName', width: 26 },
  { header: 'Rola (DEALER / IMPORTER_EDITOR / ADMIN)', key: 'role', width: 40 },
  { header: 'Nazwa firmy', key: 'companyName', width: 28 },
  { header: 'NIP', key: 'nip', width: 16 },
  { header: 'Telefon', key: 'phone', width: 18 },
];

const ROLES = ['DEALER', 'IMPORTER_EDITOR', 'ADMIN'];

/** Buduje szablon .xlsx (nagłówki + przykłady + instrukcja). */
export async function buildUsersTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Użytkownicy');
  ws.columns = HEADERS as any;
  const head = ws.getRow(1);
  head.font = { bold: true };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F0FE' } };
  head.alignment = { vertical: 'middle' };
  ws.addRow({ email: 'jan@firma.pl', fullName: 'Jan Kowalski', role: 'DEALER', companyName: 'Auto-Salon Kowalski', nip: '5260001246', phone: '600100200' });
  ws.addRow({ email: 'anna@firma.pl', fullName: 'Anna Nowak', role: 'DEALER', companyName: 'MotoNowak', nip: '9876543210', phone: '600300400' });

  const info = wb.addWorksheet('Instrukcja');
  info.getColumn(1).width = 90;
  [
    'Instrukcja importu użytkowników',
    '',
    '1. Wypełnij zakładkę „Użytkownicy" — jeden wiersz = jedno konto.',
    '2. Wymagane kolumny: E-mail oraz Imię i nazwisko.',
    '3. Rola: DEALER, IMPORTER_EDITOR lub ADMIN. Puste = DEALER.',
    '4. Nie zmieniaj nagłówków w wierszu 1. Usuń wiersze przykładowe.',
    '5. Zapisz plik i wgraj go w panelu: Użytkownicy → Importuj z Excela.',
    '6. Każdy nowy użytkownik otrzyma e-mail z linkiem do ustawienia hasła.',
    '7. Konta z istniejącym adresem e-mail zostaną pominięte.',
  ].forEach((line, i) => {
    const r = info.addRow([line]);
    if (i === 0) r.font = { bold: true, size: 14 };
  });

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

/** Odczytuje wartość komórki jako czysty tekst (obsługa formuł/hiperłączy). */
function cellText(row: ExcelJS.Row, col?: number): string {
  if (!col) return '';
  const v: any = row.getCell(col).value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if ('text' in v) return String(v.text ?? '').trim();
    if ('result' in v) return String(v.result ?? '').trim();
    if ('hyperlink' in v) return String(v.text ?? v.hyperlink ?? '').trim();
    if ('richText' in v) return (v.richText || []).map((t: any) => t.text).join('').trim();
  }
  return String(v).trim();
}

/** Mapuje nagłówki (po tekście) na numery kolumn — odporne na przesunięcia. */
function headerMap(row: ExcelJS.Row): Record<string, number> {
  const map: Record<string, number> = {};
  row.eachCell((cell, col) => {
    const t = String(cell.value ?? '').toLowerCase();
    if (t.includes('mail')) map.email = col;
    else if (t.includes('imię') || t.includes('imie') || t.includes('nazwisk') || t.includes('name')) map.fullName = col;
    else if (t.includes('rola') || t.includes('role')) map.role = col;
    else if (t.includes('firm') || t.includes('company')) map.companyName = col;
    else if (t.includes('nip')) map.nip = col;
    else if (t.includes('telefon') || t.includes('phone')) map.phone = col;
  });
  return map;
}

/** Parsuje plik i tworzy konta. Zwraca podsumowanie (utworzone/pominięte/błędy). */
export async function importUsersFromBuffer(buffer: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as any);
  const ws = wb.getWorksheet('Użytkownicy') || wb.worksheets[0];
  if (!ws) throw new BadRequestError('Nie znaleziono arkusza z danymi.');

  const created: any[] = [];
  const skipped: any[] = [];
  const errors: any[] = [];
  let map: Record<string, number> | null = null;

  for (let i = 1; i <= ws.rowCount; i++) {
    const row = ws.getRow(i);
    if (i === 1) {
      map = headerMap(row);
      if (!map.email) throw new BadRequestError('Brak kolumny „E-mail" w nagłówku (wiersz 1).');
      continue;
    }
    const email = cellText(row, map!.email).toLowerCase();
    const fullName = cellText(row, map!.fullName);
    if (!email && !fullName) continue; // pusty wiersz
    if (!email || !email.includes('@')) { errors.push({ row: i, reason: 'Brak lub nieprawidłowy e-mail' }); continue; }
    if (!fullName) { errors.push({ row: i, email, reason: 'Brak imienia i nazwiska' }); continue; }

    let role = cellText(row, map!.role).toUpperCase().replace(/\s+/g, '');
    if (!role) role = 'DEALER';
    if (!ROLES.includes(role)) { errors.push({ row: i, email, reason: `Nieprawidłowa rola: ${role}` }); continue; }

    // Ta sama walidacja co przy zakładaniu konta przez formularz. Bez niej arkusz
    // był furtką omijającą wszystkie reguły pól (NIP, telefon, długości, znaczniki),
    // a wynikowe konto nie dawało się potem zapisać w panelu.
    const parsed = createUserSchema.safeParse({
      email,
      fullName,
      role,
      companyName: cellText(row, map!.companyName) || undefined,
      nip: cellText(row, map!.nip) || undefined,
      phone: cellText(row, map!.phone) || undefined,
      sendInvite: true,
    });
    if (!parsed.success) {
      errors.push({ row: i, email, reason: parsed.error.issues.map((x) => x.message).join('; ') });
      continue;
    }

    try {
      const u: any = await UsersService.create(parsed.data as any);
      created.push({ email, fullName, role, emailed: !!u.invite?.emailed, link: u.invite?.link ?? null });
    } catch (e: any) {
      if (e?.statusCode === 409) skipped.push({ email, reason: 'Konto już istnieje' });
      else errors.push({ row: i, email, reason: e?.message || 'Błąd tworzenia konta' });
    }
  }

  return {
    created,
    skipped,
    errors,
    summary: { created: created.length, skipped: skipped.length, errors: errors.length },
  };
}
