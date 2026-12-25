/**
 * Tulkojumu pilnīgums (CI). Īpašnieka likums: viss, ko redz klients, ir klienta valodā (LV, EN, RU, DE).
 * 1) messages/*: mainīgie {x} un HTML tagi sakrīt visās valodās; EN/DE/RU nav latviešu teksta, EN/DE nav kirilicas.
 * 2) PDF vārdnīcas: katram ierakstam ir EN, RU un DE; precīzi termini iztulkojas arī pēc statiskā gājiena.
 * 3) Klienta ceļa kods: cieti iekodēti latviešu teksti nedrīkst pieaugt (esošie ir sarakstā ar pamatojumu).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { flattenTexts } from "@/lib/client-text-rules";
import { applyClientReportSweepTranslations } from "@/lib/client-report-dynamic-i18n";
import { htmlTextStillLatvian } from "@/lib/client-report-html-residue";
import { CLIENT_REPORT_DE, clientReportStaticKeys, translateClientReportStatic } from "@/lib/client-report-i18n";
import { clientReportLvTermKeys } from "@/lib/client-report-lv-terms-i18n";

const ROOT = process.cwd();
const FOREIGN = ["en", "de", "ru"] as const;
const LV_LETTERS = /[āčēģīķļņšūžĀČĒĢĪĶĻŅŠŪŽ]/;

function readMessages(lang: string): Map<string, string> {
  const dir = path.join(ROOT, "messages", lang);
  const out = new Map<string, string>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    for (const [k, v] of flattenTexts(JSON.parse(readFileSync(path.join(dir, file), "utf8")), file.slice(0, -5))) out.set(k, v);
  }
  return out;
}
const lv = readMessages("lv");
const foreign = Object.fromEntries(FOREIGN.map((l) => [l, readMessages(l)])) as Record<(typeof FOREIGN)[number], Map<string, string>>;

/** Mainīgo nosaukumi un ICU argumenti: `{count}`, `{count, plural, ...}`; `{# ...}` un plural zari neskaitās. */
function argNames(text: string): string[] {
  return [...new Set([...text.matchAll(/\{\s*([A-Za-z_][\w]*)\s*(?=[,}])/g)].map((m) => m[1]!))].sort();
}
function tagNames(text: string): string[] {
  return [...text.matchAll(/<\/?([A-Za-z][\w-]*)/g)].map((m) => m[1]!).sort();
}

/** Apzināti latviski citās valodās (vietvārds, YouTube video virsraksts u.c.). */
const LV_TEXT_EXCEPTIONS: Record<string, string> = {
  "iriss.Iriss.videoTitle": "Latviešu video, kas iegults lapā; virsraksts ir paša video nosaukums.",
  "order.Order.operatorNote": "Piezīme operatoram (admin pasūtījuma forma), nevis klientam.",
};

describe("messages: mainīgie un HTML", () => {
  it("mainīgie {x} un ICU argumenti sakrīt ar LV", () => {
    const bad: string[] = [];
    for (const l of FOREIGN) for (const [k, v] of lv) {
      const t = foreign[l].get(k);
      if (t != null && argNames(v).join() !== argNames(t).join()) bad.push(`${l}: ${k}: ${argNames(v)} / ${argNames(t)}`);
    }
    expect(bad).toEqual([]);
  });

  it("HTML tagi sakrīt ar LV", () => {
    const bad: string[] = [];
    for (const l of FOREIGN) for (const [k, v] of lv) {
      const t = foreign[l].get(k);
      if (t != null && tagNames(v).join() !== tagNames(t).join()) bad.push(`${l}: ${k}`);
    }
    expect(bad).toEqual([]);
  });
});

