/**
 * Izsoļu kartīšu (klienta PDF «IZSOĻU PORTĀLU ARHĪVS», `auction-lot-cards-html.ts`) teksti EN/RU/DE.
 * 26.11 regresija: EN/RU/DE PDF palika «Izsoles Nr.», «1. izsole», «BCA izsole», «Izsoles laiks», «ZS».
 *
 * Tulko tikai mūsu koda etiķetes un fiksētās vērtības (pilnā sakritībā) un šablonus ar skaitļiem.
 * Avota brīvais teksts (pārdevējs, vieta, bojājumu apraksti) paliek kā ir - to tulko AI atlieku gājiens.
 * Tīrs modulis (bez client-report-html importiem).
 */
import type { ClientReportLang } from "@/lib/client-report-i18n";
import type { ArchiveFinding, ArchiveKv } from "@/lib/auction-archive-facts";

type Target = Exclude<ClientReportLang, "lv">;
type Tr = Record<Target, string>;
const t = (en: string, ru: string, de: string): Tr => ({ en, ru, de });

/** Kartīšu virsraksti un šūnu etiķetes (atslēga - LV teksts kodā). */
const CARD_TEXT: Record<string, Tr> = {
  "Izsoļu hronoloģija": t("Auction timeline", "Хронология аукционов", "Auktionschronologie"),
  "Galvenie fakti": t("Key facts", "Основные факты", "Wichtigste Fakten"),
  "Transportlīdzekļa dati": t("Vehicle data", "Данные автомобиля", "Fahrzeugdaten"),
  Aprīkojums: t("Equipment", "Комплектация", "Ausstattung"),
  "pēc izsoļu datiem": t("per auction data", "по данным аукционов", "laut Auktionsdaten"),
  Nobraukums: t("Mileage", "Пробег", "Laufleistung"),
  Bildes: t("Photos", "Фото", "Fotos"),
  nav: t("none", "нет", "keine"),
  Cena: t("Price", "Цена", "Preis"),
  "Izsoles Nr.": t("Lot no.", "№ лота", "Los-Nr."),
  "Datums nav zināms": t("Date unknown", "Дата неизвестна", "Datum unbekannt"),
  "Izsoles dati": t("Auction details", "Данные аукциона", "Auktionsdaten"),
  "Cenas (avota dati)": t("Prices (source data)", "Цены (данные источника)", "Preise (Quelldaten)"),
  "Stāvoklis un dokumenti": t("Condition and documents", "Состояние и документы", "Zustand und Dokumente"),
  "Bojājumi un defekti": t("Damage and defects", "Повреждения и дефекты", "Schäden und Mängel"),
  "Krāsas biezuma mērījumi": t("Paint thickness readings", "Замеры толщины ЛКП", "Lackschichtdickenmessungen"),
  "Riepas un diski": t("Tyres and wheels", "Шины и диски", "Reifen und Felgen"),
  Bremzes: t("Brakes", "Тормоза", "Bremsen"),
  "Izsoles apraksts": t("Auction description", "Описание аукциона", "Auktionsbeschreibung"),
  "citi izsoļu avoti": t("other auction sources", "другие источники аукционов", "weitere Auktionsquellen"),
  "Redzams bildē": t("Visible in photo", "Видно на фото", "Auf Foto sichtbar"),
  Zona: t("Zone", "Зона", "Zone"),
  "Redzams bildē (PROVIN atzīme)": t("Visible in photo (PROVIN mark)", "Видно на фото (отметка PROVIN)", "Auf Foto sichtbar (PROVIN-Markierung)"),
  Virsbūve: t("Body", "Кузов", "Karosserie"),
  Izsole: t("Auction", "Аукцион", "Auktion"),
  "(oriģināls)": t("(original)", "(оригинал)", "(Original)"),
  /* Atsevišķais «Izsoļu arhīva» PDF (`auction-archive-pdf-html.ts`). */
  "IZSOĻU ARHĪVS": t("AUCTION ARCHIVE", "АРХИВ АУКЦИОНОВ", "AUKTIONSARCHIV"),
  "Eiropas izsoļu arhīvs": t("European auction archive", "Европейский архив аукционов", "Europäisches Auktionsarchiv"),
  Izsoles: t("Auctions", "Аукционы", "Auktionen"),
  "Pēdējā izsole": t("Last auction", "Последний аукцион", "Letzte Auktion"),
  "Citi avoti": t("Other sources", "Другие источники", "Weitere Quellen"),
  "Ģenerēts": t("Generated", "Сформировано", "Erstellt"),
  /* Aprīkojuma grupas (`EQUIPMENT_CATEGORY_ORDER`). */
  "Drošība un asistenti": t("Safety and assistance", "Безопасность и ассистенты", "Sicherheit und Assistenz"),
  Gaismas: t("Lights", "Освещение", "Licht"),
  "Komforts un salons": t("Comfort and interior", "Комфорт и салон", "Komfort und Innenraum"),
  Multimēdijs: t("Multimedia", "Мультимедиа", "Multimedia"),
  "Diski un riepas": t("Wheels and tyres", "Диски и шины", "Felgen und Reifen"),
  "Dzinējs un transmisija": t("Engine and transmission", "Двигатель и трансмиссия", "Motor und Antrieb"),
  Citi: t("Other", "Прочее", "Sonstiges"),
};

