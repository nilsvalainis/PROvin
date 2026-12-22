/**
 * VIN SCAN (bezmaksas avotu) rezultāts kā īss pierādījumu teksts (22.12.2026).
 *
 * Lieto divas vietas: pārbaude pirms PDF («nav atsaukumu» bez pārbaudes datos) un FLASH MAX noslēguma pārbaude.
 * Tikai avoti, kas atbildēja (`found` / `none`); bloķēts vai kļūdains avots NAV pārbaude. Bez attēlu saitēm.
 *
 * Tīrs fails (klients + serveris).
 */
import type { OrderVinScanRecord } from "@/lib/order-vin-scan";
import { vinScanCatalogItem } from "@/lib/vin-scan/catalog";
import type { VinScanIndicator } from "@/lib/vin-scan/types";

const LINE_MAX = 420;
const LIST_MAX = 8;

function clip(s: string, max: number): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** Safety Gate nezina VIN - tas nav pierādījums, ka ŠIM auto atsaukumu nav. */
export const SAFETY_GATE_TAG = "modeļa līmenis, ne šis VIN";

/** Ko šis avots vispār pārbauda - lai «ieraksta nav» būtu pierādījums tieši šai tēmai (NICB = zādzības + total loss). */
function topicTag(i: VinScanIndicator): string {
  if (i.id === "eu_safety_gate") return SAFETY_GATE_TAG;
  if (i.id === "nicb") return "zādzības un total loss pārbaude";
  try {
    const category = vinScanCatalogItem(i.id).category;
    if (category === "zadziba") return "zādzību pārbaude";
    if (category === "atsaukumi") return "atsaukumu pārbaude";
  } catch {
    /* nezināms / izņemts avots */
  }
  return "";
}

function factBits(i: VinScanIndicator): string[] {
  const out: string[] = [];
  const join = (xs: readonly (string | undefined)[]) => xs.map((x) => (x ?? "").trim()).filter(Boolean).join(" ");
  const recalls = (i.recalls ?? []).slice(0, LIST_MAX).map((r) => join([r.date, r.title]));
  if (recalls.length) out.push(`atsaukumi: ${recalls.join(" | ")}`);
  const incidents = (i.incidents ?? []).slice(0, LIST_MAX).map((r) => join([r.date, r.summary]));
  if (incidents.length) out.push(`negadījumi: ${incidents.join(" | ")}`);
  const mileage = (i.mileage ?? []).slice(-LIST_MAX).map((r) => join([r.date, r.odometer]));
  if (mileage.length) out.push(`nobraukums: ${mileage.join(" | ")}`);
  const inspections = (i.inspections ?? []).slice(0, LIST_MAX).map((r) => join([r.date, r.result, r.odometer]));
  if (inspections.length) out.push(`apskates: ${inspections.join(" | ")}`);
  const auctions = (i.auctions ?? []).slice(0, LIST_MAX).map((r) => join([r.date, r.venue, r.title, r.odometer, r.damage]));
  if (auctions.length) out.push(`izsoles: ${auctions.join(" | ")}`);
  if (i.flags?.stolen || i.flags?.wanted) out.push("zādzības / meklēšanas atzīme: IR");
  return out;
}

/** Viena rinda uz avotu; ieraksti ar datiem pirms «nav ierakstu». Tukšs, ja skenēšanas nav. */
export function vinScanEvidenceText(
  record: Pick<OrderVinScanRecord, "indicators"> | null | undefined,
  maxChars = 5_000,
): string {
  const answered = (record?.indicators ?? []).filter((i) => i.status === "found" || i.status === "none");
  const ordered = [...answered.filter((i) => i.status === "found"), ...answered.filter((i) => i.status === "none")];
  const lines: string[] = [];
  let total = 0;
  for (const i of ordered) {
    const head = [i.label, i.country, topicTag(i)].filter(Boolean).join(", ");
    const body = [(i.summary ?? "").trim(), ...factBits(i)].filter(Boolean).join("; ");
    const line = `- ${head}: ${clip(i.status === "none" ? `pārbaudīts, ieraksta nav${body ? ` (${body})` : ""}` : body || "ir ieraksts", LINE_MAX)}`;
    if (total + line.length > maxChars) break;
    total += line.length + 1;
    lines.push(line);
  }
  return lines.join("\n");
}
