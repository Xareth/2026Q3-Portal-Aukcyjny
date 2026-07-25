/**
 * Opis: Definicja słownika wyposażenia (grupy SHOW_* i pola) na podstawie arkusza importera.
 * Typy pól:
 *  B  = BOOLEAN (Jest/Brak)
 *  E  = ENUM (pojedynczy wybór)
 *  M  = MULTI (wielokrotny wybór)
 *  T  = TEXT (dowolny tekst)
 */
type FieldDef = [code: string, name: string, type: 'B' | 'E' | 'M' | 'T', options?: string[]];
type GroupDef = { code: string; name: string; fields: FieldDef[] };

const LIGHTS = ['Halogenowe', 'Ledowe', 'Ksenonowe', 'Matrycowe', 'Laserowe'];
const GLASS_CTRL = ['Sterowane elektrycznie', 'Sterowane ręcznie', 'Przyciemniane'];
const SEAT_ADJ = ['Manualne', 'Fotel kierowcy elektryczny', 'Fotel pasażera elektryczny', 'Pamięć fotela kierowcy', 'Pamięć fotela pasażera'];
const SEAT_COMFORT = ['Ogrzewanie', 'Wentylowanie', 'Masaż'];
const KLIMA = ['Manualna', 'Jednostrefowa', 'Dwustrefowa', 'Trzystrefowa', 'Czterostrefowa'];

