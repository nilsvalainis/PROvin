/**
 * AUTO1 testa brauciena anketa (`car_identification.TestDrive`): koks ar `id` / `parentId` / `translationKey`
 * (`STD.engine.ok` -> `STD.engine.ok.yes`). Agrāk adminā «Citi dati» rādīja tikai atslēgas un id skaitļus,
 * klienta PDF to neredzēja nemaz (02.12, WBAUY11090A908811). Šeit - lasāmas rindas 4 valodās.
 */
import type { ClientReportLang } from "@/lib/client-report-i18n";

export type Auto1TestDriveCheck = {
  /** Pārbaudes atslēga bez `STD.` un `.ok` (piem. `engine`, `other.noise.level`). */
  item: string;
  /** true - bez piezīmēm, false - konstatēta problēma, null - atbilde nav zināma. */
  ok: boolean | null;
  /** Problēmas detaļu atslēgas (bez `STD.`), ja avots tās dod. */
  details: string[];
};

export type Auto1TestDrive = {
  /** Vai testa brauciens veikts (`STD.is.td.being.performed.yes/no`). */
  performed: boolean | null;
  /** Kur braukts (`STD.public.street.higher.speed` u.c.), atslēgas bez `STD.`. */
  where: string[];
  checks: Auto1TestDriveCheck[];
};

type Node = { id: string; parentId: string; key: string };
type Tr = { lv: string; en: string; ru: string; de: string };
const tr = (lv: string, en: string, ru: string, de: string): Tr => ({ lv, en, ru, de });

const ITEM_TEXT: Record<string, Tr> = {
  speedometer: tr("Spidometrs", "Speedometer", "Спидометр", "Tachometer"),
  engine: tr("Dzinējs", "Engine", "Двигатель", "Motor"),
  gears: tr("Pārnesumkārba", "Gearbox", "Коробка передач", "Getriebe"),
  gearbox: tr("Pārnesumkārba", "Gearbox", "Коробка передач", "Getriebe"),
  clutch: tr("Sajūgs", "Clutch", "Сцепление", "Kupplung"),
  steering: tr("Stūres iekārta", "Steering", "Рулевое управление", "Lenkung"),
  suspension: tr("Piekare", "Suspension", "Подвеска", "Fahrwerk"),
  brakes: tr("Bremzes", "Brakes", "Тормоза", "Bremsen"),
  "other.noise.level": tr("Citi trokšņi", "Other noises", "Посторонние шумы", "Sonstige Geräusche"),
  noise: tr("Trokšņi", "Noises", "Шумы", "Geräusche"),
  ac: tr("Kondicionieris", "Air conditioning", "Кондиционер", "Klimaanlage"),
  "navigation.system": tr("Navigācija", "Navigation", "Навигация", "Navigation"),
  "heated.seats": tr("Sēdekļu apsilde", "Seat heating", "Подогрев сидений", "Sitzheizung"),
  exhaust: tr("Izplūdes sistēma", "Exhaust", "Выхлопная система", "Abgasanlage"),
  "warning.lights": tr("Brīdinājuma lampiņas", "Warning lights", "Контрольные лампы", "Warnleuchten"),
  "electric.windows": tr("Elektriskie logi", "Electric windows", "Электростеклоподъёмники", "Elektrische Fensterheber"),
  "central.locking": tr("Centrālā atslēga", "Central locking", "Центральный замок", "Zentralverriegelung"),
  radio: tr("Radio", "Radio", "Радио", "Radio"),
  "cruise.control": tr("Kruīza kontrole", "Cruise control", "Круиз-контроль", "Tempomat"),
  "parking.sensors": tr("Parkošanās sensori", "Parking sensors", "Парктроники", "Einparkhilfe"),
  "start.stop": tr("Start-Stop sistēma", "Start-stop system", "Система старт-стоп", "Start-Stopp-System"),
  "four.wheel.drive": tr("Pilnpiedziņa", "All-wheel drive", "Полный привод", "Allradantrieb"),
  "air.suspension": tr("Pneimopiekare", "Air suspension", "Пневмоподвеска", "Luftfederung"),
};

