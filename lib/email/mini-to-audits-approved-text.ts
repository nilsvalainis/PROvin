import type { ClientReportLang } from "@/lib/client-report-i18n";

/** Apstiprinātais MINI → AUDITS klienta teksts (bez importu cikliem). */
export const MINI_TO_AUDITS_PAYMENT_LINK_PLACEHOLDER = "{maksajuma_saite}";
export const MINI_TO_AUDITS_NAME_PLACEHOLDER = "{vards}";
export const MINI_TO_AUDITS_CAR_PLACEHOLDER = "{auto}";
export const MINI_TO_AUDITS_SIGN_OFF_PLACEHOLDER = "{paraksts}";

export const MINI_TO_AUDITS_APPROVED_TEXT = `Labdien, {vards}!

Paldies par PROVIN MINI pasūtījumu ({auto}).

Izvērtējot datus, redzam, ka šim auto vairāk atbilst PROVIN AUDITS. Lai Jums būtu vieglāk izlemt, īsumā par atšķirību.

PROVIN MINI ietver:
✓ Konsultāciju un ieteikumus klātienes apskatei
✓ OCTA negadījumus un tehnisko apskašu vēsturi
✓ Sludinājuma, pārdevēja un tehnisko risku analīzi

Tikai PROVIN AUDITS ietver:
✓ carVertical, AutoDNA un izcelsmes valsts reģistru datus
✓ Oficiālā dīlera datus un izsoļu arhīvus

Tieši PROVIN AUDITS parāda bojājumu vēsturi, nobraukumu ārvalstīs un oficiālā dīlera datus. Ievestam auto tie ir svarīgākie dati.

Iesakām PROVIN AUDITU. Starpību ({starpiba} €) varat apmaksāt šeit:
{maksajuma_saite}

Ja papildu dati nav vajadzīgi, turpināsim ar PROVIN MINI.

{paraksts}`;

export const MINI_TO_AUDITS_APPROVED_TEXT_EN = `Hello, {vards}!

Thank you for your PROVIN MINI order ({auto}).

Having reviewed the data, we see that PROVIN AUDIT is a better fit for this car. To make your decision easier, here is the difference in short.

PROVIN MINI includes:
✓ A consultation and recommendations for the in-person inspection
✓ MTPL accidents and technical inspection history
✓ An analysis of the listing, the seller and the technical risks

Only PROVIN AUDIT includes:
✓ carVertical, AutoDNA and country-of-origin registry data
✓ Official dealer data and auction archives

It is PROVIN AUDIT that shows the damage history, the mileage abroad and the official dealer data. For an imported car, these are the most important data.

We recommend PROVIN AUDIT. You can pay the difference ({starpiba} €) here:
{maksajuma_saite}

If you do not need the additional data, we will continue with PROVIN MINI.

{paraksts}`;

export const MINI_TO_AUDITS_APPROVED_TEXT_RU = `Здравствуйте, {vards}!

Спасибо за заказ PROVIN MINI ({auto}).

Изучив данные, мы видим, что этому автомобилю больше подходит PROVIN AUDIT. Чтобы Вам было проще решить, коротко о разнице.

PROVIN MINI включает:
✓ Консультацию и рекомендации для личного осмотра
✓ ДТП по ОСАГО и историю техосмотров
✓ Анализ объявления, продавца и технических рисков

Только PROVIN AUDIT включает:
✓ Данные carVertical, AutoDNA и реестров страны происхождения
✓ Официальные данные дилера и аукционные архивы

Именно PROVIN AUDIT показывает историю повреждений, пробег за границей и официальные данные дилера. Для ввезённого автомобиля это самые важные данные.

Мы рекомендуем PROVIN AUDIT. Разницу ({starpiba} €) можно оплатить здесь:
{maksajuma_saite}

Если дополнительные данные не нужны, продолжим с PROVIN MINI.

{paraksts}`;

export const MINI_TO_AUDITS_APPROVED_TEXT_DE = `Guten Tag, {vards}!

Vielen Dank für Ihre PROVIN MINI Bestellung ({auto}).

Nach Prüfung der Daten sehen wir, dass für dieses Fahrzeug das PROVIN AUDIT besser passt. Damit Ihnen die Entscheidung leichter fällt, kurz zum Unterschied.

PROVIN MINI umfasst:
✓ Beratung und Empfehlungen für die Besichtigung vor Ort
✓ Haftpflichtschäden und die Historie der technischen Untersuchungen
✓ Eine Analyse des Inserats, des Verkäufers und der technischen Risiken

Nur PROVIN AUDIT umfasst:
✓ Daten von carVertical, AutoDNA und aus den Registern des Herkunftslandes
✓ Offizielle Händlerdaten und Auktionsarchive

Gerade das PROVIN AUDIT zeigt die Schadenshistorie, die Laufleistung im Ausland und die offiziellen Händlerdaten. Für ein importiertes Fahrzeug sind das die wichtigsten Daten.

Wir empfehlen das PROVIN AUDIT. Die Differenz ({starpiba} €) können Sie hier bezahlen:
{maksajuma_saite}

Wenn Sie die zusätzlichen Daten nicht benötigen, fahren wir mit PROVIN MINI fort.

{paraksts}`;

const BY_LANG: Record<ClientReportLang, string> = {
  lv: MINI_TO_AUDITS_APPROVED_TEXT,
  en: MINI_TO_AUDITS_APPROVED_TEXT_EN,
  ru: MINI_TO_AUDITS_APPROVED_TEXT_RU,
  de: MINI_TO_AUDITS_APPROVED_TEXT_DE,
};

export function miniToAuditsApprovedText(lang: ClientReportLang = "lv"): string {
  return BY_LANG[lang] ?? MINI_TO_AUDITS_APPROVED_TEXT;
}