export const EQUIPMENT_DICTIONARY: GroupDef[] = [
  {
    code: 'SHOW_SYSTEMY_WSPOMAGANIE',
    name: 'Systemy wspomagania kierowcy',
    fields: [
      ['ABS', 'ABS – układ przeciwblokujący', 'B'],
      ['ESC', 'ESC – stabilizacja toru jazdy', 'B'],
      ['DBC', 'DBC – wspomaganie hamowania', 'B'],
      ['HAC', 'HAC – asystent ruszania pod górę', 'B'],
      ['TSA', 'TSA – stabilizacja przyczepy', 'B'],
      ['ECS', 'ECS – kontrola trakcji', 'B'],
      ['MCB', 'MCB – hamowanie po kolizji', 'B'],
      ['FCA', 'FCA – asystent unikania kolizji', 'B'],
      ['EPS', 'EPS – elektryczne wspomaganie kierownicy', 'B'],
      ['AUTOHOLD', 'Auto Hold', 'B'],
      ['ISG', 'ISG – start/stop', 'B'],
      ['PODUSZKI_POWIETRZNE', 'Poduszki powietrzne', 'T'],
      ['MOCOWANIA_ISOFIX', 'Mocowania ISOFIX', 'B'],
    ],
  },
  {
    code: 'SHOW_PROWADZENIE',
    name: 'Prowadzenie / asystenci jazdy',
    fields: [
      ['LKA', 'LKA – asystent utrzymania pasa', 'B'],
      ['LFA', 'LFA – asystent podążania pasem', 'B'],
      ['HDA', 'HDA – asystent autostradowy', 'B'],
      ['TEMPOMAT', 'Tempomat', 'E', ['Brak', 'Klasyczny', 'Aktywny (adaptacyjny)']],
    ],
  },
  {
    code: 'SHOW_MONITORING',
    name: 'Monitoring otoczenia',
    fields: [
      ['CZUJNIKI_PARKOWANIA', 'Czujniki parkowania', 'M', ['Przednie', 'Tylne', 'Boczne']],
      ['KAMERY_PARKOWANIA', 'Kamery parkowania', 'E', ['Brak', 'Tylna', '360 stopni']],
      ['MONITOROWANIE_MARTWEGO_POLA', 'Monitorowanie martwego pola', 'B'],
      ['MONITOROWANIE_RUCHU_POPRZECZNEGO', 'Monitorowanie ruchu poprzecznego', 'B'],
      ['PODGLAD_MARTWEGO_POLA', 'Podgląd martwego pola', 'B'],
    ],
  },
  {
    code: 'SHOW_SYSTEMY_INFORMACYJNE',
    name: 'Systemy informacyjne',
    fields: [
      ['DAW', 'DAW – wykrywanie zmęczenia kierowcy', 'B'],
      ['LVDA', 'LVDA – powiadomienie o ruszaniu poprzednika', 'B'],
      ['ISLA', 'ISLA – asystent znaków ograniczenia prędkości', 'B'],
      ['RSA', 'RSA – rozpoznawanie znaków drogowych', 'B'],
      ['ECALL', 'eCall – automatyczne powiadamianie ratunkowe', 'B'],
    ],
  },
  {
    code: 'SHOW_ZABEZPIECZENIA',
    name: 'Zabezpieczenia',
    fields: [
      ['AUTOALARM', 'Autoalarm', 'B'],
      ['ZAMEK_CENTRALNY', 'Zamek centralny', 'B'],
    ],
  },
  {
    code: 'SHOW_KOLA',
    name: 'Koła',
    fields: [
      ['FELGI', 'Felgi', 'E', ['Stalowe', 'Aluminiowe']],
      ['OPONY', 'Opony (sezon / rozmiar)', 'T'],
      ['MONITORING_CISNIENIA', 'Monitoring ciśnienia w oponach', 'B'],
      ['ZAPAS', 'Koło zapasowe', 'E', ['Brak', 'Zestaw naprawczy', 'Koło dojazdowe', 'Koło pełnowymiarowe']],
    ],
  },
  {
    code: 'SHOW_SZYBY',
    name: 'Szyby',
    fields: [
      ['SZYBA_CZOLOWA', 'Szyba czołowa', 'M', ['Podgrzewana', 'Powłoka akustyczna', 'Przyciemniana']],
      ['CZUJNIK_DESZCZU', 'Czujnik deszczu', 'B'],
      ['SZYBY_PRZEDNIE', 'Szyby przednie', 'M', GLASS_CTRL],
      ['SZYBY_TYLNE', 'Szyby tylne', 'M', GLASS_CTRL],
      ['SZYBA_TYLNA', 'Szyba tylna', 'M', ['Przyciemniana', 'Podgrzewana']],
    ],
  },
  {
    code: 'SHOW_LUSTERKA',
    name: 'Lusterka',
    fields: [
      ['LUSTERKO_WSTECZNE', 'Lusterko wsteczne', 'E', ['Zwykłe', 'Elektrochromatyczne']],
      ['LUSTERKA_BOCZNE', 'Lusterka boczne', 'E', ['Zwykłe', 'Elektrochromatyczne']],
    ],
  },
  {
    code: 'SHOW_SWIATLA',
    name: 'Światła',
    fields: [
      ['SWIATLA_PRZEDNIE_POSTOJOWE', 'Przednie postojowe', 'E', LIGHTS],
      ['SWIATLA_PRZEDNIE_DZIENNE', 'Przednie dzienne', 'E', LIGHTS],
      ['SWIATLA_PRZEDNIE_MIJANIA', 'Przednie mijania', 'E', LIGHTS],
      ['SWIATLA_PRZEDNIE_DROGOWE', 'Przednie drogowe', 'E', LIGHTS],
      ['SWIATLA_KIERUNKOWSKAZY_PRZEDNIE', 'Kierunkowskazy przednie', 'E', LIGHTS],
      ['SWIATLA_KIERUNKOWSKAZY_BOCZNE', 'Kierunkowskazy boczne', 'E', LIGHTS],
      ['SWIATLA_KIERUNKOWSKAZY_TYLNE', 'Kierunkowskazy tylne', 'E', LIGHTS],
      ['SWIATLA_TYLNE_POSTOJOWE', 'Tylne postojowe', 'E', LIGHTS],
      ['SWIATLA_TYLNE_STOPU', 'Tylne stopu', 'E', LIGHTS],
      ['SWIATLA_INNE', 'Światła – inne', 'T'],
    ],
  },
  {
    code: 'SHOW_TECHNOLOGIA',
    name: 'Technologia i multimedia',
    fields: [
      ['ZEGARY_KIEROWCY', 'Zegary kierowcy', 'E', ['Analogowe', 'Częściowo cyfrowe', 'Display (cyfrowe)']],
      ['MULTIMEDIA', 'System multimedialny', 'B'],
      ['RADIO', 'Radio', 'B'],
      ['NAWIGACJA', 'Nawigacja', 'B'],
      ['CARPLAY', 'Apple CarPlay', 'E', ['Brak', 'Przewodowy', 'Bezprzewodowy']],
      ['ANDROID_AUTO', 'Android Auto', 'E', ['Brak', 'Przewodowy', 'Bezprzewodowy']],
      ['OTA', 'Aktualizacje OTA', 'B'],
      ['HUD', 'Wyświetlacz HUD', 'B'],
      ['DOSTEP_BEZKLUCZYKOWY', 'Dostęp bezkluczykowy', 'B'],
      ['CYFROWY_KLUCZYK', 'Cyfrowy kluczyk', 'B'],
      ['AUDIO_GLOSNIKI', 'Audio – nagłośnienie (marka/opis)', 'T'],
      ['AUDIO_SUBWOOFER', 'Audio – subwoofer', 'B'],
      ['KLIMAT_KLIMATYZACJA', 'Klimatyzacja', 'E', ['Brak', ...KLIMA]],
      ['KLIMAT_NAWIEWY', 'Nawiewy klimatyzacji', 'M', ['Pierwszy rząd', 'Drugi rząd', 'Trzeci rząd']],
    ],
  },
  {
    code: 'SHOW_TRANSPORT_DACH',
    name: 'Transport i dach',
    fields: [
      ['DACH', 'Dach', 'E', ['Brak', 'Okno dachowe', 'Panorama', 'Dach otwierany']],
      ['RELINGI_DACHOWE', 'Relingi dachowe', 'B'],
      ['MONTAZ_HAKA', 'Hak holowniczy', 'E', ['Brak', 'Przygotowanie pod hak', 'Hak zamontowany']],
      ['INTELIGENTNA_KLAPA_BAGAZNIKA', 'Inteligentna klapa bagażnika', 'B'],
      ['ROLETA_BAGAZNIKA', 'Roleta bagażnika', 'B'],
    ],
  },
  {
    code: 'SHOW_ELEKTRYK',
    name: 'Elektryk / hybryda',
    fields: [
      ['PODGRZEWANIE_BATERII', 'Podgrzewanie baterii', 'B'],
      ['POMPA_CIEPLA', 'Pompa ciepła', 'B'],
      ['LADOWARKI', 'Ładowarki (w wyposażeniu)', 'T'],
    ],
  },
  {
    code: 'SHOW_GNIAZDA_PORTY',
    name: 'Gniazda i porty',
    fields: [
      ['GNIAZDO_12V', 'Gniazdo 12V', 'B'],
      ['GNIAZDO_220V', 'Gniazdo 220V', 'B'],
      ['V2L', 'V2L (zasilanie z pojazdu)', 'B'],
      ['USB', 'Porty USB', 'B'],
      ['PORT_LADOWANIA', 'Port ładowania (typ)', 'T'],
      ['LADOWARKA_INDUKCYJNA', 'Ładowarka indukcyjna', 'B'],
    ],
  },
  {
    code: 'SHOW_FOTELE',
    name: 'Fotele',
    fields: [
      ['PRZEDNIE_REGULACJA', 'Przednie – regulacja', 'M', SEAT_ADJ],
      ['PRZEDNIE_KOMFORT', 'Przednie – komfort', 'M', SEAT_COMFORT],
      ['DRUGI_RZAD', 'Drugi rząd', 'B'],
      ['DRUGI_RZAD_REGULACJA', 'Drugi rząd – regulacja', 'E', ['Brak', 'Manualne', 'Elektryczne']],
      ['DRUGI_RZAD_KOMFORT', 'Drugi rząd – komfort', 'M', SEAT_COMFORT],
      ['TRZECI_RZAD', 'Trzeci rząd', 'B'],
      ['TRZECI_RZAD_REGULACJA', 'Trzeci rząd – regulacja', 'E', ['Brak', 'Manualne', 'Elektryczne']],
      ['TRZECI_RZAD_KOMFORT', 'Trzeci rząd – komfort', 'M', SEAT_COMFORT],
    ],
  },
  {
    code: 'SHOW_KIEROWNICA',
    name: 'Kierownica',
    fields: [
      ['KIEROWNICA_REGULACJA', 'Regulacja kierownicy', 'E', ['Manualna', 'Elektryczna', 'Głębokość i wysokość']],
      ['KIEROWNICA_KOMFORT', 'Komfort kierownicy', 'M', ['Podgrzewanie', 'Sterowanie radiem']],
      ['KIEROWNICA_WYKONCZENIE', 'Wykończenie kierownicy', 'E', ['Materiałowa', 'Skórzana', 'Zamszowa']],
      ['KIEROWNICA_BIEGI', 'Gałka / selektor biegów', 'E', ['Podstawowy', 'Skórzany']],
      ['KIEROWNICA_SELEKTOR', 'Selektor przy kierownicy', 'B'],
      ['KIEROWNICA_LOPATKI', 'Łopatki zmiany biegów', 'B'],
    ],
  },
  {
    code: 'SHOW_WNETRZE',
    name: 'Wnętrze i pozostałe',
    fields: [
      ['WNETRZE_TAPICERKA', 'Tapicerka wnętrza', 'E', ['Materiałowa', 'Półskóra', 'Skóra naturalna', 'Skóra ekologiczna', 'Zamszowa']],
      ['PODLOKIETNIK', 'Podłokietnik', 'E', ['Brak', 'Jest', 'Przesuwny']],
      ['WNETRZE_INNE', 'Wnętrze – inne', 'T'],
      ['ZEWNETRZNE_INNE', 'Zewnętrzne – inne', 'T'],
      ['POZOSTALE_INNE', 'Pozostałe – inne', 'T'],
    ],
  },
];

export const TYPE_MAP = { B: 'BOOLEAN', E: 'ENUM', M: 'MULTI', T: 'TEXT' } as const;