/** Faktu un transportlīdzekļa rindu etiķetes (`auction-archive-facts.ts`). */
const KV_LABEL: Record<string, Tr> = {
  "Izsoles laiks": t("Auction time", "Время аукциона", "Auktionszeit"),
  "Izsoles beigas": t("Auction end", "Окончание аукциона", "Auktionsende"),
  "Izsoles Nr.": CARD_TEXT["Izsoles Nr."]!,
  "Auto atrašanās vieta": t("Vehicle location", "Местонахождение авто", "Fahrzeugstandort"),
  Pārdevējs: t("Seller", "Продавец", "Verkäufer"),
  "Auto izcelsme": t("Vehicle origin", "Происхождение авто", "Fahrzeugherkunft"),
  "Pārdevēja atrašanās vieta": t("Seller location", "Местонахождение продавца", "Verkäuferstandort"),
  "Pārdevēja vērtējums": t("Seller rating", "Рейтинг продавца", "Verkäuferbewertung"),
  "Auto atbilst aprakstam (pircēju vērtējums)": t(
    "Vehicle as described (buyer rating)",
    "Авто соответствует описанию (оценка покупателей)",
    "Fahrzeug wie beschrieben (Käuferbewertung)",
  ),
  "Piegādes laiks pēc izsoles": t("Delivery time after auction", "Срок доставки после аукциона", "Lieferzeit nach Auktion"),
  "Pirmoreiz fiksēts arhīvā": t("First recorded in archive", "Впервые зафиксировано в архиве", "Erstmals im Archiv erfasst"),
  "Pēdējoreiz redzēts portālā": t("Last seen on portal", "Последний раз на портале", "Zuletzt im Portal gesehen"),
  "Skatījumi izsolē": t("Auction views", "Просмотры на аукционе", "Aufrufe in der Auktion"),
  Atslēgas: t("Keys", "Ключи", "Schlüssel"),
  "Auto brauc": t("Vehicle drives", "Авто на ходу", "Fahrzeug fährt"),
  "Virsbūves stāvoklis (izsoles vērtējums)": t("Body condition (auction rating)", "Состояние кузова (оценка аукциона)", "Karosseriezustand (Auktionsbewertung)"),
  "Bojājumi izsoles datos": t("Damage in auction data", "Повреждения в данных аукциона", "Schäden in Auktionsdaten"),
  "Galvenais bojājums": t("Primary damage", "Основное повреждение", "Hauptschaden"),
  "Papildu bojājums": t("Secondary damage", "Дополнительное повреждение", "Zusätzlicher Schaden"),
  "Iedarbojas un brauc": t("Starts and drives", "Заводится и едет", "Startet und fährt"),
  "Dokumentu statuss (izsoles dati)": t("Title status (auction data)", "Статус документов (данные аукциона)", "Dokumentenstatus (Auktionsdaten)"),
  "Tehniskas problēmas": t("Technical issues", "Технические проблемы", "Technische Probleme"),
  "Stāvokļa vērtējums (izsoles skala)": t("Condition grade (auction scale)", "Оценка состояния (шкала аукциона)", "Zustandsnote (Auktionsskala)"),
  "Negadījumi (pārdevēja dati)": t("Accidents (seller data)", "ДТП (данные продавца)", "Unfälle (Verkäuferangaben)"),
  "Nesmēķētāja auto": t("Non-smoker vehicle", "Авто некурящего", "Nichtraucherfahrzeug"),
  "Otrs riepu komplekts": t("Second set of tyres", "Второй комплект шин", "Zweiter Reifensatz"),
  "Servisa vēsture izsolē": t("Service history at auction", "История обслуживания на аукционе", "Servicehistorie in der Auktion"),
  "Pēdējais serviss": t("Last service", "Последнее ТО", "Letzter Service"),
  "Tehniskās apskates termiņš": t("Inspection due", "Срок техосмотра", "HU fällig"),
  "Nobraukuma garantija": t("Mileage guarantee", "Гарантия пробега", "Kilometerstandsgarantie"),
  "Tehniski bojājumi": t("Technical damage", "Технические повреждения", "Technische Schäden"),
  "Nav braucams": t("Not driveable", "Не на ходу", "Nicht fahrbereit"),
  "Ievests no citas valsts": t("Imported from another country", "Ввезено из другой страны", "Aus einem anderen Land eingeführt"),
  "Reģistrācijas dokumenti": t("Registration documents", "Регистрационные документы", "Zulassungsdokumente"),
  "COC atbilstības sertifikāts": t("COC certificate of conformity", "Сертификат соответствия COC", "COC-Konformitätsbescheinigung"),
  "Dokumenti tiek nodoti kopā ar auto": t("Documents handed over with the car", "Документы передаются вместе с авто", "Dokumente werden mit dem Fahrzeug übergeben"),
  "Pārbaudes atskaites": t("Inspection reports", "Отчёты о проверке", "Prüfberichte"),
  Cena: CARD_TEXT.Cena!,
  "Sākuma cena": t("Starting price", "Стартовая цена", "Startpreis"),
  "Minimālā (rezerves) cena": t("Reserve price", "Резервная цена", "Mindestpreis"),
  "Pēdējais solījums": t("Last bid", "Последняя ставка", "Letztes Gebot"),
  "Noslēguma cena": t("Final price", "Итоговая цена", "Endpreis"),
  "Portāla publiskā cena": t("Portal public price", "Публичная цена портала", "Öffentlicher Portalpreis"),
  "Portāla aplēstā vērtība (nav pirkšanas cena)": t(
    "Portal estimated value (not a purchase price)",
    "Оценочная стоимость портала (не цена покупки)",
    "Geschätzter Portalwert (kein Kaufpreis)",
  ),
  "Pircēja komisija": t("Buyer fee", "Комиссия покупателя", "Käufergebühr"),
  "Eksporta maksa": t("Export fee", "Экспортный сбор", "Exportgebühr"),
  PVN: t("VAT", "НДС", "MwSt."),
  "Pirmā reģistrācija": t("First registration", "Первая регистрация", "Erstzulassung"),
  Ražots: t("Manufactured", "Произведено", "Hergestellt"),
  Virsbūve: CARD_TEXT.Virsbūve!,
  Durvis: t("Doors", "Двери", "Türen"),
  Sēdvietas: t("Seats", "Места", "Sitzplätze"),
  Dzinējs: t("Engine", "Двигатель", "Motor"),
  Jauda: t("Power", "Мощность", "Leistung"),
  Ātrumkārba: t("Gearbox", "Коробка передач", "Getriebe"),
  Piedziņa: t("Drive", "Привод", "Antrieb"),
  Krāsa: t("Colour", "Цвет", "Farbe"),
  "CO₂ izmeši": t("CO₂ emissions", "Выбросы CO₂", "CO₂-Emissionen"),
  "Emisiju standarts": t("Emission standard", "Экологический стандарт", "Abgasnorm"),
  Stūre: t("Steering", "Руль", "Lenkung"),
  "Reģistrācijas valsts": t("Country of registration", "Страна регистрации", "Zulassungsland"),
};

