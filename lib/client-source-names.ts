/**
 * Klienta PDF / e-pastu avotu nosaukumi (Nils 04.12: «precīzus avotus un saites mēs nekad neatklājam - šim bija jābūt
 * Zviedrijas reģistram»). Viens kartējums: iekšējais avota id -> klientam rādāmais nosaukums LV/EN/RU/DE.
 *
 * Starpnieku / datu agregatoru vietņu nosaukumi un saites (car.info, mnt.ee, lkf.ee, finnik, tjekbil, nummerplade,
 * auchistory, bid.cars, stat.vin, autoistorija.lt, checkcar.vin, kfzgutachten.at, speckr, thecarapi u.c.) klientam netiek rādīti -
 * tikai vispārīgs datu tips / valsts. Admin skatā oriģinālie nosaukumi paliek.
 *
 * Paliek ar nosaukumu / logo (apstiprināts): autoDNA, carVertical, CARFAX, CSDD, LTAB, oficiālā dīlera dati
 * (ražotāja logo), Traficom (Somijas valsts iestāde), RDW, Regitra, Car-Pass. Izsoļu portālu nosaukumi (Openlane, Autobid, AUTO1 ...)
 * paliek izsoles kartītē (apstiprināts maketā 6a).
 */
import type { ClientReportLang } from "@/lib/client-report-i18n";

type Names = Record<ClientReportLang, string>;
const n = (lv: string, en: string, ru: string, de: string): Names => ({ lv, en, ru, de });

/** Avota id -> klienta nosaukums (kartīte 1. lapā, virsraksti). */
export const CLIENT_SOURCE_NAMES: Record<string, Names> = {
  mnt_ee: n("Igaunijas reģistrs", "Estonian register", "Реестр Эстонии", "Estnisches Register"),
  lkf_ee: n("Igaunijas OCTA", "Estonian MTPL", "ОСАГО Эстонии", "Estnische OCTA"),
  tjekbil: n("Dānijas reģistrs", "Danish register", "Реестр Дании", "Dänisches Register"),
  finnik: n("Nīderlandes reģistrs", "Dutch register", "Реестр Нидерландов", "Niederländisches Register"),
  carinfo: n("Valsts reģistri", "National registers", "Государственные реестры", "Nationale Register"),
  kfz_at: n("Austrijas apskašu dati", "Austrian inspection data", "Данные техосмотров Австрии", "Österreichische Prüfdaten"),
  speckr: n("Specializētie dati", "Specialist data", "Специализированные данные", "Spezialdaten"),
  nummerplade: n("Dānijas reģistrs", "Danish register", "Реестр Дании", "Dänisches Register"),
  auctions_archive: n("Izsoļu arhīvs", "Auction archive", "Архив аукционов", "Auktionsarchiv"),
  history_db: n("Vēstures datubāze", "History database", "База данных истории", "Historiendatenbank"),
  sweden_registry: n("Zviedrijas reģistrs", "Swedish register", "Реестр Швеции", "Schwedisches Register"),
};

/** Bloka etiķete (SOURCE_BLOCK_LABELS vērtība) -> avota id kartējumam. */
export function clientSourceIdFromLabel(label: string): keyof typeof CLIENT_SOURCE_NAMES | null {
  const l = label.toLowerCase();
  if (/mnt\.ee/.test(l)) return "mnt_ee";
  if (/lkf\.ee/.test(l)) return "lkf_ee";
  if (/kfzgutachten/.test(l)) return "kfz_at";
  return null;
}

export function clientSourceName(id: keyof typeof CLIENT_SOURCE_NAMES, lang: ClientReportLang): string {
  return CLIENT_SOURCE_NAMES[id]![lang] ?? CLIENT_SOURCE_NAMES[id]!.lv;
}

/**
 * Pirmais līmenis: saliktie nosaukumi, kas ir tikai LV apvalks (virsraksti, kājenes) - tiek aizstāti ar LV tekstu,
 * ko vēlāk tulko statiskā vārdnīca.
 */
