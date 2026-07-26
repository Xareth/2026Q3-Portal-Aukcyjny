'use client';

/**
 * Opis: Instrukcja obsługi w aplikacji, dostosowana do roli zalogowanego
 * użytkownika (Dealer / Importer / Administrator). Treść statyczna + dane
 * kontaktowe z ustawień portalu.
 */
import React from 'react';
import { Typography, Card, Steps, Collapse, Tag, Alert, Divider, Space } from 'antd';
import {
  TrophyOutlined, CarOutlined, DollarOutlined, ClockCircleOutlined, TeamOutlined,
  SettingOutlined, FileTextOutlined, QuestionCircleOutlined, PhoneOutlined, MailOutlined,
} from '@ant-design/icons';
import { useAuthStore } from '@/stores/authStore';
import { useBranding, hasContact } from '@/lib/useBranding';
import type { Role } from '@/types';

const { Title, Text, Paragraph } = Typography;

interface Section { title: string; points: React.ReactNode[] }
interface RoleHelp {
  intro: string;
  steps: { title: string; description: string }[];
  sections: Section[];
}

const HELP: Record<Role, RoleHelp> = {
  DEALER: {
    intro:
      'Jako dealer przeglądasz trwające aukcje pojazdów i składasz oferty. Wszystkie kwoty są brutto. Widzisz zawsze aktualnie najwyższą ofertę oraz swój status — nie widzisz kwot innych dealerów.',
    steps: [
      { title: 'Aukcje', description: 'Otwórz listę „Aukcje" i wybierz interesujący pojazd.' },
      { title: 'Sprawdź pojazd', description: 'Przejrzyj dane, wyposażenie, szkody i zdjęcia w zakładkach.' },
      { title: 'Złóż ofertę', description: 'Wpisz kwotę (min. postąpienie) i kliknij „Złóż ofertę".' },
      { title: 'Pilnuj końca', description: 'Śledź licznik — możesz zostać przebity do ostatniej sekundy.' },
      { title: 'Rozstrzygnięcie', description: 'Importer wybiera zwycięzcę; dowiesz się, czy wygrałeś.' },
    ],
    sections: [
      {
        title: 'Jak licytować',
        points: [
          'Minimalna oferta = aktualnie najwyższa + postąpienie (lub cena wywoławcza, gdy brak ofert).',
          <>Przycisk <b>„Min."</b> podpowiada najniższą dopuszczalną kwotę.</>,
          <>Status <Tag color="green">Prowadzisz</Tag> oznacza, że masz najwyższą ofertę; <Tag color="orange">Przebity</Tag> — ktoś dał więcej.</>,
          'Nie możesz licytować przeciwko sobie, gdy już prowadzisz.',
        ],
      },
      {
        title: 'Timery i „anti-sniping"',
        points: [
          'Każda aukcja ma czas zakończenia z odliczaniem (w ostatnich minutach widać sekundy).',
          'Jeśli złożysz ofertę tuż przed końcem, aukcja może się automatycznie przedłużyć — to zabezpieczenie przed wygrywaniem „na ostatnią sekundę".',
        ],
      },
      {
        title: 'Po aukcji',
        points: [
          'Zakończona aukcja czeka na decyzję importera — zwycięzca nie jest wybierany automatycznie.',
          <>W zakładce <b>„Moje oferty"</b> znajdziesz historię swoich licytacji i ich wyniki.</>,
          'O wygranej poinformuje Cię komunikat, a jeśli włączono e-maile — także wiadomość.',
        ],
      },
    ],
  },
  IMPORTER_EDITOR: {
    intro:
      'Jako pracownik importera prowadzisz cały proces sprzedaży w jednym miejscu — od szkicu ogłoszenia po rozstrzygnięcie aukcji. Widok „Aukcje i ogłoszenia" to jedna lista (lejek): u góry aukcje trwające i wymagające decyzji, niżej ogłoszenia przygotowane.',
    steps: [
      { title: 'Nowe ogłoszenie', description: 'Dodaj pojazd: dane techniczne, wyposażenie, zdjęcia, szkody.' },
      { title: 'Gotowe do aukcji', description: 'Opublikuj ogłoszenie, gdy dane są kompletne.' },
      { title: 'Wystaw na aukcję', description: 'Ustaw termin, cenę wywoławczą, postąpienie i anti-sniping.' },
      { title: 'Trwa licytacja', description: 'Śledź oferty i liczbę licytujących na żywo.' },
      { title: 'Do rozstrzygnięcia', description: 'Po zakończeniu wskaż zwycięską ofertę.' },
      { title: 'Rozstrzygnięta', description: 'Zwycięzca zostaje powiadomiony; sprzedaż zamknięta.' },
    ],
    sections: [
      {
        title: 'Etapy w tabeli „Aukcje i ogłoszenia"',
        points: [
          <><Tag color="orange">Do rozstrzygnięcia</Tag> — aukcja się skończyła, czeka na Twoją decyzję (na samej górze).</>,
          <><Tag color="green">Trwa licytacja</Tag> — aukcja aktywna, przyjmuje oferty.</>,
          <><Tag color="blue">Zaplanowana</Tag> — ma ustawiony termin startu w przyszłości.</>,
          <><Tag color="cyan">Gotowe do aukcji</Tag> — ogłoszenie opublikowane, bez aukcji.</>,
          <><Tag>Szkic</Tag> — ogłoszenie w przygotowaniu.</>,
          <><Tag color="gold">Rozstrzygnięta</Tag> / <Tag color="red">Anulowana</Tag> — sprawy zamknięte (na dole).</>,
        ],
      },
      {
        title: 'Tworzenie i edycja ogłoszenia',
        points: [
          <>„Nowe ogłoszenie" → uzupełnij dane. Zakładki: <b>Dane pojazdu</b>, <b>Wyposażenie</b>, <b>Zdjęcia</b>, <b>Szkody</b>, <b>Aukcja</b>.</>,
          'Ceny netto/brutto przeliczają się wg rodzaju zakupu i stawki VAT ze słownika.',
          'Szkody komunikacyjne: dodaj opis, kwotę i zdjęcia — dealer zobaczy je przed licytacją.',
          'Marki i modele wybierasz ze słownika (model zależny od marki); brakujące pozycje dodasz w Słownikach.',
        ],
      },
      {
        title: 'Prowadzenie aukcji',
        points: [
          <>W ogłoszeniu → zakładka <b>Aukcja</b> ustaw start, koniec, cenę wywoławczą, postąpienie i minuty anti-sniping.</>,
          'Anti-sniping: oferta w ostatnich N minutach przesuwa koniec, aby zostało N minut — 0 wyłącza.',
          <>Po zakończeniu otwórz aukcję i kliknij <b>„Rozstrzygnij"</b>, wybierając zwycięską ofertę (widzisz wszystkich oferentów i ich dane).</>,
          'Bez zwycięzcy możesz „Wystawić ponownie" (relist) — nowy cykl z tymi samymi parametrami.',
        ],
      },
      {
        title: 'Słowniki',
        points: [
          'Wyposażenie — grupy i pola cech pojazdu.',
          'Marki i modele — dodawanie/porządkowanie, model zależny od marki.',
          'Cechy pojazdu — paliwo, segment, kolory, stawki VAT, rodzaje zakupu.',
        ],
      },
    ],
  },
  ADMIN: {
    intro:
      'Administrator ma pełny dostęp: wszystko, co pracownik importera, oraz zarządzanie użytkownikami i konfiguracją portalu (branding, kontakt, SMTP, klucze API, regulamin).',
    steps: [
      { title: 'Użytkownicy', description: 'Zakładaj konta importerów i dealerów, wysyłaj zaproszenia.' },
      { title: 'Branding', description: 'Ustaw nazwę, logo, favicon i dane kontaktowe.' },
      { title: 'E-maile (SMTP)', description: 'Podłącz skrzynkę do powiadomień i zaproszeń.' },
      { title: 'Regulamin', description: 'Uzupełnij treść widoczną dla wszystkich.' },
      { title: 'Proces sprzedaży', description: 'Tak jak importer — prowadź ogłoszenia i aukcje.' },
    ],
    sections: [
      {
        title: 'Użytkownicy i role',
        points: [
          <><Tag color="red">Administrator</Tag> — pełny dostęp i konfiguracja.</>,
          <><Tag color="blue">Importer</Tag> — wystawia ogłoszenia i prowadzi aukcje.</>,
          <><Tag color="green">Dealer</Tag> — przegląda aukcje i licytuje.</>,
          'Nowe konto: podaj e-mail i rolę; użytkownik dostaje link do ustawienia hasła (lub reset hasła).',
        ],
      },
      {
        title: 'Ustawienia portalu',
        points: [
          'Nazwa portalu, logo i favicon — widoczne w menu i na stronie logowania.',
          'Dane kontaktowe / tekst pomocy — pojawiają się w oknie „Pomoc".',
          'SMTP — skrzynka noreply do maili (możesz wysłać wiadomość testową).',
          'Klucze API (pak_…) — dostęp programistyczny „w imieniu" konta; pokazywane raz.',
          <><b>Regulamin</b> — edytujesz treść w Ustawieniach; użytkownicy widzą ją w zakładce „Regulamin".</>,
        ],
      },
      {
        title: 'Bezpieczeństwo',
        points: [
          'Hasło SMTP nigdy nie jest zwracane przez API — tylko informacja, że jest ustawione.',
          'Klucze API dziedziczą rolę właściciela — nadawaj je rozważnie.',
        ],
      },
    ],
  },
};