/** Fiksētās vērtības (pilnā sakritībā). */
const KV_VALUE: Record<string, Tr> = {
  Jā: t("Yes", "Да", "Ja"),
  Nē: t("No", "Нет", "Nein"),
  Ir: t("Yes", "Есть", "Vorhanden"),
  Nav: t("No", "Нет", "Nicht vorhanden"),
  Bija: t("Yes", "Были", "Ja"),
  Norādīti: t("Stated", "Указаны", "Angegeben"),
  "Nav norādīti": t("Not stated", "Не указаны", "Nicht angegeben"),
  Norādītas: t("Stated", "Указаны", "Angegeben"),
  "Nav norādītas": t("Not stated", "Не указаны", "Nicht angegeben"),
  "Nav datu": t("No data", "Нет данных", "Keine Daten"),
  "Kreisajā pusē": t("Left-hand", "Слева", "Links"),
  "Labajā pusē": t("Right-hand", "Справа", "Rechts"),
  Pilnpiedziņa: t("All-wheel drive", "Полный привод", "Allradantrieb"),
  "Viena ass (nav pilnpiedziņas)": t("Single axle (not all-wheel drive)", "Одна ось (не полный привод)", "Eine Achse (kein Allrad)"),
  Normāls: t("Normal", "Нормальное", "Normal"),
  Labs: t("Good", "Хорошее", "Gut"),
  Bojāts: t("Damaged", "Повреждён", "Beschädigt"),
  "Smagi bojāts": t("Heavily damaged", "Сильно повреждён", "Schwer beschädigt"),
  "Jā (pārdevējs apliecina)": t("Yes (confirmed by seller)", "Да (подтверждает продавец)", "Ja (vom Verkäufer bestätigt)"),
  "Ir (pēc izsoles datiem)": t("Yes (per auction data)", "Есть (по данным аукциона)", "Ja (laut Auktionsdaten)"),
  "Jā (pēc izsoles datiem)": t("Yes (per auction data)", "Да (по данным аукциона)", "Ja (laut Auktionsdaten)"),
  "Peļņas daļas režīms (nav atskaitāms)": t("Margin scheme (not deductible)", "Режим маржи (не вычитается)", "Differenzbesteuerung (nicht abziehbar)"),
  "Nav norādīta": t("Not stated", "Не указана", "Nicht angegeben"),
  "Ir, servisa grāmata ir": t("Yes, service book present", "Есть, есть сервисная книжка", "Vorhanden, Serviceheft vorhanden"),
};

/**
 * Mūsu koda LV vērtību daļas (pārnesumkārba, piedziņa, krāsa, virsbūve, degviela, izcelsme, atskaišu nosaukumi),
 * atslēga - mazajiem burtiem. Vērtība var būt saraksts ar «, » («Melna, metālika», «Automātiskā, 7 pārnesumi»).
 */
