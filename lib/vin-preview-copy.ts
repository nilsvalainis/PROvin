/** Priekšskata teksti (LV/EN/RU/DE). Bez avotu nosaukumiem. Tikai īsā defise. */
import type { VinPreviewType } from "@/lib/vin-preview";

export type VinPreviewCopy = {
  title: string;
  types: Record<VinPreviewType, string>;
  loading: string;
  slow: string;
  empty: string;
  emptyNote: string;
  foundNote: string;
};

const LV: VinPreviewCopy = {
  title: "Par šo auto atrasts",
  types: {
    mileage: "Nobraukuma ieraksti",
    inspections: "Tehniskās apskates",
    service: "Servisa ieraksti",
    damage: "Bojājumi",
    auctions: "Izsoļu ieraksti",
    photos: "Izsoļu foto",
  },
  loading: "Meklējam ierakstus par šo auto",
  slow: "Vēl meklējam. Pasūtīt vari jau tagad.",
  empty: "Bezmaksas avotos ierakstu nav.",
  emptyNote: "Tas nenozīmē, ka auto nav bijis bojājumu.",
  foundNote: "Tas ir tikai bezmaksas avotos. PROVIN auditā pārbaudām arī maksas avotus.",
};

const EN: VinPreviewCopy = {
  title: "Found for this car",
  types: {
    mileage: "Mileage records",
    inspections: "Technical inspections",
    service: "Service records",
    damage: "Damage",
    auctions: "Auction records",
    photos: "Auction photos",
  },
  loading: "Looking for records on this car",
  slow: "Still looking. You can order now.",
  empty: "No records in free sources.",
  emptyNote: "This does not mean the car has never been damaged.",
  foundNote: "This is from free sources only. The PROVIN audit also checks paid sources.",
};

const RU: VinPreviewCopy = {
  title: "Найдено об этом авто",
  types: {
    mileage: "Записи о пробеге",
    inspections: "Техосмотры",
    service: "Записи о сервисе",
    damage: "Повреждения",
    auctions: "Записи аукционов",
    photos: "Фото с аукционов",
  },
  loading: "Ищем записи об этом авто",
  slow: "Ещё ищем. Заказать можно уже сейчас.",
  empty: "В бесплатных источниках записей нет.",
  emptyNote: "Это не значит, что у авто не было повреждений.",
  foundNote: "Это только бесплатные источники. В аудите PROVIN проверяем и платные.",
};

const DE: VinPreviewCopy = {
  title: "Zu diesem Auto gefunden",
  types: {
    mileage: "Kilometerstände",
    inspections: "Hauptuntersuchungen",
    service: "Serviceeinträge",
    damage: "Schäden",
    auctions: "Auktionseinträge",
    photos: "Auktionsfotos",
  },
  loading: "Wir suchen Einträge zu diesem Auto",
  slow: "Wir suchen noch. Bestellen ist schon jetzt möglich.",
  empty: "Keine Einträge in kostenlosen Quellen.",
  emptyNote: "Das heißt nicht, dass das Auto nie beschädigt war.",
  foundNote: "Das sind nur kostenlose Quellen. Im PROVIN Audit prüfen wir auch kostenpflichtige.",
};

export function getVinPreviewCopy(locale: string): VinPreviewCopy {
  return { lv: LV, en: EN, ru: RU, de: DE }[locale] ?? LV;
}