const ROLE_TAG: Record<Role, { label: string; color: string; icon: React.ReactNode }> = {
  ADMIN: { label: 'Administrator', color: 'red', icon: <SettingOutlined /> },
  IMPORTER_EDITOR: { label: 'Importer', color: 'blue', icon: <CarOutlined /> },
  DEALER: { label: 'Dealer', color: 'green', icon: <DollarOutlined /> },
};

export default function PomocPage() {
  const user = useAuthStore((s) => s.user);
  const branding = useBranding();
  if (!user) return null;

  const help = HELP[user.role];
  const roleTag = ROLE_TAG[user.role];

  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }}>
      <Title level={3} style={{ marginTop: 0 }}>
        <QuestionCircleOutlined /> Instrukcja obsługi
      </Title>
      <Space wrap style={{ marginBottom: 8 }}>
        <Text type="secondary">Widok dla roli:</Text>
        <Tag color={roleTag.color} icon={roleTag.icon}>{roleTag.label}</Tag>
      </Space>

      <Alert type="info" showIcon icon={<TrophyOutlined />} message={help.intro} style={{ marginBottom: 20 }} />

      <Card className="apple-card" title="Krok po kroku" style={{ marginBottom: 20 }}>
        <Steps
          direction="vertical"
          size="small"
          current={-1}
          items={help.steps.map((s) => ({ title: s.title, description: s.description }))}
        />
      </Card>

      <Collapse
        defaultActiveKey={help.sections.map((_, i) => String(i))}
        items={help.sections.map((sec, i) => ({
          key: String(i),
          label: <b>{sec.title}</b>,
          children: (
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {sec.points.map((p, j) => (
                <li key={j} style={{ marginBottom: 6 }}>{p}</li>
              ))}
            </ul>
          ),
        }))}
      />

      {hasContact(branding) && (
        <>
          <Divider titlePlacement="start" style={{ fontSize: 13 }}>Potrzebujesz pomocy?</Divider>
          <Card size="small" className="apple-card">
            <Space direction="vertical" size={4}>
              {branding.contactPersonName && <Text>{branding.contactPersonName}</Text>}
              {branding.contactPhone && (
                <Text><PhoneOutlined /> <a href={`tel:${branding.contactPhone.replace(/\s/g, '')}`}>{branding.contactPhone}</a></Text>
              )}
              {branding.contactEmail && (
                <Text><MailOutlined /> <a href={`mailto:${branding.contactEmail}`}>{branding.contactEmail}</a></Text>
              )}
              {branding.helpText && <Paragraph type="secondary" style={{ margin: '4px 0 0', whiteSpace: 'pre-line' }}>{branding.helpText}</Paragraph>}
            </Space>
          </Card>
        </>
      )}

      <Divider titlePlacement="start" style={{ fontSize: 13 }}><FileTextOutlined /> Dokumenty</Divider>
      <Text type="secondary">Zasady korzystania z portalu znajdziesz w zakładce „Regulamin".</Text>
    </div>
  );
}