const VALUE_PART: Record<string, Tr> = {
  automātiskā: t("automatic", "автоматическая", "Automatik"),
  "automātiskā (s tronic, dubultsajūga)": t("automatic (S tronic, dual-clutch)", "автоматическая (S tronic, с двойным сцеплением)", "Automatik (S tronic, Doppelkupplung)"),
  "automātiskā (dsg, dubultsajūga)": t("automatic (DSG, dual-clutch)", "автоматическая (DSG, с двойным сцеплением)", "Automatik (DSG, Doppelkupplung)"),
  robotizētā: t("automated manual", "роботизированная", "automatisiertes Schaltgetriebe"),
  manuālā: t("manual", "механическая", "Schaltgetriebe"),
  priekšējā: t("front-wheel drive", "передний", "Frontantrieb"),
  aizmugurējā: t("rear-wheel drive", "задний", "Heckantrieb"),
  pilnpiedziņa: t("all-wheel drive", "полный привод", "Allradantrieb"),
  "pilnpiedziņa (quattro)": t("all-wheel drive (quattro)", "полный привод (quattro)", "Allradantrieb (quattro)"),
  pelēka: t("grey", "серый", "Grau"),
  melna: t("black", "чёрный", "Schwarz"),
  balta: t("white", "белый", "Weiß"),
  sudraba: t("silver", "серебристый", "Silber"),
  zila: t("blue", "синий", "Blau"),
  sarkana: t("red", "красный", "Rot"),
  zaļa: t("green", "зелёный", "Grün"),
  brūna: t("brown", "коричневый", "Braun"),
  bēša: t("beige", "бежевый", "Beige"),
  dzeltena: t("yellow", "жёлтый", "Gelb"),
  oranža: t("orange", "оранжевый", "Orange"),
  zelta: t("gold", "золотистый", "Gold"),
  violeta: t("purple", "фиолетовый", "Violett"),
  bronzas: t("bronze", "бронзовый", "Bronze"),
  metālika: t("metallic", "металлик", "Metallic"),
  pērļu: t("pearl", "перламутр", "Perleffekt"),
  universālis: t("estate", "универсал", "Kombi"),
  sedans: t("sedan", "седан", "Limousine"),
  hečbeks: t("hatchback", "хэтчбек", "Schrägheck"),
  kupeja: t("coupe", "купе", "Coupé"),
  kabriolets: t("convertible", "кабриолет", "Cabrio"),
  "apvidus (suv)": t("SUV", "внедорожник (SUV)", "Geländewagen (SUV)"),
  minivens: t("MPV", "минивэн", "Van"),
  furgons: t("van", "фургон", "Kastenwagen"),
  pikaps: t("pickup", "пикап", "Pick-up"),
  "vieglais kravas furgons": t("light commercial van", "лёгкий фургон", "leichtes Nutzfahrzeug"),
  dīzelis: t("diesel", "дизель", "Diesel"),
  benzīns: t("petrol", "бензин", "Benzin"),
  elektrība: t("electric", "электро", "Elektro"),
  hibrīds: t("hybrid", "гибрид", "Hybrid"),
  "hibrīds (dīzelis)": t("hybrid (diesel)", "гибрид (дизель)", "Hybrid (Diesel)"),
  "hibrīds (benzīns)": t("hybrid (petrol)", "гибрид (бензин)", "Hybrid (Benzin)"),
  "spraudņa hibrīds": t("plug-in hybrid", "подключаемый гибрид", "Plug-in-Hybrid"),
  "benzīns + gāze (lpg)": t("petrol + gas (LPG)", "бензин + газ (LPG)", "Benzin + Gas (LPG)"),
  "dabasgāze (cng)": t("natural gas (CNG)", "природный газ (CNG)", "Erdgas (CNG)"),
  "līzinga auto": t("leased car", "лизинговый автомобиль", "Leasingfahrzeug"),
  "uzņēmuma auto": t("company car", "служебный автомобиль", "Firmenwagen"),
  "uzņēmuma autoparka auto": t("fleet car", "автомобиль из автопарка компании", "Flottenfahrzeug"),
  "nomas auto": t("rental car", "прокатный автомобиль", "Mietwagen"),
  "privātpersonas auto": t("private car", "автомобиль частного лица", "Privatfahrzeug"),
  "dīlera auto": t("dealer car", "автомобиль дилера", "Händlerfahrzeug"),
  "maiņas auto (trade-in)": t("trade-in car", "автомобиль в зачёт (trade-in)", "Fahrzeug aus Inzahlungnahme (Trade-in)"),
  "ārējo bojājumu atskaite": t("external damage report", "отчёт о внешних повреждениях", "Bericht über Außenschäden"),
  "pamata tehniskās pārbaudes atskaite": t("basic technical inspection report", "отчёт о базовой технической проверке", "Bericht der technischen Basisprüfung"),
  "tehniskās pārbaudes atskaite": t("technical inspection report", "отчёт о технической проверке", "Technischer Prüfbericht"),
  "stāvokļa atskaite": t("condition report", "отчёт о состоянии", "Zustandsbericht"),
  "servisa izraksts": t("service record", "выписка из сервисной истории", "Servicenachweis"),
};

/** Etiķetes, kuru vērtības ir mūsu vārdnīcas saraksti (citās rindās brīvo tekstu pa daļām netulko). */
const COMPOSITE_LABELS = new Set([
  "Ātrumkārba",
  "Piedziņa",
  "Krāsa",
  "Virsbūve",
  "Dzinējs",
  "Auto izcelsme",
  "Pārbaudes atskaites",
]);

function capFirst(src: string, out: string): string {
  return src && src.charAt(0) === src.charAt(0).toUpperCase() && src.charAt(0) !== src.charAt(0).toLowerCase()
    ? out.charAt(0).toUpperCase() + out.slice(1)
    : out;
}