describe("messages: valoda", () => {
  it("EN, DE un RU tekstos nav latviešu burtu", () => {
    const bad = FOREIGN.flatMap((l) =>
      [...foreign[l]].filter(([k, v]) => LV_LETTERS.test(v) && !LV_TEXT_EXCEPTIONS[k]).map(([k, v]) => `${l}: ${k}: ${v.slice(0, 60)}`),
    );
    expect(bad).toEqual([]);
  });

  it("EN un DE tekstos nav kirilicas", () => {
    const bad = (["en", "de"] as const).flatMap((l) => [...foreign[l]].filter(([, v]) => /[\u0400-\u04FF]/.test(v)).map(([k]) => `${l}: ${k}`));
    expect(bad).toEqual([]);
  });

  it("latviešu izņēmumi joprojām ir vajadzīgi", () => {
    const stale = Object.keys(LV_TEXT_EXCEPTIONS).filter((k) => !FOREIGN.some((l) => LV_LETTERS.test(foreign[l].get(k) ?? "")));
    expect(stale).toEqual([]);
  });

  it("RU nav angļu vārdu ar vienu izņēmumu - zīmoli un tehniskie lauki", () => {
    const allowed = /PROVIN|VIN|WhatsApp|Google|TikTok|Instagram|Facebook|YouTube|IRISS|Business|SIA|PDF|CSDD|AutoDNA|carVertical|SMS|Stripe|Excel|CSV|cookie|E-mail|Ford|BMW|Galaxy|example|http|NEXT_PUBLIC|ss\.lv|mobile\.de|\.lv|Dealer/i;
    const bad = [...foreign.ru]
      .filter(([k, v]) => !/^(legal|faq)\./.test(k) && !/plural/.test(v) && !/^partner\.Partner\.demo/.test(k))
      .filter(([, v]) => /(?<![\w.])[A-Za-z]{4,}(?![\w.])/.test(v.replace(/\{[^}]*\}|<[^>]+>/g, " ")) && !allowed.test(v))
      .map(([k, v]) => `${k}: ${v.slice(0, 60)}`);
    expect(bad).toEqual([]);
  });
});

describe("PDF vārdnīcas", () => {
  it("katrai statiskajai atslēgai ir EN, RU un DE tulkojums", () => {
    const missing: string[] = [];
    for (const k of clientReportStaticKeys()) {
      if (!/\p{L}/u.test(k) || k === "APPROVED BY IRISS") continue;
      for (const l of FOREIGN) if (translateClientReportStatic(k, l) === k) missing.push(`${l}: ${k.slice(0, 80)}`);
    }
    expect(missing).toEqual([]);
  });

  it("DE vārdnīcā nav lieku atslēgu, kam nav LV pāra", () => {
    const keys = new Set(clientReportStaticKeys());
    expect(Object.keys(CLIENT_REPORT_DE).filter((k) => !keys.has(k))).toEqual([]);
  });

  it("precīzie termini iztulkojas visā cauruļvadā (statiskie vārdi tos nesabojā)", () => {
    const bad: string[] = [];
    for (const l of FOREIGN) for (const k of clientReportLvTermKeys()) {
      const esc = k.replace(/&/g, "&amp;");
      const out = applyClientReportSweepTranslations(`<html lang="lv"><body><p>${esc}</p></body></html>`, l).match(/<p>([\s\S]*)<\/p>/)![1]!;
      if (out === esc || htmlTextStillLatvian(out)) bad.push(`${l}: ${k} -> ${out}`);
    }
    expect(bad).toEqual([]);
  });
});

/**
 * Klienta ceļa kods: rindas ar latviešu burtiem ārpus komentāriem. Esošie skaitļi ir fiksēti; jauns fails vai
 * lielāks skaits = jauns cieti iekodēts teksts (lieto `messages/*` vai valodu tabulu).
 */
