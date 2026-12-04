import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MINI_TO_AUDITS_APPROVED_TEXT } from "@/lib/email/mini-to-audits-approved-text";
import { defaultEmailFooterPlain, defaultSignOffBlock } from "@/lib/messages/shared-blocks";
import { IRISS_PD_WHATSAPP_TEMPLATE, buildIrissPdClientMessage } from "@/lib/iriss-piedavajumi";
import { irissOrderRoomHitShareText } from "@/lib/iriss-order-room";
import { MESSAGE_TEMPLATE_DEFS } from "@/lib/messages/registry-data";
import { LOCALIZED_TEMPLATES } from "@/lib/messages/localized-templates";
import type { MessageTemplateDef } from "@/lib/messages/types";

const UNICODE_DASH_RE = /[\u2012\u2013\u2014\u2015\u2212]/;
const REPO_ROOT = join(import.meta.dirname, "../..");

type BrandRealm = "prov_in" | "prov_in_b2b" | "iriss";

type TemplateSlice = {
  ref: string;
  realm: BrandRealm;
  field: string;
  text: string;
  sourceFile: string;
};

type ViolationKind =
  | "cross_brand_iriss_in_provin"
  | "cross_brand_provin_in_iriss"
  | "b2b_provin_lv"
  | "b2b_personal_id"
  | "dealer_product_label"
  | "unicode_dash";

type Violation = {
  kind: ViolationKind;
  ref: string;
  detail: string;
  sourceFile: string;
  line?: number;
};

/** Zināmi izņēmumi (nav jauni pārkāpumi). */
const BRAND_RULE_ALLOWLIST: { ref: string; kind: ViolationKind; note: string }[] = [
  // IRISS sludinājuma veidne: paraksts «Dzintarzeme Auto» (Nils lēmums vēl nav galīgs).
  { ref: "iriss.listing_offer:body", kind: "cross_brand_provin_in_iriss", note: "gaida lēmumu" },
  // Rezervēts: VIN SCAN vai PROVIN produkta integrācija IRISS piedāvājumos (ja tekstā ir PROVIN ar apzinātu iemeslu).
];

/**
 * Dokumentēti atvērtie parādi (NElabo produkcijas kodu šajā PR).
 * Galvenais tests salīdzina skenera rezultātu ar šo sarakstu; jauni pārkāpumi tests salauž.
 */
export const DOCUMENTED_BRAND_VIOLATIONS: {
  priority: "P1" | "P2";
  file: string;
  line: number;
  kind: ViolationKind;
  what: string;
  ref: string;
}[] = [
  {
    priority: "P1",
    file: "lib/iriss-order-room.ts",
    line: 536,
    kind: "cross_brand_provin_in_iriss",
    what: "IRISS pasūtījumu istabas koplietošanas tekstā paraksts PROVIN.LV",
    ref: "iriss:order_room_hit_share:body",
  },
  {
    priority: "P1",
    file: "lib/messages/registry-data.ts",
    line: 38,
    kind: "b2b_provin_lv",
    what: "B2B partnera e-pasta apstiprināšanas šablona LV parauga ierakstā PROVIN.LV (B2B tikai PROVIN)",
    ref: "email.partner_verify.signup:var:lead",
  },
  {
    priority: "P1",
    file: "lib/messages/registry-data.ts",
    line: 39,
    kind: "b2b_provin_lv",
    what: "B2B partnera e-pasta maiņas šablona LV parauga ierakstā PROVIN.LV",
    ref: "email.partner_verify.change:var:lead",
  },
  {
    priority: "P1",
    file: "lib/messages/registry-data.ts",
    line: 70,
    kind: "b2b_provin_lv",
    what: "B2B paroles atjaunošanas LV parauga ierakstā PROVIN.LV",
    ref: "email.partner_password_reset:var:lead",
  },
  {
    priority: "P2",
    file: "lib/messages/registry-data.ts",
    line: 334,
    kind: "dealer_product_label",
    what: "Virsraksts «Dīlera dati nav» (produkta nosaukums: oficiālā dīlera dati)",
    ref: "email.dealer.no_data:title",
  },
  {
    priority: "P2",
    file: "lib/messages/registry-data.ts",
    line: 355,
    kind: "dealer_product_label",
    what: "Temata paraugs «Dīlera dati nav pieejami» (kanons: oficiālā dīlera dati)",
    ref: "email.dealer.no_data:var:temats",
  },
  {
    priority: "P2",
    file: "lib/messages/dealer-send-template-defs.ts",
    line: 126,
    kind: "dealer_product_label",
    what: "Temats «Dīlera dati nav pieejami» (jābūt oficiālā dīlera dati)",
    ref: "email.dealer_send.no_data:subject",
  },
  {
    priority: "P2",
    file: "lib/messages/registry-data.ts",
    line: 572,
    kind: "dealer_product_label",
    what: "WA virsraksts «Dīlera dati nav, atmaksa»",
    ref: "wa.dealer.no_data_refunded:title",
  },
  {
    priority: "P2",
    file: "lib/messages/registry-data.ts",
    line: 394,
    kind: "dealer_product_label",
    what: "Temats «oficiālie dīlera dati» (kanons: oficiālā dīlera dati)",
    ref: "email.upsell.mini_to_dealer:subject",
  },
];

