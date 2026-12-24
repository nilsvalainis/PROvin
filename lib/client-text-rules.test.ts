import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { clientTextViolations, flattenTexts, textNumbers, type ClientTextRule } from "@/lib/client-text-rules";
import { dealerRefundEmailCopy, paymentConfirmationCopy } from "@/lib/email/client-lang-email-copy";
import { buildReportReadyPlainText, buildReportReadySubject } from "@/lib/email/report-ready-copy";
import { LOCALIZED_TEMPLATES } from "@/lib/messages/localized-templates";
import { getMessageTemplateDef, MESSAGE_TEMPLATE_DEFS } from "@/lib/messages/registry";
import { previewMessage } from "@/lib/messages/resolve-message";
import { AUCTION_ARCHIVE_EMAIL_I18N } from "@/lib/email/auction-archive-email-i18n";

const LANGS = ["lv", "en", "de", "ru"] as const;
type Lang = (typeof LANGS)[number];

/**
 * Apzinātie izņēmumi. Juridiskos tekstus šeit NElabo - tos maina tikai Nils. Ja izņēmums vairs nav vajadzīgs,
 * tests «izņēmumi joprojām ir vajadzīgi» prasa to izņemt.
 */
const RULE_EXCEPTIONS: { key: string; rule: ClientTextRule; why: string }[] = [
  { key: "footer.Footer.disclaimer", rule: "expert", why: "Juridiska atruna: atskaite NAV tehniskā ekspertīze." },
  { key: "legal.Legal.termsSections[1].body", rule: "expert", why: "Noteikumi: pakalpojums NAV ekspertīze." },
  { key: "legal.Legal.termsSections[2].body", rule: "expert", why: "Noteikumu teksts, maina tikai Nils." },
  { key: "legal.Legal.partnerTermsSections[7].body", rule: "expert", why: "Partneru noteikumi, maina tikai Nils." },
  { key: "hero.Hero.productSubheadRich", rule: "expert", why: "Publicēts produkta apraksts («sludinājuma ekspertīze»); pārrakstīšanu lemj Nils." },
  { key: "pricing.Pricing.grid[1].body", rule: "expert", why: "Publicēts produkta apraksts («Foto un apraksta ekspertīze»); pārrakstīšanu lemj Nils." },
  { key: "meta.Meta.ogDescription", rule: "expert", why: "Publicēts kopīgošanas apraksts (EN/DE/RU); pārrakstīšanu lemj Nils." },
];

/** Šabloniem - tas pats, kas `RULE_EXCEPTIONS`. */
const TEMPLATE_EXCEPTIONS: Record<string, string> = {
  "block.email_footer_plain (expert)": "Juridiska atruna: atskaite NAV tehniskā ekspertīze.",
};

const NUMBER_EXCEPTIONS: Record<string, string> = {
  "legal.Legal.termsSections[11].body": "Likuma pants: LV/DE raksta «26.¹», EN/RU - «26.1». Tas pats pants.",
};

/** Tukšs tikai dažās valodās. Visās valodās tukšs lauks nozīmē, ka to nerāda. */
const EMPTY_EXCEPTIONS: Record<string, string> = {
  "hero.Hero.h1Sludinajuma": "RU virsrakstā vārdu «sludinājuma» neliek, jo teikums ir citā secībā.",
};

function readMessages(lang: Lang): Map<string, string> {
  const dir = path.join(process.cwd(), "messages", lang);
  const out = new Map<string, string>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    for (const [k, v] of flattenTexts(JSON.parse(readFileSync(path.join(dir, file), "utf8")), file.slice(0, -5))) out.set(k, v);
  }
  return out;
}

const messages = Object.fromEntries(LANGS.map((l) => [l, readMessages(l)])) as Record<Lang, Map<string, string>>;
const messageKeys = [...new Set(LANGS.flatMap((l) => [...messages[l].keys()]))].sort();

/** E-pastu un ziņu teksti, kam ir visas valodas: LV no reģistra, pārējās no tulkojumiem. */
const templates: { key: string; byLang: Record<Lang, string> }[] = Object.entries(LOCALIZED_TEMPLATES).map(([id, tr]) => {
  const lv = getMessageTemplateDef(id);
  const text = (t: { subject?: string; body: string } | undefined) => (t ? `${t.subject ?? ""}\n${t.body}` : "");
  return { key: id, byLang: { lv: text(lv), en: text(tr.en), de: text(tr.de), ru: text(tr.ru) } };
});

const built = (key: string, fn: (l: Lang) => string) => ({
  key,
  byLang: Object.fromEntries(LANGS.map((l) => [l, fn(l)])) as Record<Lang, string>,
});
const VIN = "TESTVIN0000000001";
const AMOUNT = "24,99 €";
for (const kind of ["audits", "mini", "dealer"] as const) {
  templates.push(
    built(`report_ready.${kind}`, (lang) =>
      [buildReportReadySubject(kind, VIN, lang), buildReportReadyPlainText({ kind, vin: VIN, attachmentLines: [], lang })].join("\n"),
    ),
  );
}

const FOREIGN = ["en", "de", "ru"] as const;
const foreignOnly = (key: string, fn: (l: (typeof FOREIGN)[number]) => { subject: string; text: string }, lvId: string) =>
  built(key, (l) => {
    if (l !== "lv") return Object.values({ ...fn(l) }).join("\n");
    const lv = previewMessage(lvId, { vin: VIN, summa: AMOUNT });
    return `${lv?.subject ?? ""}\n${lv?.text ?? ""}`;
  });