/** «Automātiskā, 7 pārnesumi» → «Automatic, 7 gears»; nezināmas daļas paliek kā ir. */
export function translateAuctionValueParts(v: string, lang: ClientReportLang | undefined): string {
  if (!isTarget(lang)) return v;
  const parts = v.split(/,\s+(?![^()]*\))/);
  const out = parts.map((part) => {
    const p = part.trim();
    const hit = VALUE_PART[p.toLowerCase()];
    if (hit) return hit[lang];
    const gears = /^(\d+) pārnesum(?:i|s)$/.exec(p);
    if (gears) {
      const n = Number(gears[1]);
      return lang === "en" ? `${n} gears` : lang === "ru" ? `${n} ${ruPlural(n, "передача", "передачи", "передач")}` : `${n} Gänge`;
    }
    return part;
  });
  return capFirst(v.trim(), out.join(", "));
}

const HP_UNIT: Tr = t("HP", "л.с.", "PS");
const VAT: Tr = t("VAT", "НДС", "MwSt.");

function isTarget(lang: ClientReportLang | undefined): lang is Target {
  return lang === "en" || lang === "ru" || lang === "de";
}

/** Kartītes literālis; nezināms - LV. */
export function auctionCardText(lv: string, lang: ClientReportLang | undefined): string {
  if (!isTarget(lang)) return lv;
  return CARD_TEXT[lv]?.[lang] ?? lv;
}

/** «2. izsole» / «Auction 2» / «Аукцион 2» / «2. Auktion». */
export function auctionCardOrdinal(n: number, lang: ClientReportLang | undefined): string {
  if (lang === "en") return `Auction ${n}`;
  if (lang === "ru") return `Аукцион ${n}`;
  if (lang === "de") return `${n}. Auktion`;
  return `${n}. izsole`;
}

/**
 * ASV izsoļu portālu (IAAI, Copart) nosaukumi klientam netiek rādīti - tie ir datu piegādātāji (LAW: avotu nosaukumus
 * klientam nerādīt; 28.11 IAAI PDF kolonnā «Vieta»). Klienta PDF tā vietā: «Izsole (ASV)».
 */
export const US_AUCTION_CLIENT_LABEL: Record<ClientReportLang, string> = {
  lv: "Izsole (ASV)",
  en: "Auction (USA)",
  ru: "Аукцион (США)",
  de: "Auktion (USA)",
};

const US_AUCTION_NAME_RE = /^(?:iaai|iaa|insurance\s+auto\s+auctions?|copart(?:\s+(?:usa|us|inc\.?))?|copart\.com|iaai\.com)$/i;
const US_AUCTION_LABELS = new Set(Object.values(US_AUCTION_CLIENT_LABEL).map((v) => v.toLowerCase()));

/** IAAI / Copart (arī jau aizstātais «Izsole (ASV)») -> «Izsole (ASV)» klienta valodā; citas platformas paliek. */
export function clientAuctionPlatformLabel(platform: string, lang: ClientReportLang | undefined = "lv"): string {
  const t = platform.trim();
  if (!t) return platform;
  // Avota vispārīgais «Sale» (bez platformas nosaukuma) - klienta valodā «Izsole».
  if (/^(?:sale|auction sale)$/i.test(t)) return { lv: "Izsole", en: "Auction", ru: "Аукцион", de: "Auktion" }[lang ?? "lv"];
  if (US_AUCTION_NAME_RE.test(t) || US_AUCTION_LABELS.has(t.toLowerCase())) return US_AUCTION_CLIENT_LABEL[lang ?? "lv"];
  return platform;
}

function isUsAuctionClientLabel(platform: string): boolean {
  return US_AUCTION_LABELS.has(platform.trim().toLowerCase()) || US_AUCTION_NAME_RE.test(platform.trim());
}

/** «BCA izsole» / «BCA auction» / «Аукцион BCA» / «BCA-Auktion». ASV izsolei - «Izsole (ASV)» bez atkārtota «izsole». */
export function auctionCardPlatformTitle(platform: string, lang: ClientReportLang | undefined): string {
  if (isUsAuctionClientLabel(platform)) return clientAuctionPlatformLabel(platform, lang);
  if (lang === "en") return `${platform} auction`;
  if (lang === "ru") return `Аукцион ${platform}`;
  if (lang === "de") return `${platform}-Auktion`;
  return `${platform} izsole`;
}

type CountWord = "bilde" | "bojājums" | "mērījums" | "bojāj." | "izsole";

function ruPlural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/** Skaits ar vārdu atskaites valodā (LV - kā `lvCount`). */
export function auctionCardCount(n: number, word: CountWord, lang: ClientReportLang | undefined): string {
  const lvOne = n % 10 === 1 && n % 100 !== 11;
  switch (word) {
    case "bilde":
      if (lang === "en") return `${n} ${n === 1 ? "photo" : "photos"}`;
      if (lang === "ru") return `${n} ${ruPlural(n, "фото", "фото", "фото")}`;
      if (lang === "de") return `${n} ${n === 1 ? "Foto" : "Fotos"}`;
      return `${n} ${lvOne ? "bilde" : "bildes"}`;
    case "bojājums":
      if (lang === "en") return `${n} ${n === 1 ? "damage entry" : "damage entries"}`;
      if (lang === "ru") return `${n} ${ruPlural(n, "повреждение", "повреждения", "повреждений")}`;
      if (lang === "de") return `${n} ${n === 1 ? "Schaden" : "Schäden"}`;
      return `${n} ${lvOne ? "bojājums" : "bojājumi"}`;
    case "mērījums":
      if (lang === "en") return `${n} ${n === 1 ? "reading" : "readings"}`;
      if (lang === "ru") return `${n} ${ruPlural(n, "замер", "замера", "замеров")}`;
      if (lang === "de") return `${n} ${n === 1 ? "Messung" : "Messungen"}`;
      return `${n} ${lvOne ? "mērījums" : "mērījumi"}`;
    case "izsole":
      if (lang === "en") return `${n} ${n === 1 ? "auction" : "auctions"}`;
      if (lang === "ru") return `${n} ${ruPlural(n, "аукцион", "аукциона", "аукционов")}`;
      if (lang === "de") return `${n} ${n === 1 ? "Auktion" : "Auktionen"}`;
      return `${n} ${lvOne ? "izsole" : "izsoles"}`;
    case "bojāj.":
      if (lang === "en") return `${n} dmg.`;
      if (lang === "ru") return `${n} повр.`;
      if (lang === "de") return `${n} Sch.`;
      return `${n} bojāj.`;
  }
}

