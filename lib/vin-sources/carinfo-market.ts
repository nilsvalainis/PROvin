/**
 * car.info tirgus (valsts) - 03.12.2026 (Saab YS3…, HR5656).
 *
 * car.info nav tikai Zviedrijas reģistrs: tam ir Zviedrijas, Norvēģijas, Dānijas (beta) un Somijas
 * tirgi. Katras lapas galvenē ir tirgus izvēlne «Marked / Sverige / Norway / Danmark», tāpēc vārds
 * «Sverige» lapā NAV pierādījums, ka auto bijis Zviedrijā. Agrāk parseris to tā uztvēra, un Dānijas
 * auto nobraukuma rindas ieguva valsti «Zviedrija» (PDF karogs, valstu josla, «bijis Zviedrijā»).
 *
 * Tirgu nosaka TIKAI pēc stingrām pazīmēm (lapas adrese, iestādes nosaukums, galvenes numura zīme).
 * Ja pazīmes nav vai tās ir pretrunīgas - "" (nezināms), nevis Zviedrija.
 */

type MarketRule = { country: string; re: RegExp };

/** Stingras pazīmes: lapas adrese / lokāle, valsts iestāde, «Car.info Danmark» u.c. */
const MARKET_RULES: MarketRule[] = [
  {
    country: "Zviedrija",
    re: /transportstyrelsen|car\.info\s+sweden|car\.info\s+sverige|\/(?:sv|en)-se\/|\/vin\/S\/|\b(?:EN|SV)\s*\/\s*SE\b/i,
  },
  {
    country: "Dānija",
    re: /motorstyrelsen|færdselsstyrelsen|car\.info\s+danmark|car\.info\s+denmark|\/(?:da|en)-dk\/|\/vin\/DK\/|\b(?:EN|DA)\s*\/\s*DK\b/i,
  },
  {
    country: "Norvēģija",
    re: /statens vegvesen|car\.info\s+norge|car\.info\s+norway|\/(?:nb|no|en)-no\/|\/vin\/N\/|\b(?:EN|NO|NB)\s*\/\s*NO\b/i,
  },
  {
    country: "Somija",
    re: /traficom|car\.info\s+suomi|car\.info\s+finland|\/(?:fi|en)-fi\/|\/vin\/FIN\/|\b(?:EN|FI)\s*\/\s*FI\b/i,
  },
];

/**
 * Vājā pazīme - tikai ja stingro nav: lapas galvene «DK XX12345» atsevišķā rindā. Zviedrijas lapā
 * eksportētam auto tāda pati rinda ir «pēdējais zināmais numurs», tāpēc tā nekad nepārspēj stingrās.
 */
const PLATE_HEADER_RULES: MarketRule[] = [
  { country: "Dānija", re: /^\s*DK\s+[A-Z]{2}\s?\d{5}\s*$/m },
  { country: "Zviedrija", re: /^\s*S\s+[A-Z]{3}\s?\d{2}[A-Z0-9]\s*$/m },
];

function single(rules: MarketRule[], t: string): { hits: number; country: string } {
  const hits = [...new Set(rules.filter((r) => r.re.test(t)).map((r) => r.country))];
  return { hits: hits.length, country: hits.length === 1 ? hits[0]! : "" };
}

/** car.info lapas tirgus pēc stingrām pazīmēm; "" = nav zināms vai pretrunīgi. */
export function inferCarinfoMarketCountry(text: string): string {
  const t = (text ?? "").replace(/\u00a0/g, " ");
  if (!t.trim()) return "";
  const strong = single(MARKET_RULES, t);
  if (strong.hits > 0) return strong.country;
  return single(PLATE_HEADER_RULES, t).country;
}

type CarinfoBlockLike = {
  rawUnprocessedData?: string;
  mileage?: Array<{ country?: string }>;
  timeline?: Array<{ country?: string }>;
};

/**
 * Bloka tirgus valsts. Vispirms lapas teksts (RAW); ja tā nav - rindu valsts, ja visas vienādas.
 * "" = nav zināms.
 */
export function carinfoBlockMarketCountry(block: CarinfoBlockLike | null | undefined): string {
  if (!block) return "";
  const fromRaw = inferCarinfoMarketCountry(block.rawUnprocessedData ?? "");
  if (fromRaw) return fromRaw;
  const countries = new Set(
    [...(block.mileage ?? []), ...(block.timeline ?? [])]
      .map((r) => (r.country ?? "").trim())
      .filter(Boolean),
  );
  return countries.size === 1 ? [...countries][0]! : "";
}

/** car.info tirgus nav Zviedrija (zināms citas valsts tirgus). */
export function carinfoMarketIsNotSweden(block: CarinfoBlockLike | null | undefined): boolean {
  const m = carinfoBlockMarketCountry(block);
  return Boolean(m) && m !== "Zviedrija";
}

/**
 * Saglabāto datu labojums (agrākā parsera kļūda): ja lapas RAW pierāda citas valsts tirgu,
 * rindu valsts «Zviedrija» kļūst par šo valsti. Rindas ar citu valsti netiek mainītas.
 */
export function repairCarinfoBlockCountries<
  T extends {
    rawUnprocessedData?: string;
    statusRecords?: string;
    mileage: Array<{ country: string }>;
    timeline: Array<{ country: string }>;
  },
>(block: T): T {
  const market = inferCarinfoMarketCountry(block.rawUnprocessedData ?? "");
  if (!market || market === "Zviedrija") return block;
  const fix = <R extends { country: string }>(rows: R[]): R[] =>
    rows.map((r) => ((r.country ?? "").trim() === "Zviedrija" ? { ...r, country: market } : r));
  const status = block.statusRecords ?? "";
  return {
    ...block,
    mileage: fix(block.mileage),
    timeline: fix(block.timeline),
    ...(status ? { statusRecords: status.replace(/Iekšzemes \(Zviedrija\)/g, `Iekšzemes (${market})`) } : {}),
  };
}

const COUNTRY_REGISTRY_TITLE: Record<string, string> = {
  Dānija: "DĀNIJAS REĢISTRI",
  Norvēģija: "NORVĒĢIJAS REĢISTRI",
  Somija: "SOMIJAS REĢISTRI",
};

/**
 * Klientam redzamais car.info bloka nosaukums. Zviedrijas vai nezināms tirgus - "" (paliek
 * noklusētais «ZVIEDRIJAS REĢISTRI»). Citam tirgum, piem. «DĀNIJAS REĢISTRI (car.info)».
 */
export function carinfoDisplayTitleForMarket(market: string): string {
  const base = COUNTRY_REGISTRY_TITLE[market];
  return base ? `${base} (car.info)` : "";
}