for (const debt of DOCUMENTED_BRAND_VIOLATIONS) {
  it.todo(`[${debt.priority}] ${debt.file}:${debt.line} - ${debt.what}`);
}

function classifyDef(def: MessageTemplateDef): BrandRealm {
  if (def.channel === "iriss") return "iriss";
  if (def.group === "B2B partneri" || def.id.includes("partner_") || def.id.includes("b2b_")) return "prov_in_b2b";
  return "prov_in";
}

function templateSourceFile(def: MessageTemplateDef): string {
  if (def.id.startsWith("iriss.pdf.")) return "lib/messages/iriss-pdf-template-defs.ts";
  if (def.id.includes("dealer_send")) return "lib/messages/dealer-send-template-defs.ts";
  if (def.id.includes("auction_archive")) return "lib/messages/auction-archive-send-template-defs.ts";
  if (def.id.includes("audits_send")) return "lib/messages/audits-send-template-defs.ts";
  if (def.id.startsWith("block.")) return "lib/messages/shared-blocks.ts";
  return "lib/messages/registry-data.ts";
}

function slicesFromRegistry(): TemplateSlice[] {
  const out: TemplateSlice[] = [];
  for (const def of MESSAGE_TEMPLATE_DEFS) {
    const realm = classifyDef(def);
    const sourceFile = templateSourceFile(def);
    if (def.subject) {
      out.push({ ref: `${def.id}:subject`, realm, field: "subject", text: def.subject, sourceFile });
    }
    if (def.title) {
      out.push({ ref: `${def.id}:title`, realm, field: "title", text: def.title, sourceFile });
    }
    out.push({ ref: `${def.id}:body`, realm, field: "body", text: def.body, sourceFile });
    for (const v of def.vars) {
      if (!v.sample?.trim()) continue;
      out.push({
        ref: `${def.id}:var:${v.key}`,
        realm,
        field: `var:${v.key}`,
        text: v.sample,
        sourceFile,
      });
    }
  }
  return out;
}

function slicesFromLocalized(): TemplateSlice[] {
  const out: TemplateSlice[] = [];
  for (const [id, langs] of Object.entries(LOCALIZED_TEMPLATES)) {
    const realm: BrandRealm =
      id.includes("b2b_") || id.startsWith("email.partner") ? "prov_in_b2b" : "prov_in";
    for (const [lang, tpl] of Object.entries(langs)) {
      if (tpl.subject) {
        out.push({
          ref: `${id}:${lang}:subject`,
          realm,
          field: "subject",
          text: tpl.subject,
          sourceFile: "lib/messages/localized-templates.ts",
        });
      }
      out.push({
        ref: `${id}:${lang}:body`,
        realm,
        field: "body",
        text: tpl.body,
        sourceFile: "lib/messages/localized-templates.ts",
      });
    }
  }
  return out;
}