const COMPOSITE: Array<[RegExp, string]> = [
  [/MNT\.EE\s*-\s*Igaunijas reģistrs/gi, "Igaunijas reģistrs"],
  [/LKF\.EE\s*-\s*Igaunijas OCTA/gi, "Igaunijas OCTA"],
  [/MNT\.EE\s+IGAUNIJA/gi, "IGAUNIJA"],
  [/LKF\.EE\s+OCTA/gi, "OCTA"],
  [/\s*\(car\.info\s+aprēķins\b/gi, " (aprēķins"],
  [/\s*\((?:car\.info|finnik|speckr|tjekbil|nummerplade(?:\.net)?|lkf\.ee|mnt\.ee|kfzgutachten\.at|auchistory(?:\.com)?|bid\.cars|stat\.vin|autoistorija\.lt|checkcar\.vin)\)/gi, ""],
  [/\s*\/\s*mnt\.ee\b/gi, ""],
  [/\s*\((?:mnt\.ee|lkf\.ee)[^)]*\)/gi, ""],
  [/\s*·\s*§57a apskates \(kfzgutachten\.at\)/gi, " · §57a apskates"],
];

/** Otrais līmenis: atlikušie vārdi / domēni -> vispārīgs apzīmējums atskaites valodā. */
const BARE: Array<[RegExp, Names]> = [
  [/\bmnt\.ee\b/gi, CLIENT_SOURCE_NAMES.mnt_ee!],
  [/\blkf\.ee\b/gi, CLIENT_SOURCE_NAMES.lkf_ee!],
  [/\bkfzgutachten(?:\.at)?\b/gi, CLIENT_SOURCE_NAMES.kfz_at!],
  [/\b(?:car\.info|carinfo)\b/gi, CLIENT_SOURCE_NAMES.carinfo!],
  [/\bbiluppgifter(?:\.se)?\b/gi, CLIENT_SOURCE_NAMES.sweden_registry!],
  [/\bfinnik(?:\.nl)?\b/gi, CLIENT_SOURCE_NAMES.finnik!],
  [/\btjekbil(?:\.dk)?\b/gi, CLIENT_SOURCE_NAMES.tjekbil!],
  [/\bnummerplade(?:\.net)?\b/gi, CLIENT_SOURCE_NAMES.nummerplade!],
  [/\bspeckr(?:\.com)?\b/gi, CLIENT_SOURCE_NAMES.speckr!],
  [/\bauchistory(?:\.com)?\b/gi, CLIENT_SOURCE_NAMES.auctions_archive!],
  [/\bbid\.cars\b/gi, CLIENT_SOURCE_NAMES.auctions_archive!],
  [/\bstat\.vin\b/gi, CLIENT_SOURCE_NAMES.auctions_archive!],
  [/\bcheckcar(?:\.vin)?\b/gi, CLIENT_SOURCE_NAMES.auctions_archive!],
  [/\bautoistorija(?:\.lt)?\b/gi, CLIENT_SOURCE_NAMES.history_db!],
];

/** Saites uz starpnieku vietnēm: `<a ...>teksts</a>` -> `teksts` (klientam saites netiek rādītas). */
const INTERMEDIARY_HOST =
  /(?:car\.info|biluppgifter|nummerplade|tjekbil|finnik|auchistory|bid\.cars|stat\.vin|autoistorija|checkcar|kfzgutachten|mnt\.ee|lkf\.ee|eteenindus|speckr|thecarapi)/i;

function sweepText(text: string, lang: ClientReportLang): string {
  let out = text;
  for (const [re, to] of COMPOSITE) out = out.replace(re, to);
  for (const [re, names] of BARE) out = out.replace(re, names[lang]);
  return out;
}

/** Tags: noņem starpnieku atribūtus (href / title / aria-label ar domēnu). */
function sweepTag(tag: string, lang: ClientReportLang): string {
  return tag.replace(/\s(aria-label|title|alt)="([^"]*)"/gi, (_, a: string, v: string) => ` ${a}="${sweepText(v, lang)}"`);
}

/**
 * Gatavā klienta HTML (pirms statiskā tulkojuma): starpnieku nosaukumi teksta mezglos un atribūtos -> vispārīgs apzīmējums,
 * saites uz starpnieku vietnēm - tikai teksts. `<script>` / `<style>` netiek aiztikti.
 */
export function sweepClientSourceNames(html: string, lang: ClientReportLang = "lv"): string {
  if (!/car\.info|carinfo|mnt\.ee|lkf\.ee|finnik|tjekbil|nummerplade|speckr|kfzgutachten|auchistory|bid\.cars|stat\.vin|autoistorija|checkcar|biluppgifter/i.test(html)) {
    return html;
  }
  const noLinks = html.replace(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (all, href: string, inner: string) =>
    INTERMEDIARY_HOST.test(href) ? inner : all,
  );
  const parts = noLinks.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<[^>]*>)/gi);
  return parts
    .map((p, i) => {
      if (i % 2 === 0) return sweepText(p, lang);
      if (/^<(?:script|style)\b/i.test(p)) return p;
      return sweepTag(p, lang);
    })
    .join("");
}