/** Atsevišķā arhīva PDF beigu piezīme (avoti, cenas, PROVIN atzīmes) atskaites valodā. */
export function auctionArchivePdfNote(opts: { showPrices: boolean; marks: boolean }, lang: ClientReportLang | undefined): string {
  if (lang === "en") {
    return `Data from the European auction portal archive on the auction day. Photos, ${opts.showPrices ? "prices, " : ""}mileage and descriptions are source data; translation and summary - PROVIN.${
      opts.marks ? " «Visible in photo» - PROVIN mark based on the photo." : ""
    }`;
  }
  if (lang === "ru") {
    return `Данные из архива европейских аукционных порталов на день аукциона. Фото, ${opts.showPrices ? "цены, " : ""}пробег и описания - данные источника; перевод и сводка - PROVIN.${
      opts.marks ? " «Видно на фото» - отметка PROVIN по фото." : ""
    }`;
  }
  if (lang === "de") {
    return `Daten aus dem Archiv europäischer Auktionsportale am Auktionstag. Fotos, ${opts.showPrices ? "Preise, " : ""}Laufleistung und Beschreibungen sind Quelldaten; Übersetzung und Zusammenfassung - PROVIN.${
      opts.marks ? " «Auf Foto sichtbar» - PROVIN-Markierung nach Foto." : ""
    }`;
  }
  return `Dati no Eiropas izsoļu portālu arhīva izsoles dienā. Bildes, ${opts.showPrices ? "cenas, " : ""}nobraukums un apraksti ir avota dati; tulkojums un apkopojums - PROVIN.${
    opts.marks ? " «Redzams bildē» - PROVIN atzīme pēc bildes." : ""
  }`;
}

/**
 * Nils 30.11 / 04.12 (ATLIKTIE B11): ja izsoļu arhīvā ir pārdošanas cena / solījums, klienta PDF un adminā VIENMĒR
 * šī rindkopa - mūsu aizsardzībai pret nepatiesas informācijas sniegšanu. Portāla nosaukums dinamisks (viens portāls;
 * vairāki vai ASV izsole - vispārīgi «Izsolē»); bojājumu teikums tikai, ja ir fiksētas bojājumu summas.
 */
export type AuctionPriceDisclaimerOpts = {
  /** Izsoļu portāli (var atkārtoties). Nosaukumu lieto tikai tad, ja ir tieši viens nosaukts portāls. */
  portals?: readonly string[];
  /** true - arhīvā ir fiksētas bojājumu summas (EUR), pievieno bojājumu teikumu. */
  damageAmounts?: boolean;
};

type DisclaimerParts = {
  sale: (portal: string | null) => string;
  bid: string;
  damage: string;
};

const DISCLAIMER_PARTS: Record<ClientReportLang, DisclaimerParts> = {
  lv: {
    sale: (p) => `${p ?? "Izsolē"} norādītā pārdošanas summa ir aptuvena, un nav iespējams identificēt, vai tā ir neto vai bruto cena.`,
    bid: "Jāņem vērā, ka tā var būt arī izsoles nosauktā (vēlamā) cena, nevis tā, par kuru auto reāli nopirkts.",
    damage: "Fiksētās bojājumu summas ir nelielas un var būt saistītas ne tikai ar nelieliem negadījumiem, bet arī ar bojājumu aprēķiniem (defektācija, operatīvais līzings utt.).",
  },
  en: {
    sale: (p) => `The sale amount ${p ? `stated by ${p}` : "stated at the auction"} is approximate, and it is not possible to identify whether it is a net or gross price.`,
    bid: "Please note that it may also be the price named by the auction (the asking price) rather than the price at which the car was actually bought.",
    damage: "The recorded damage amounts are small and may relate not only to minor accidents but also to damage assessments (defect inspection, operating lease, etc.).",
  },
  ru: {
    sale: (p) => `Сумма продажи, указанная ${p ? p : "на аукционе"}, является приблизительной, и невозможно определить, указана ли цена нетто или брутто.`,
    bid: "Следует учитывать, что это также может быть цена, названная аукционом (желаемая), а не та, за которую автомобиль был фактически куплен.",
    damage: "Зафиксированные суммы повреждений невелики и могут быть связаны не только с незначительными происшествиями, но и с расчётами повреждений (дефектовка, оперативный лизинг и т. п.).",
  },
  de: {
    sale: (p) => `Der ${p ? `von ${p}` : "bei der Auktion"} angegebene Verkaufsbetrag ist ein Näherungswert; es lässt sich nicht feststellen, ob es sich um einen Netto- oder Bruttopreis handelt.`,
    bid: "Zu beachten ist, dass es sich auch um den von der Auktion genannten (gewünschten) Preis handeln kann und nicht um den Preis, zu dem das Fahrzeug tatsächlich gekauft wurde.",
    damage: "Die erfassten Schadensbeträge sind gering und können nicht nur mit kleineren Unfällen zusammenhängen, sondern auch mit Schadensberechnungen (Schadensaufnahme, Operating-Leasing usw.).",
  },
};