function slicesFromExtraTemplates(): TemplateSlice[] {
  const samplePd = buildIrissPdClientMessage(
    {
      vehicle: { title: "BMW 320d" } as Parameters<typeof buildIrissPdClientMessage>[0]["vehicle"],
      validUntil: "2026-12-31",
    },
    "https://www.dzintarzeme-auto.lv/p/d/demo",
  );
  const sampleShare = irissOrderRoomHitShareText({
    title: "Audi A4",
    year: "2019",
    mileageKm: 120000,
    price: 14900,
    detailUrl: "https://example.com/auto",
  } as Parameters<typeof irissOrderRoomHitShareText>[0]);

  return [
    {
      ref: "email:mini_to_audits:body",
      realm: "prov_in",
      field: "body",
      text: MINI_TO_AUDITS_APPROVED_TEXT,
      sourceFile: "lib/email/mini-to-audits-approved-text.ts",
    },
    {
      ref: "block:sign_off:inline",
      realm: "prov_in",
      field: "body",
      text: defaultSignOffBlock(),
      sourceFile: "lib/messages/shared-blocks.ts",
    },
    {
      ref: "block:email_footer:inline",
      realm: "prov_in",
      field: "body",
      text: defaultEmailFooterPlain(),
      sourceFile: "lib/messages/shared-blocks.ts",
    },
    {
      ref: "iriss:pd_client_message:subject",
      realm: "iriss",
      field: "subject",
      text: samplePd.subject,
      sourceFile: "lib/iriss-piedavajumi.ts",
    },
    {
      ref: "iriss:pd_client_message:body",
      realm: "iriss",
      field: "body",
      text: samplePd.text,
      sourceFile: "lib/iriss-piedavajumi.ts",
    },
    {
      ref: "iriss:pd_whatsapp_template:body",
      realm: "iriss",
      field: "body",
      text: IRISS_PD_WHATSAPP_TEMPLATE,
      sourceFile: "lib/iriss-piedavajumi.ts",
    },
    {
      ref: "iriss:order_room_hit_share:body",
      realm: "iriss",
      field: "body",
      text: sampleShare,
      sourceFile: "lib/iriss-order-room.ts",
    },
  ];
}

function collectTemplateSlices(): TemplateSlice[] {
  return [...slicesFromRegistry(), ...slicesFromLocalized(), ...slicesFromExtraTemplates()];
}

const IRISS_IN_PROVIN_RE = /(?:SIA\s*ĪRISS|SIA\s*IRISS|Dzintarzeme|dzintarzemeauto|\bIRISS\b)/i;
const PROVIN_IN_IRISS_RE = /\bPROVIN(?:\.LV)?\b/i;

const LV_PERSONAL_ID_RE = /\b\d{6}-\d{5}\b/;
const LV_REG_OR_PVN_RE = /\b(?:LV)?\d{11}\b/;

/** Produkta nosaukuma virsrakstos/tematā: īsā «Dīlera dati» vai «oficiālie» (nevis «oficiālā»). */
function dealerProductLabelIssues(slice: TemplateSlice): string[] {
  const dealerScope =
    /dealer|dīler/i.test(slice.ref) || /dīler/i.test(slice.text) || /Oficiāl/i.test(slice.text);
  if (!dealerScope) return [];
  if (slice.field !== "subject" && slice.field !== "title" && slice.field !== "var:temats") return [];
  const hits: string[] = [];
  if (/Dīlera dati/i.test(slice.text) && !/oficiāl/i.test(slice.text)) {
    hits.push("temats/virsraksts «Dīlera dati» bez «oficiālā dīlera dati»");
  }
  if (/oficiālie dīlera dati/i.test(slice.text)) {
    hits.push("«oficiālie dīlera dati» (kanons: oficiālā dīlera dati)");
  }
  return hits;
}

function lineHint(sourceFile: string, snippet: string): number | undefined {
  try {
    const lines = readFileSync(join(REPO_ROOT, sourceFile), "utf8").split("\n");
    const needle = snippet.trim().slice(0, 48);
    const idx = lines.findIndex((l) => l.includes(needle));
    return idx >= 0 ? idx + 1 : undefined;
  } catch {
    return undefined;
  }
}

