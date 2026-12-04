/**
 * Kanoniskās faktu lapas aprīkojuma daļa (Nils 04.12, A8).
 *
 * FLASH MAX noslēguma pārbaude teica «faktos nav elektriskās stikla lūkas», kaut lūka bija sludinājumā un dīlera
 * komplektācijā: faktu lapā aprīkojuma nebija vispār. Šeit - aprīkojums no VISIEM avotiem vienā vietā:
 * dīlera / rūpnīcas komplektācija (bez «Without / Bez / Nav» rindām un tehniskajiem kodiem), OneAuto build sheet,
 * CarVertical funkciju saraksts, izsoļu ieraksti (TheCarApi), sludinājuma teksts un aizpildītie komentāru lauki.
 * Tīrs modulis (bez server-only), tas pats PDF loģikas klasifikators (`classifyEquipmentItem`).
 */

import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { parseCarverticalFunctionList } from "@/lib/factory-equipment-paste-parse";
import { getAutoRecordsOutvinBundle } from "@/lib/outvin-admin-sync";
import {
  classifyEquipmentItem,
  dealerEquipmentItemsFromLines,
  equipmentBrandOf,
  equipmentDisplayName,
  type EquipmentFeatureId,
} from "@/lib/pdf-equipment-groups";

export const EQUIPMENT_FACTS_SHEET_TITLE =
  "Aprīkojums datos (visi avoti; «Without / Bez / Nav» rindas izslēgtas - pozīcija šeit IR pamatota, to nesauc par nepamatotu):";

/** Svarīgo opciju nosaukumi faktu lapā (LV). */
const FEATURE_LV: Record<EquipmentFeatureId, string> = {
  sport: "sporta pakete",
  roof: "jumta / panorāmas lūka",
  lights: "LED / Matrix / ksenona lukturi",
  cruise: "adaptīvā kruīza kontrole",
  hud: "Head-Up displejs",
  audio: "premium audio",
  camera360: "360° kameras",
  assist: "joslu / aklās zonas asistenti",
  suspension: "pneimatiskā / adaptīvā piekare",
  awd: "pilnpiedziņa",
  tow: "piekabes āķis",
  seatsPremium: "ventilējami / masāžas sēdekļi",
  powerDoors: "elektriskas bīdāmās durvis",
  navigation: "navigācija",
  leather: "ādas salons",
  climate: "klimata kontrole",
  camera: "atpakaļskata kamera",
  parking: "parkošanās sensori",
  gearbox: "automātiskā pārnesumkārba",
  keyless: "bezatslēgas piekļuve",
  seatHeat: "apsildāmi sēdekļi",
  alloys: "vieglmetāla diski",
  cruiseBasic: "kruīza kontrole",
} as Record<EquipmentFeatureId, string>;