/** Viens nosaukts portāls (ASV izsole un vairāki portāli - bez nosaukuma). */
export function auctionDisclaimerPortal(portals: readonly string[] | undefined): string | null {
  const names = new Map<string, string>();
  for (const raw of portals ?? []) {
    const t = (raw ?? "").trim();
    if (!t) continue;
    if (isUsAuctionClientLabel(t)) return null;
    names.set(t.toLowerCase(), t);
  }
  return names.size === 1 ? [...names.values()][0]! : null;
}

export function auctionPriceDisclaimer(lang: ClientReportLang | undefined, opts: AuctionPriceDisclaimerOpts = {}): string {
  const P = DISCLAIMER_PARTS[lang ?? "lv"] ?? DISCLAIMER_PARTS.lv;
  return [P.sale(auctionDisclaimerPortal(opts.portals)), P.bid, opts.damageAmounts ? P.damage : ""].filter(Boolean).join(" ");
}

/** Vai bojājumu rindās ir fiksēta EUR summa (remonta / bojājuma vērtība). */
export function auctionDamagesHaveAmounts(damages: readonly { repair?: string; notes?: string; size?: string }[]): boolean {
  const AMOUNT = /(?:\d[\d\s.,]*\s*(?:€|eur\b|euro\b))|(?:(?:€|eur)\s*\d)/i;
  return damages.some((d) => [d.repair, d.notes, d.size].some((x) => AMOUNT.test(x ?? "")));
}

/** «2 gab.» → «2 pcs» / «2 шт.» / «2 Stk.». */
export function auctionCardPieces(n: string, lang: ClientReportLang | undefined): string {
  if (lang === "en") return `${n} pcs`;
  if (lang === "ru") return `${n} шт.`;
  if (lang === "de") return `${n} Stk.`;
  return `${n} gab.`;
}

/** Vērtība: fiksēta frāze vai šablons ar skaitļiem; citādi - nemainīta (AI gājienam). */
export function translateAuctionKvValue(v: string, lang: ClientReportLang | undefined): string {
  if (!isTarget(lang)) return v;
  const exact = KV_VALUE[v.trim()];
  if (exact) return exact[lang];
  let out = v;
  // Jauda: «110 kW (150 ZS)», «150 ZS».
  out = out.replace(/(\d[\d\s ]*) ZS(?![\p{L}])/gu, (_, n: string) => `${n} ${HP_UNIT[lang]}`);
  // «4,5 no 5».
  out = out.replace(/^(\d+(?:[.,]\d+)?) no (\d+)$/, (_, a: string, b: string) =>
    lang === "en" ? `${a} of ${b}` : lang === "ru" ? `${a} из ${b}` : `${a} von ${b}`,
  );
  // «3-5 dienas».
  out = out.replace(/^(\d+(?:-\d+)?) dienas$/, (_, d: string) => (lang === "en" ? `${d} days` : lang === "ru" ? `${d} дн.` : `${d} Tage`));
  // «350 € + PVN».
  out = out.replace(/ \+ PVN$/, ` + ${VAT[lang]}`);
  // «Atskaitāms (19 %)».
  out = out.replace(/^Atskaitāms(.*)$/, (_, rest: string) =>
    (lang === "en" ? "Deductible" : lang === "ru" ? "Вычитается" : "Abziehbar") + rest,
  );
  return out;
}

export function translateAuctionKvLabel(k: string, lang: ClientReportLang | undefined): string {
  if (!isTarget(lang)) return k;
  return KV_LABEL[k]?.[lang] ?? k;
}

/** Vērtība pēc bez-AI vārdnīcas (pilnā sakritība, šabloni, saraksta daļas zināmām etiķetēm). */
function translateKvValueFor(label: string, v: string, lang: Target): string {
  const out = translateAuctionKvValue(v, lang);
  return COMPOSITE_LABELS.has(label) ? translateAuctionValueParts(out, lang) : out;
}

const LV_LETTER = /[āēīūčšžģķļņ]/i;

/**
 * Faktu / transportlīdzekļa rindas atskaites valodā. LV - tās pašas rindas.
 * `translations` - AI tulkojumi vērtībām, ko vārdnīca nezina (`auctionArchiveKvLeftovers`).
 */
export function translateAuctionKvRows(
  rows: readonly ArchiveKv[],
  lang: ClientReportLang | undefined,
  translations?: ReadonlyMap<string, string>,
): ArchiveKv[] {
  if (!isTarget(lang)) return [...rows];
  return rows.map((r) => {
    const dict = translateKvValueFor(r.k, r.v, lang);
    const ai = LV_LETTER.test(dict) ? translations?.get(r.v)?.trim() : "";
    return { ...r, k: translateAuctionKvLabel(r.k, lang), v: ai || dict };
  });
}