const WHERE_TEXT: Record<string, Tr> = {
  "public.street.higher.speed": tr(
    "koplietošanas ceļš ar lielāku ātrumu",
    "public road at higher speed",
    "дорога общего пользования на повышенной скорости",
    "öffentliche Straße mit höherer Geschwindigkeit",
  ),
  "public.street.lower.speed": tr(
    "koplietošanas ceļš ar nelielu ātrumu",
    "public road at low speed",
    "дорога общего пользования на малой скорости",
    "öffentliche Straße mit niedriger Geschwindigkeit",
  ),
  "public.street.low.speed": tr(
    "koplietošanas ceļš ar nelielu ātrumu",
    "public road at low speed",
    "дорога общего пользования на малой скорости",
    "öffentliche Straße mit niedriger Geschwindigkeit",
  ),
  "public.street": tr("koplietošanas ceļš", "public road", "дорога общего пользования", "öffentliche Straße"),
  "private.ground": tr("slēgta teritorija", "private grounds", "закрытая территория", "Privatgelände"),
  "parking.lot": tr("stāvlaukums", "parking lot", "парковка", "Parkplatz"),
};

const LABEL: Record<string, Tr> = {
  title: tr("Testa brauciens (izsoles pārbaude)", "Test drive (auction inspection)", "Тест-драйв (проверка аукциона)", "Probefahrt (Auktionsprüfung)"),
  performed: tr("Testa brauciens", "Test drive", "Тест-драйв", "Probefahrt"),
  yes: tr("veikts", "performed", "проведён", "durchgeführt"),
  no: tr("nav veikts", "not performed", "не проводился", "nicht durchgeführt"),
  okList: tr("Bez piezīmēm", "No remarks", "Без замечаний", "Ohne Befund"),
  problem: tr("konstatēta problēma", "problem found", "обнаружена проблема", "Mangel festgestellt"),
  unknown: tr("nav atbildes", "no answer", "нет ответа", "keine Angabe"),
};

function langOf(lang: ClientReportLang | undefined): keyof Tr {
  return lang === "en" || lang === "ru" || lang === "de" ? lang : "lv";
}

function stripStd(key: string): string {
  return key.trim().replace(/^STD\./i, "").toLowerCase();
}

/** Nezināma atslēga -> lasāmi vārdi (`other.noise.level` -> «Other noise level»); netiek slēpta, lai problēma nepazūd. */
function humanize(key: string): string {
  const s = key.replace(/[._-]+/g, " ").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function asNodes(raw: unknown): Node[] {
  if (!Array.isArray(raw)) return [];
  const out: Node[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const key = typeof o.translationKey === "string" ? o.translationKey.trim() : "";
    if (!/^STD\./i.test(key)) continue;
    out.push({ id: String(o.id ?? ""), parentId: o.parentId == null ? "" : String(o.parentId), key });
  }
  return out;
}

/** Atrod `TestDrive` masīvu jebkurā TheCarApi ieraksta daļā (rawDetail.car_identification, raw u.c.). */
export function findAuto1TestDriveRaw(...parts: unknown[]): unknown[] | null {
  const walk = (v: unknown, depth: number): unknown[] | null => {
    if (depth > 6 || !v || typeof v !== "object") return null;
    if (Array.isArray(v)) return null;
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (/^test_?drive$/i.test(k) && Array.isArray(val) && asNodes(val).length > 0) return val;
    }
    for (const val of Object.values(v as Record<string, unknown>)) {
      const hit = walk(val, depth + 1);
      if (hit) return hit;
    }
    return null;
  };
  for (const p of parts) {
    const hit = walk(p, 0);
    if (hit) return hit;
  }
  return null;
}