const CLIENT_DIRS = ["components", "app/[locale]", "app/api", "app/apmaksa", "app/b", "app/klienta-atskaite", "hooks"];
const SKIP = /(\.test\.|\.fixture|\/admin\/|components\/admin|components\/iriss|components\/b2b-demo|app\/api\/(admin|b2b-demo|iriss|iriss-offer-link|iriss-piedavajums|cron|webhooks|csp-report|ctr|ecsdd|ai|ltab|traficom|autodna|carfax|carvertical)\b|\/dev\/)/;
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(n)) out.push(p);
  }
  return out;
}
function hardcodedLines(file: string): number {
  let inBlock = false;
  let n = 0;
  for (const raw of readFileSync(file, "utf8").split("\n")) {
    let line = raw;
    if (inBlock) {
      if (line.includes("*/")) { inBlock = false; line = line.slice(line.indexOf("*/") + 2); } else continue;
    }
    line = line.replace(/\/\*.*?\*\//g, "").replace(/\{\/\*.*?\*\/\}/g, "");
    if (line.includes("/*")) { inBlock = true; line = line.slice(0, line.indexOf("/*")); }
    line = line.replace(/(^|\s)\/\/.*$/, "");
    if (/^\s*\*/.test(line)) continue;
    if (/console\.(warn|error|log|info)\(/.test(line)) continue;
    if (LV_LETTERS.test(line)) n++;
  }
  return n;
}
const HARDCODED_LV_BASELINE: Record<string, number> = {
  "components/HeaderClient.tsx": 1, // valodas nosaukums «Latviešu» (pašnosaukums)
  "components/LegalReveal.tsx": 1, // ?
  "components/b2b/B2bPartnerPricingCard.tsx": 2, // ?
  "components/business-link/BusinessLinkForm.tsx": 29, // TODO klienta valoda
  "components/business-link/BusinessPartnerLinkPage.tsx": 34, // TODO klienta valoda
  "components/shared/SharedOrderCriteriaForm.tsx": 31, // tikai B2B demo admina forma
  "app/[locale]/blogs/[slug]/page.tsx": 1, // ?
  "app/[locale]/pasutit/page.tsx": 1, // ?
  "app/api/atskaite/[token]/route.ts": 1, // TODO klienta valoda
  "app/api/blog-views/route.ts": 1, // GET kļūda izstrādātājam
  "app/api/checkout/route.ts": 1, // GET kļūda izstrādātājam
  "app/api/checkout/test-pricing/route.ts": 8, // testa cenu lapa (nav publiska)
  "app/api/listing-peek/route.ts": 2, // žurnāls serverim
  "app/api/operator-order/route.ts": 6, // operatora forma, nevis klients
  "app/api/sample-report-click/route.ts": 1, // GET kļūda izstrādātājam
  "app/apmaksa/[token]/route.ts": 3, // TODO klienta valoda
  "app/b/slegta/page.tsx": 2, // TODO klienta valoda
};

describe("klienta ceļa kods", () => {
  const found: Record<string, number> = {};
  for (const d of CLIENT_DIRS) {
    if (!statSync(path.join(ROOT, d), { throwIfNoEntry: false } as never)) continue;
    for (const f of walk(path.join(ROOT, d))) {
      const rel = path.relative(ROOT, f);
      if (SKIP.test("/" + rel)) continue;
      const n = hardcodedLines(f);
      if (n > 0) found[rel] = n;
    }
  }
  it("jauni cieti latviešu teksti klienta komponentēs un API nav pieļauti", () => {
    const grew = Object.entries(found).filter(([f, n]) => n > (HARDCODED_LV_BASELINE[f] ?? 0)).map(([f, n]) => `${f}: ${n} (bija ${HARDCODED_LV_BASELINE[f] ?? 0})`);
    expect(grew).toEqual([]);
  });
  it("saraksts nesatur izlabotus failus", () => {
    const stale = Object.entries(HARDCODED_LV_BASELINE).filter(([f, n]) => (found[f] ?? 0) < n).map(([f]) => f);
    expect(stale).toEqual([]);
  });
  if (process.env.PRINT_LV_BASELINE) it("izdrukā sarakstu", () => { console.log(JSON.stringify(found, null, 1)); });
});
