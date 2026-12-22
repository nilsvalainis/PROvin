import type { AppLocale } from "@/i18n/locales";

/** Jaunie teksti maketam. Bez avotu un konkurentu nosaukumiem, bez pārbaužu skaita, bez «pirkt / nepirkt». */
export type MaketsCopy = {
  value: {
    title: (price: string) => string;
    lead: string;
    total: string;
    /** No augšas uz leju; pēdējais slānis stāv tieši virs parastās atskaites. */
    layers: { title: string; body: string }[];
    base: { title: string; body: string };
  };
  cookies: { link: string; text: string; acceptAll: string };
};

const LV: MaketsCopy = {
  value: {
    title: (p) => `Ko saņem par ${p}`,
    lead: "Parasta vēstures atskaite ir tikai pamats. Auditā virs tās ir viss pārējais, un atskaite nekad nav tukša.",
    total: "PROVIN audits",
    layers: [
      { title: "Konsultācija, ja vajag", body: "Izrunājam atskaiti pa tālruni un atbildam uz jautājumiem." },
      { title: "Individuāla pieeja", body: "Sarežģītās situācijās paši sazināmies ar reģistriem un iestādēm." },
      { title: "Analīze un riski", body: "Pretrunas starp avotiem, nobraukums, bojājumi un norādes klātienes apskatei." },
      { title: "Sludinājuma un modeļa izpēte", body: "Apraksts, foto, sludinājuma vēsture, dzinēja un kārbas vājās vietas." },
      { title: "Oficiālie ieraksti", body: "Valstu reģistri, dīleru servisa dati un izsoļu arhīvi, ja tie šim auto ir pieejami." },
      { title: "Papildu maksas avoti", body: "Dažādas datubāzes papildina cita citu un aizpilda tukšās vietas." },
    ],
    base: { title: "Parasta vēstures atskaite", body: "Vienas datubāzes ieraksti bez paskaidrojuma." },
  },
  cookies: {
    link: "Sīkdatnes",
    text: "lietojam vietnes darbībai un, ja piekrīti, analītikai un reklāmai.",
    acceptAll: "Piekrītu visām",
  },
};

const EN: MaketsCopy = {
  value: {
    title: (p) => `What you get for ${p}`,
    lead: "A standard history report is only the base. The audit adds everything above it, and the report is never empty.",
    total: "PROVIN audit",
    layers: [
      { title: "Consultation, if you need it", body: "We go through the report by phone and answer your questions." },
      { title: "A personal approach", body: "In complex cases we contact registers and authorities ourselves." },
      { title: "Analysis and risks", body: "Contradictions between sources, mileage, damage and pointers for the viewing." },
      { title: "Listing and model research", body: "Description, photos, listing history, engine and gearbox weak points." },
      { title: "Official records", body: "National registers, dealer service data and auction archives, if available for this car." },
      { title: "Additional paid sources", body: "Different databases complement each other and fill the gaps." },
    ],
    base: { title: "Standard history report", body: "Records from a single database, without explanation." },
  },
  cookies: {
    link: "Cookies",
    text: "run this site and, if you agree, help with analytics and advertising.",
    acceptAll: "Accept all",
  },
};

const RU: MaketsCopy = {
  value: {
    title: (p) => `Что вы получаете за ${p}`,
    lead: "Обычный отчёт об истории - только основа. В аудите поверх него есть всё остальное, и отчёт никогда не бывает пустым.",
    total: "Аудит PROVIN",
    layers: [
      { title: "Консультация, если нужна", body: "Обсуждаем отчёт по телефону и отвечаем на вопросы." },
      { title: "Индивидуальный подход", body: "В сложных случаях сами связываемся с реестрами и учреждениями." },
      { title: "Анализ и риски", body: "Противоречия между источниками, пробег, повреждения и подсказки для осмотра." },
      { title: "Разбор объявления и модели", body: "Описание, фото, история объявления, слабые места двигателя и коробки." },
      { title: "Официальные записи", body: "Государственные реестры, сервисные данные дилеров и архивы аукционов, если они доступны для этого авто." },
      { title: "Дополнительные платные источники", body: "Разные базы дополняют друг друга и закрывают пробелы." },
    ],
    base: { title: "Обычный отчёт об истории", body: "Записи одной базы данных без пояснений." },
  },
  cookies: {
    link: "Файлы cookie",
    text: "нужны для работы сайта и, если вы согласны, для аналитики и рекламы.",
    acceptAll: "Принять все",
  },
};

const DE: MaketsCopy = {
  value: {
    title: (p) => `Was Sie für ${p} erhalten`,
    lead: "Ein Standard-Historienbericht ist nur die Grundlage. Das Audit bringt alles darüber hinaus, und der Bericht ist nie leer.",
    total: "PROVIN-Audit",
    layers: [
      { title: "Beratung bei Bedarf", body: "Wir besprechen den Bericht telefonisch und beantworten Fragen." },
      { title: "Individueller Ansatz", body: "In schwierigen Fällen kontaktieren wir Register und Behörden selbst." },
      { title: "Analyse und Risiken", body: "Widersprüche zwischen Quellen, Kilometerstand, Schäden und Hinweise für die Besichtigung." },
      { title: "Inserat und Modell", body: "Beschreibung, Fotos, Inseratshistorie, Schwachstellen von Motor und Getriebe." },
      { title: "Offizielle Einträge", body: "Nationale Register, Händler-Servicedaten und Auktionsarchive, sofern verfügbar." },
      { title: "Weitere kostenpflichtige Quellen", body: "Verschiedene Datenbanken ergänzen einander und schließen Lücken." },
    ],
    base: { title: "Standard-Historienbericht", body: "Einträge einer einzigen Datenbank ohne Erklärung." },
  },
  cookies: {
    link: "Cookies",
    text: "nutzen wir für den Betrieb der Website und mit Ihrer Zustimmung für Analyse und Werbung.",
    acceptAll: "Alle akzeptieren",
  },
};

const BY_LOCALE: Record<AppLocale, MaketsCopy> = { lv: LV, en: EN, ru: RU, de: DE };

export function getMaketsCopy(locale: AppLocale): MaketsCopy {
  return BY_LOCALE[locale];
}