export function parseAuto1TestDrive(raw: unknown): Auto1TestDrive | null {
  const nodes = asNodes(raw);
  if (nodes.length === 0) return null;
  const children = new Map<string, Node[]>();
  for (const n of nodes) {
    const list = children.get(n.parentId) ?? [];
    list.push(n);
    children.set(n.parentId, list);
  }
  let performed: boolean | null = null;
  const where: string[] = [];
  const checks: Auto1TestDriveCheck[] = [];
  const descendants = (id: string): Node[] => {
    const out: Node[] = [];
    const stack = [...(children.get(id) ?? [])];
    while (stack.length) {
      const n = stack.shift()!;
      out.push(n);
      stack.push(...(children.get(n.id) ?? []));
    }
    return out;
  };
  for (const n of nodes) {
    const k = stripStd(n.key);
    const perf = /^is\.td\.being\.performed\.(yes|no)$/.exec(k);
    if (perf) {
      performed = perf[1] === "yes";
      continue;
    }
    if (k === "where.test.drive.done") {
      for (const c of descendants(n.id)) where.push(stripStd(c.key));
      continue;
    }
    const check = /^(.+)\.ok$/.exec(k);
    if (!check) continue;
    const answers = descendants(n.id).map((c) => stripStd(c.key));
    let ok: boolean | null = null;
    const details: string[] = [];
    for (const a of answers) {
      if (a === `${k}.yes`) ok = ok ?? true;
      else if (a === `${k}.no`) ok = false;
      else details.push(a);
    }
    if (details.length && ok === null) ok = false;
    checks.push({ item: check[1]!, ok, details });
  }
  if (performed === null && checks.length === 0 && where.length === 0) return null;
  return { performed, where, checks };
}

export function auto1TestDriveItemText(item: string, lang?: ClientReportLang): string {
  const t = ITEM_TEXT[item];
  return t ? t[langOf(lang)] : humanize(item);
}

function whereText(key: string, lang?: ClientReportLang): string {
  const t = WHERE_TEXT[key];
  return t ? t[langOf(lang)] : humanize(key).toLowerCase();
}

function label(k: keyof typeof LABEL, lang?: ClientReportLang): string {
  return LABEL[k]![langOf(lang)];
}

export function auto1TestDriveTitle(lang?: ClientReportLang): string {
  return label("title", lang);
}

/**
 * Rindas PDF/adminam: «Testa brauciens: veikts · koplietošanas ceļš ...», «Bez piezīmēm: Spidometrs, Dzinējs, ...»,
 * katra problēma atsevišķā rindā (`alert`).
 */
export function auto1TestDriveRows(td: Auto1TestDrive, lang?: ClientReportLang): { k: string; v: string; alert?: boolean }[] {
  const rows: { k: string; v: string; alert?: boolean }[] = [];
  if (td.performed !== null || td.where.length) {
    const v = [td.performed === false ? label("no", lang) : td.performed ? label("yes", lang) : "", ...td.where.map((w) => whereText(w, lang))]
      .filter(Boolean)
      .join(" · ");
    if (v) rows.push({ k: label("performed", lang), v });
  }
  // Saraksts teikuma vidū: LV/EN/RU ar mazo burtu, DE lietvārdi paliek ar lielo.
  const lower = (x: string) => (langOf(lang) === "de" ? x : x.charAt(0).toLowerCase() + x.slice(1));
  const ok = td.checks.filter((c) => c.ok === true).map((c) => lower(auto1TestDriveItemText(c.item, lang)));
  if (ok.length) rows.push({ k: label("okList", lang), v: ok.join(", ") });
  for (const c of td.checks.filter((x) => x.ok === false)) {
    const extra = c.details.map((d) => humanize(d.replace(new RegExp(`^${c.item.replace(/\./g, "\\.")}\\.?`), "") || d)).filter(Boolean);
    rows.push({ k: auto1TestDriveItemText(c.item, lang), v: [label("problem", lang), ...extra].join(" · "), alert: true });
  }
  for (const c of td.checks.filter((x) => x.ok === null)) {
    rows.push({ k: auto1TestDriveItemText(c.item, lang), v: label("unknown", lang) });
  }
  return rows;
}