/** Vērtības, kas pēc vārdnīcas joprojām ir latviski - tās tulko esošais Gemini Flash izsaukums (tikai EN/RU/DE). */
export function auctionArchiveKvLeftovers(rows: readonly ArchiveKv[], lang: ClientReportLang | undefined): string[] {
  if (!isTarget(lang)) return [];
  return rows.filter((r) => r.v && LV_LETTER.test(translateKvValueFor(r.k, r.v, lang))).map((r) => r.v);
}

type FindingRule = { re: RegExp; to: (m: RegExpExecArray, lang: Target) => string };

const FINDING_RULES: FindingRule[] = [
  {
    re: /^Nobraukums visās izsolēs vienāds - (.+) km\.$/,
    to: (m, l) =>
      l === "en" ? `Mileage identical in all auctions - ${m[1]} km.` : l === "ru" ? `Пробег во всех аукционах одинаковый - ${m[1]} км.` : `Laufleistung in allen Auktionen gleich - ${m[1]} km.`,
  },
  {
    re: /^Nobraukums vēlākā izsolē ir MAZĀKS nekā agrākā \((.+)\)\.$/,
    to: (m, l) =>
      l === "en"
        ? `Mileage at a later auction is LOWER than at an earlier one (${m[1]}).`
        : l === "ru"
          ? `Пробег на более позднем аукционе МЕНЬШЕ, чем на более раннем (${m[1].replace(/ km/g, " км")}).`
          : `Laufleistung in einer späteren Auktion ist NIEDRIGER als in einer früheren (${m[1]}).`,
  },
  {
    re: /^Nobraukums pieaug hronoloģiski: (.+)\.$/,
    to: (m, l) =>
      l === "en"
        ? `Mileage increases chronologically: ${m[1]}.`
        : l === "ru"
          ? `Пробег растёт хронологически: ${m[1].replace(/ km/g, " км")}.`
          : `Laufleistung steigt chronologisch: ${m[1]}.`,
  },
  {
    re: /^Nobraukums izsolē \((.+), (\d{2}\.\d{2}\.\d{4})\): (.+) km\.$/,
    to: (m, l) =>
      l === "en"
        ? `Mileage at auction (${m[1]}, ${m[2]}): ${m[3]} km.`
        : l === "ru"
          ? `Пробег на аукционе (${m[1]}, ${m[2]}): ${m[3]} км.`
          : `Laufleistung in der Auktion (${m[1]}, ${m[2]}): ${m[3]} km.`,
  },
  {
    re: /^(\S+) auto vienlaikus piedāvāts (\d+) izsoļu portālos \((.+)\)\.$/,
    to: (m, l) =>
      l === "en"
        ? `${m[1]} the car was offered on ${m[2]} auction portals at the same time (${m[3]}).`
        : l === "ru"
          ? `${m[1]} авто одновременно предлагалось на ${m[2]} аукционных порталах (${m[3]}).`
          : `${m[1]} wurde das Fahrzeug gleichzeitig auf ${m[2]} Auktionsportalen angeboten (${m[3]}).`,
  },
  {
    re: /^Atslēgu skaits izsolēs atšķiras: (.+)\.$/,
    to: (m, l) =>
      l === "en" ? `Number of keys differs between auctions: ${m[1]}.` : l === "ru" ? `Количество ключей на аукционах различается: ${m[1]}.` : `Schlüsselanzahl unterscheidet sich zwischen Auktionen: ${m[1]}.`,
  },
  {
    re: /^Izsolēs norādīts 1 bojājums\.$/,
    to: (_m, l) => (l === "en" ? "Auctions list 1 damage entry." : l === "ru" ? "На аукционах указано 1 повреждение." : "In den Auktionen ist 1 Schaden angegeben."),
  },
  {
    re: /^Izsolēs norādīti (\d+) bojājumi\.$/,
    to: (m, l) =>
      l === "en"
        ? `Auctions list ${m[1]} damage entries.`
        : l === "ru"
          ? `На аукционах указано ${auctionCardCount(Number(m[1]), "bojājums", "ru")}.`
          : `In den Auktionen sind ${m[1]} Schäden angegeben.`,
  },
  {
    re: /^Izsolēs bojājumi nav norādīti\.$/,
    to: (_m, l) => (l === "en" ? "No damage listed in the auctions." : l === "ru" ? "На аукционах повреждения не указаны." : "In den Auktionen sind keine Schäden angegeben."),
  },
  {
    re: /^Pēdējais serviss \((.+) dati\) (.+) km pirms izsoles\.$/,
    to: (m, l) =>
      l === "en"
        ? `Last service (${m[1]} data) ${m[2]} km before the auction.`
        : l === "ru"
          ? `Последнее ТО (данные ${m[1]}) за ${m[2]} км до аукциона.`
          : `Letzter Service (${m[1]}-Daten) ${m[2]} km vor der Auktion.`,
  },
];

/** Galveno faktu teikumi (mūsu šabloni) atskaites valodā; nezināms teikums paliek LV (AI gājienam). */
export function translateAuctionFindings(list: readonly ArchiveFinding[], lang: ClientReportLang | undefined): ArchiveFinding[] {
  if (!isTarget(lang)) return [...list];
  return list.map((f) => {
    for (const r of FINDING_RULES) {
      const m = r.re.exec(f.text);
      if (m) return { ...f, text: r.to(m, lang) };
    }
    return f;
  });
}