type Hit = { feature: EquipmentFeatureId | null; name: string; source: string };

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function plain(text: string): string {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

/** Viena pozīcija -> klasificēta (null - negatīva / tehniska / tukša). */
function classify(code: string, description: string, makeModel: string): { feature: EquipmentFeatureId | null; name: string } | null {
  const brand = equipmentBrandOf(makeModel);
  for (const item of dealerEquipmentItemsFromLines([{ code, description }])) {
    const c = classifyEquipmentItem(item, brand);
    if (c.negative || c.tech) return null;
    const name = equipmentDisplayName(c);
    if (!name) return null;
    return { feature: c.feature, name };
  }
  return null;
}

/**
 * Sludinājumu / komentāru valoda (LV / DE / RU / EN īsās formas), ko dīlera kodu klasifikators nepazīst
 * («navigācija», «ādas salons», «kamera»). Tikai kā rezerve, ja klasifikators opciju neatrada.
 */
const TEXT_FEATURE_RES: readonly [EquipmentFeatureId, RegExp][] = [
  ["navigation", /navigācij|\bnavi\b|навигац|navigation/iu],
  ["leather", /ādas (?:salons|sēdekļi|apdare)|\bleder|кожан\p{L}* салон|leather (?:seats|interior)/iu],
  ["camera360", /360\s*°?\s*(?:kamer|camera)/iu],
  ["camera", /atpakaļ\p{L}* kamer|rückfahrkamera|камера заднего|rear camera|reversing camera/iu],
  ["parking", /parkošanās sensor|parkēšanās sensor|park(?:ing)? sensor|парктроник|einparkhilfe|\bPDC\b/iu],
  ["cruise", /adaptīv\p{L}* kruīz|\bACC\b|distronic|adaptive cruise/iu],
  ["cruiseBasic", /kruīz|tempomat|круиз|cruise control/iu],
  ["seatHeat", /apsild\p{L}* sēdek|sēdekļu apsild|sitzheizung|подогрев сиден|heated seats/iu],
  ["tow", /piekabes (?:āķ|sakab)|anhängerkupplung|фаркоп|tow ?bar|tow hitch/iu],
  ["hud", /head[- ]?up/iu],
  ["climate", /klimata kontrol|klimatronik|climatronic|климат-контрол/iu],
  ["keyless", /keyless|bezatslēg/iu],
  ["lights", /matrix|ksenon|xenon|led (?:lukt|priekš|lamp)/iu],
  ["suspension", /pneimopiekar|pneimatisk\p{L}* piekar|air suspension|airmatic|luftfeder/iu],
  ["awd", /pilnpiedziņ|4x4|quattro|xdrive|4motion|4matic/iu],
];

function textFeatureFallback(part: string): EquipmentFeatureId | null {
  return TEXT_FEATURE_RES.find(([, re]) => re.test(part))?.[0] ?? null;
}

/** Teksta rindas (sludinājums, komentāri, izsoles lauki) -> tikai svarīgās opcijas (bez trokšņa). */
function featureHitsFromText(text: string, source: string, makeModel: string): Hit[] {
  const out: Hit[] = [];
  const parts = plain(text)
    .split(/\n|[;•·,]|(?<=[.!?])\s+/u)
    .map((p) => p.replace(/^[^:]{1,30}:\s*/, "").trim())
    .filter((p) => p.length >= 3 && p.length <= 160);
  for (const p of parts) {
    // Noliegums («nav lūkas», «bez navigācijas», «without …») nav aprīkojums.
    if (/(?:^|\s)(?:nav|bez|without|ohne|без)\s/iu.test(` ${p} `)) continue;
    // Nosacījums («ja auto ir pneimopiekare») nav apgalvojums, ka aprīkojums ir.
    if (/(?:^|\s)(?:ja|if|wenn|если)\s/iu.test(` ${p} `)) continue;
    const c = classify("", p, makeModel);
    const feature = c?.feature ?? (c ? textFeatureFallback(p) : null);
    if (feature) out.push({ feature, name: c?.name ?? p, source });
  }
  return out;
}

/** TheCarApi izsoļu ierakstu aprīkojuma lauki (equipment / options / features / equipment_groups). */
const AUCTION_EQUIPMENT_KEY_RE = /equipment|option|features|ausstattung/i;

function dealerEquipmentLines(blocks: WorkspaceSourceBlocks, vin: string): { code: string; description: string }[] {
  const out: { code: string; description: string }[] = [];
  const seen = new Set<string>();
  const push = (code: unknown, description: unknown) => {
    const c = str(code);
    const d = str(description);
    if (!c && !d) return;
    const key = `${c.toUpperCase()}|${d.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ code: c, description: d });
  };
  const ar = blocks.auto_records;
  for (const l of ar.outvinReport?.equipment ?? []) push(l.code, l.description);
  try {
    for (const l of getAutoRecordsOutvinBundle(ar, vin).equipment ?? []) push(l.code, l.description);
  } catch {
    /* bojāts Outvin ieraksts - pietiek ar atskaiti */
  }
  // OneAuto OE build sheet (ja ingest to vēl nav ielicis komplektācijā).
  const options = (ar as unknown as {
    oneautoIngest?: { results?: { oe_build_sheet?: { payload?: { result?: { options?: unknown[] } } } } };
  }).oneautoIngest?.results?.oe_build_sheet?.payload?.result?.options;
  for (const o of Array.isArray(options) ? options : []) {
    const r = (o ?? {}) as Record<string, unknown>;
    push(r.factory_code ?? r.code ?? "", r.factory_desc ?? r.description ?? "");
  }
  return out;
}

export type CanonicalEquipmentFacts = {
  /** Svarīgās opcijas ar avotiem. */
  features: { label: string; sources: string[] }[];
  /** Dīlera / rūpnīcas komplektācijas pozīcijas (bez negatīvajām / tehniskajām). */
  dealerItems: string[];
  /** Citi avoti: avots -> pozīcijas. */
  otherItems: { source: string; items: string[] }[];
};

/** Aprīkojuma fakti no visiem avotiem. Kļūda vienā avotā neaptur pārējos. */
export function collectCanonicalEquipmentFacts(
  sourceBlocks: WorkspaceSourceBlocks | null | undefined,
  opts: { vin?: string | null; commentFields?: readonly { label: string; text: string }[] } = {},
): CanonicalEquipmentFacts {
  const blocks = mergeSourceBlocksWithDefaults(sourceBlocks ?? {});
  const makeModel = str(blocks.csdd.makeModel) || str(blocks.auto_records.outvinReport?.vehicleInfo?.model);
  const hits: Hit[] = [];
  const dealerItems: string[] = [];
  const other = new Map<string, string[]>();
  const safe = (f: () => void) => {
    try {
      f();
    } catch {
      /* viens avots ar dīvainiem datiem neaptur pārējos */
    }
  };

  safe(() => {
    for (const l of dealerEquipmentLines(blocks, str(opts.vin))) {
      const c = classify(l.code, l.description, makeModel);
      if (!c) continue;
      if (!dealerItems.includes(c.name)) dealerItems.push(c.name);
      hits.push({ ...c, source: "dīlera komplektācija" });
    }
  });

  safe(() => {
    const b = blocks.carvertical as unknown as Record<string, unknown>;
    const cv = [b.aiContextRaw, b.geminiContextRaw, b.mileagePasteRaw].map(str).filter(Boolean).join("\n");
    if (!cv) return;
    const items: string[] = [];
    for (const l of parseCarverticalFunctionList(cv)) {
      const c = classify(l.code, l.description, makeModel);
      if (!c) continue;
      if (!items.includes(c.name)) items.push(c.name);
      hits.push({ ...c, source: "CarVertical" });
    }
    if (items.length) other.set("CarVertical", items);
  });

  safe(() => {
    const items: string[] = [];
    for (const r of blocks.cc_vin.thecarapiRecords ?? []) {
      for (const f of r.fields ?? []) {
        if (!AUCTION_EQUIPMENT_KEY_RE.test(`${f.key ?? ""} ${f.label ?? ""}`)) continue;
        for (const h of featureHitsFromText(str(f.value).replace(/,\s*/g, "\n"), "izsoles ieraksts", makeModel)) {
          hits.push(h);
          if (!items.includes(h.name)) items.push(h.name);
        }
      }
    }
    if (items.length) other.set("Izsoļu ieraksti", items);
  });

  safe(() => {
    const listing = [blocks.listing_analysis.listingPasteRaw, blocks.listing_analysis.listingSalesContext].map(str).join("\n");
    const items: string[] = [];
    for (const h of featureHitsFromText(listing, "sludinājums", makeModel)) {
      hits.push(h);
      if (!items.includes(h.name)) items.push(h.name);
    }
    if (items.length) other.set("Sludinājums", items);
  });

  // Aizpildītie komentāru lauki (admina / iepriekš ģenerētie) - tikai svarīgās opcijas, ar lauka nosaukumu.
  safe(() => {
    for (const f of opts.commentFields ?? []) {
      for (const h of featureHitsFromText(f.text, `komentārs «${f.label}»`, makeModel)) hits.push(h);
    }
  });

  const byFeature = new Map<EquipmentFeatureId, Set<string>>();
  for (const h of hits) {
    if (!h.feature) continue;
    const set = byFeature.get(h.feature) ?? new Set<string>();
    set.add(h.source);
    byFeature.set(h.feature, set);
  }
  // Adaptīvā kruīza kontrole jau ietver parasto.
  if (byFeature.has("cruise")) byFeature.delete("cruiseBasic");
  const features = [...byFeature.entries()].map(([f, s]) => ({ label: FEATURE_LV[f] ?? f, sources: [...s] }));
  return { features, dealerItems, otherItems: [...other.entries()].map(([source, items]) => ({ source, items })) };
}

const EQUIPMENT_SECTION_MAX_CHARS = 1600;

/** Faktu lapas rindas (bez virsraksta). Tukšs - aprīkojuma datu nav. */
export function formatCanonicalEquipmentFactLines(facts: CanonicalEquipmentFacts): string[] {
  const lines: string[] = [];
  if (facts.features.length > 0) {
    lines.push(`- Svarīgākās pozīcijas: ${facts.features.map((f) => `${f.label} (${f.sources.join(", ")})`).join("; ")}`);
  }
  if (facts.dealerItems.length > 0) {
    lines.push(`- Dīlera / rūpnīcas komplektācija (${facts.dealerItems.length} poz.): ${facts.dealerItems.join("; ")}`);
  }
  for (const o of facts.otherItems) lines.push(`- ${o.source}: ${o.items.join("; ")}`);
  let total = 0;
  const out: string[] = [];
  for (const l of lines) {
    const room = EQUIPMENT_SECTION_MAX_CHARS - total;
    if (room <= 40) break;
    const t = l.length > room ? `${l.slice(0, room - 1)}…` : l;
    total += t.length;
    out.push(t);
  }
  return out;
}