function scanSlice(slice: TemplateSlice): Violation[] {
  const out: Violation[] = [];
  const push = (kind: ViolationKind, detail: string) => {
    out.push({
      kind,
      ref: slice.ref,
      detail,
      sourceFile: slice.sourceFile,
      line: lineHint(slice.sourceFile, slice.text.split("\n")[0] ?? slice.text),
    });
  };

  if (UNICODE_DASH_RE.test(slice.text)) {
    push("unicode_dash", "Garā Unicode defise tekstā");
  }

  if (slice.realm === "prov_in" || slice.realm === "prov_in_b2b") {
    if (IRISS_IN_PROVIN_RE.test(slice.text)) {
      push("cross_brand_iriss_in_provin", "PROVIN/B2B veidnē aizliegts IRISS/Dzintarzeme");
    }
  }

  if (slice.realm === "iriss") {
    if (PROVIN_IN_IRISS_RE.test(slice.text)) {
      push("cross_brand_provin_in_iriss", "IRISS veidnē aizliegts PROVIN (izņēmumi allowlist)");
    }
  }

  if (slice.realm === "prov_in_b2b") {
    if (/\bPROVIN\.LV\b/.test(slice.text)) {
      push("b2b_provin_lv", "B2B veidnē aizliegts zīmols PROVIN.LV");
    }
    if (LV_PERSONAL_ID_RE.test(slice.text)) {
      push("b2b_personal_id", "B2B veidnē aizliegts personas koda formāts");
    }
    if (LV_REG_OR_PVN_RE.test(slice.text)) {
      push("b2b_personal_id", "B2B veidnē aizliegts PVN/reģ. numura formāts");
    }
  }

  for (const d of dealerProductLabelIssues(slice)) {
    push("dealer_product_label", d);
  }

  return out;
}

function violationKey(v: Violation): string {
  return `${v.kind}|${v.ref}`;
}

function isAllowlisted(v: Violation): boolean {
  return BRAND_RULE_ALLOWLIST.some((a) => a.ref === v.ref && a.kind === v.kind);
}

function scanAllTemplateBrandViolations(): Violation[] {
  const all: Violation[] = [];
  for (const slice of collectTemplateSlices()) {
    for (const v of scanSlice(slice)) {
      if (!isAllowlisted(v)) all.push(v);
    }
  }
  return all;
}

function documentedKeys(): string[] {
  return DOCUMENTED_BRAND_VIOLATIONS.map((d) => `${d.kind}|${d.ref}`);
}

describe("e-pastu un ziņu veidņu zīmolu atdalīšana", () => {
  it("reģistrs aptver visus MESSAGE_TEMPLATE_DEFS kanālus", () => {
    const ids = new Set(collectTemplateSlices().map((s) => s.ref.split(":")[0]));
    for (const def of MESSAGE_TEMPLATE_DEFS) {
      expect(ids.has(def.id), def.id).toBe(true);
    }
  });

  it("allowlist: iriss.listing_offer paraksts Dzintarzeme Auto (gaida lēmumu)", () => {
    const def = MESSAGE_TEMPLATE_DEFS.find((d) => d.id === "iriss.listing_offer");
    expect(def?.body).toContain("Dzintarzeme Auto");
    expect(def?.body).not.toMatch(PROVIN_IN_IRISS_RE);
  });

  it("PROVIN klientu veidnēs nav IRISS/Dzintarzeme (uzvedība)", () => {
    const provin = collectTemplateSlices().filter((s) => s.realm === "prov_in");
    for (const slice of provin) {
      expect(slice.text, slice.ref).not.toMatch(IRISS_IN_PROVIN_RE);
    }
  });

  it("IRISS veidnēs (reģistrs + PD) nav PROVIN, izņemot dokumentētos parādus", () => {
    const iriss = collectTemplateSlices().filter((s) => s.realm === "iriss");
    const documentedProvin = new Set(
      DOCUMENTED_BRAND_VIOLATIONS.filter((d) => d.kind === "cross_brand_provin_in_iriss").map((d) => d.ref),
    );
    for (const slice of iriss) {
      if (documentedProvin.has(slice.ref)) continue;
      expect(slice.text, slice.ref).not.toMatch(PROVIN_IN_IRISS_RE);
    }
  });

  it("šablona tekstos nav garo Unicode defišu", () => {
    const withDash = collectTemplateSlices().filter((s) => UNICODE_DASH_RE.test(s.text));
    expect(withDash.map((s) => s.ref)).toEqual([]);
  });

  it("zināmi zīmolu parādi ir dokumentēti un nav jaunu", () => {
    const found = scanAllTemplateBrandViolations();
    const foundKeys = [...new Set(found.map(violationKey))].sort();
    const expected = [...new Set(documentedKeys())].sort();
    expect(foundKeys).toEqual(expected);
  });
});