templates.push(
  foreignOnly("payment_confirmation", (l) => paymentConfirmationCopy(l, { amountLine: AMOUNT, vin: VIN, invoiceUrl: "https://example.com/r" }), "email.payment_confirmation"),
  foreignOnly("dealer_refund", (l) => dealerRefundEmailCopy(l, { cancelled: false, amount: AMOUNT, vin: VIN }), "email.dealer.no_data_refunded"),
  foreignOnly("dealer_cancelled", (l) => dealerRefundEmailCopy(l, { cancelled: true, amount: AMOUNT, vin: VIN }), "email.dealer.cancelled"),
);

describe("noteikumi strādā (paraugi)", () => {
  it.each<[string, ClientTextRule[]]>([
    ["Audits \u2014 48 h", ["dash"]],
    ["2007\u20132015", ["dash"]],
    ["Mūsu eksperts pārbaudīs", ["expert"]],
    ["ein Experte prüft", ["expert"]],
    ["Čomi, sveiki!", ["slang"]],
    ["Šo auto nepirkt.", ["verdict"]],
    ["Iesakām pirkt šo auto", ["verdict"]],
    ["You should not buy this car", ["verdict"]],
    ["Dieses Auto nicht kaufen", ["verdict"]],
    ["Эту машину не покупайте", ["verdict"]],
    ["Pirkt atskaites", []],
    ["VIN check before you buy a car", []],
    ["Gala lēmumu par iegādi pieņem klients - 24-72 h.", []],
  ])("%s", (text, expected) => {
    expect(clientTextViolations(text)).toEqual(expected);
  });

  it("skaitļus salīdzina neatkarīgi no pieraksta", () => {
    expect(textNumbers("99,99 € un 12 500 km")).toEqual(textNumbers("€99.99 and 12,500 km"));
    expect(textNumbers("24 h {count}")).toEqual(["24"]);
    expect(textNumbers("48 h")).not.toEqual(textNumbers("24 h"));
  });
});

describe("messages/*", () => {
  it("visi teksti ir visās valodās", () => {
    const missing = LANGS.flatMap((l) => messageKeys.filter((k) => !messages[l].has(k)).map((k) => `${l}: ${k}`));
    expect(missing).toEqual([]);
  });

  it("tukšs tulkojums ir tikai tur, kur tukšs ir visur", () => {
    const empty = messageKeys.filter((k) => {
      const blank = LANGS.filter((l) => !(messages[l].get(k) ?? "").trim());
      return blank.length > 0 && blank.length < LANGS.length;
    });
    expect(empty).toEqual(Object.keys(EMPTY_EXCEPTIONS));
  });

  it("nav garo defižu, aizliegto vārdu un pirkšanas slēdziena", () => {
    const allowed = new Set(RULE_EXCEPTIONS.map((e) => `${e.key}|${e.rule}`));
    const bad = LANGS.flatMap((l) =>
      [...messages[l]].flatMap(([k, v]) =>
        clientTextViolations(v)
          .filter((r) => !allowed.has(`${k}|${r}`))
          .map((r) => `${l}: ${k} (${r})`),
      ),
    );
    expect(bad).toEqual([]);
  });

  it("skaitļi visās valodās sakrīt", () => {
    const bad = messageKeys.filter((k) => new Set(LANGS.map((l) => textNumbers(messages[l].get(k) ?? "").join(" "))).size > 1);
    expect(bad).toEqual(Object.keys(NUMBER_EXCEPTIONS));
  });

  it("izņēmumi joprojām ir vajadzīgi", () => {
    const stale = RULE_EXCEPTIONS.filter((e) => !LANGS.some((l) => clientTextViolations(messages[l].get(e.key) ?? "").includes(e.rule)));
    expect(stale).toEqual([]);
  });
});

describe("e-pastu un ziņu šabloni", () => {
  it("nav garo defižu, aizliegto vārdu un pirkšanas slēdziena", () => {
    const texts = [
      ...MESSAGE_TEMPLATE_DEFS.map((d) => [d.id, `${d.subject ?? ""}\n${d.body}`] as const),
      ...FOREIGN.map((l) => [`auction_archive ${l}`, [...flattenTexts(AUCTION_ARCHIVE_EMAIL_I18N[l]).values()].join("\n")] as const),
      ...templates.flatMap((t) => LANGS.map((l) => [`${t.key} ${l}`, t.byLang[l]] as const)),
    ];
    expect(texts.flatMap(([k, v]) => clientTextViolations(v).map((r) => `${k} (${r})`))).toEqual(Object.keys(TEMPLATE_EXCEPTIONS));
  });

  it("tulkojumi nav tukši un skaitļi sakrīt ar latviešu tekstu", () => {
    const bad = templates.flatMap((t) =>
      LANGS.filter((l) => !t.byLang[l].trim() || textNumbers(t.byLang[l]).join(" ") !== textNumbers(t.byLang.lv).join(" ")).map(
        (l) => `${t.key} ${l}: ${textNumbers(t.byLang[l]).join(" ")} / lv: ${textNumbers(t.byLang.lv).join(" ")}`,
      ),
    );
    expect(bad).toEqual([]);
  });
});
