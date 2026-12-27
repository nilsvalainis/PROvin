/**
 * Pasūtījuma pārskats telefonā: avotu rindas ar statusu un īsu faktu, apakšlapu nosaukumi. Tikai skats virs esošā
 * stāvokļa - neko neraksta un neizdomā: ja avotā datuma vai km nav, rindā to nav.
 */
import type { ReactNode } from "react";
import type { AutoIngestChip } from "@/lib/admin-auto-ingest";
import type { TrafficFillLevel } from "@/lib/admin-block-traffic-status";
import type { SourceBlockKey, WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";

export type OrderSourceTone = "ok" | "warn" | "err" | "muted";
export type OrderSourceRow = { sub: string; label: string; tone: OrderSourceTone; status: string; note: string; /** «241 300 km» - pēdējais rādījums; tukšs, ja nav. */ km: string };

type SourceDef = { sub: string; label: string; keys: SourceBlockKey[] };

/** Kārtība kā datora cilnēs; pilni nosaukumi, nevis DK / SWE / FIN. */
export const ORDER_PHONE_SOURCES: readonly SourceDef[] = [
  { sub: "csdd", label: "CSDD", keys: ["csdd"] },
  { sub: "ltab", label: "LTAB", keys: ["ltab"] },
  { sub: "auto-records", label: "Dīlera dati", keys: ["auto_records"] },
  { sub: "autodna", label: "AutoDNA", keys: ["autodna"] },
  { sub: "carvertical", label: "CarVertical", keys: ["carvertical"] },
  { sub: "carfax", label: "CARFAX", keys: ["carfax"] },
  { sub: "cc-vin", label: "Izsoļu portālu arhīvs", keys: ["cc_vin"] },
  { sub: "sludinajums", label: "Sludinājums un tirgus", keys: ["tirgus", "listing_analysis"] },
  { sub: "asv", label: "ASV", keys: ["asv"] },
  { sub: "tjekbil", label: "Dānija", keys: ["tjekbil"] },
  { sub: "carinfo", label: "Zviedrija", keys: ["carinfo"] },
  { sub: "traficom-fi", label: "Somija", keys: ["traficom_fi"] },
  { sub: "estonia", label: "Igaunija", keys: ["mnt_ee", "lkf_ee"] },
  { sub: "finnik", label: "Nīderlande", keys: ["finnik"] },
  { sub: "citi-avoti", label: "Citi avoti", keys: ["citi_avoti"] },
];

export const ORDER_SUB_TITLE: Record<string, string> = {
  ...Object.fromEntries(ORDER_PHONE_SOURCES.map((s) => [s.sub, s.label])),
  piezime: "Piezīme",
  partneris: "Partneris",
  bridinajumi: "Uzmanību",
  "bez-datiem": "Avoti bez datiem",
  komentari: "Avotu komentāri",
  kopsavilkumi: "Kopsavilkumi",
  vinscan: "VIN SCAN",
  "laika-josla": "Laika josla",
  pielikumi: "Pielikumi",
  "bojajumu-foto": "Bojājumu foto",
  klients: "Klients",
  "klienta-komentars": "Klienta komentārs",
  auto: "Auto un sludinājums",
  maksajums: "Maksājums",
  vesture: "Vēsture",
  atsauksme: "Atsauksme",
  apmaksa: "Apmaksas pieprasījums",
  piepirkums: "Piepirkums",
  dileris: "Dīlera atskaite",
};

type RowLike = { date?: string; odometer?: string; csngDate?: string; lossAmount?: string; amount?: string };

function dateKey(raw: string | undefined): string {
  const t = (raw ?? "").trim();
  const lv = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(t);
  if (lv) return `${lv[3]}${lv[2]!.padStart(2, "0")}${lv[1]!.padStart(2, "0")}`;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return iso ? `${iso[1]}${iso[2]}${iso[3]}` : "";
}

const lvDate = (key: string) => `${key.slice(6)}.${key.slice(4, 6)}.${key.slice(0, 4)}`;

/** «23.12.2026 · 241 300 km · 1 negadījums» - pēdējais datētais rādījums un negadījumu skaits. */
export function orderSourceNote(blocks: readonly unknown[]): string {
  let best = { key: "", km: "" };
  let incidents = 0;
  for (const raw of blocks) {
    const b = (raw ?? {}) as Record<string, unknown>;
    const parts = Array.isArray(b.sections) ? (b.sections as Record<string, unknown>[]) : [b];
    for (const part of parts) {
      for (const f of ["mileageHistory", "serviceHistory", "mileage"]) {
        for (const r of Array.isArray(part[f]) ? (part[f] as RowLike[]) : []) {
          const key = dateKey(r?.date);
          const km = String(r?.odometer ?? "").replace(/\D/g, "");
          if (key && km && key > best.key) best = { key, km };
        }
      }
      for (const f of ["incidents", "rows", "damages"]) {
        incidents += (Array.isArray(part[f]) ? (part[f] as RowLike[]) : []).filter((r) => [r?.csngDate, r?.date, r?.lossAmount, r?.amount].some((x) => String(x ?? "").trim())).length;
      }
    }
  }
  return [
    best.key ? `${lvDate(best.key)} · ${Number(best.km).toLocaleString("lv-LV").replace(/\u00a0/g, " ")} km` : "",
    incidents ? `${incidents} ${incidents % 10 === 1 && incidents % 100 !== 11 ? "negadījums" : "negadījumi"}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

const RANK: Record<OrderSourceTone, number> = { err: 3, warn: 2, ok: 1, muted: 0 };

function statusOf(level: TrafficFillLevel | undefined, chip: AutoIngestChip | undefined): { tone: OrderSourceTone; status: string } {
  if (chip?.tone === "failed") return { tone: "err", status: "Kļūda" };
  if (level === "complete") return { tone: "ok", status: "Ielasīts" };
  if (level === "partial") return { tone: "warn", status: "Daļēji" };
  if (chip?.tone === "no_data") return { tone: "err", status: "Nav datu" };
  return { tone: "muted", status: "" };
}

export function buildOrderSourceRows(
  blocks: WorkspaceSourceBlocks,
  traffic: Partial<Record<SourceBlockKey | "listingSection", TrafficFillLevel>>,
  chips: Partial<Record<string, AutoIngestChip>>,
): { filled: OrderSourceRow[]; empty: OrderSourceRow[] } {
  const rows = ORDER_PHONE_SOURCES.map((s) => {
    const st = s.keys
      .map((k) => statusOf(s.sub === "sludinajums" ? traffic.listingSection : traffic[k], chips[k]))
      .reduce((a, b) => (RANK[b.tone] > RANK[a.tone] ? b : a));
    const note = orderSourceNote(s.keys.map((k) => blocks[k]));
    return { sub: s.sub, label: s.label, ...st, note, km: /[\d ]+ km/.exec(note)?.[0].trim() ?? "" };
  });
  return { filled: rows.filter((r) => r.tone !== "muted"), empty: rows.filter((r) => r.tone === "muted") };
}

export type MobileCommentRow = {
  id: string;
  title: string;
  filled: boolean;
  /** `null` - šim laukam PDF slēdža nav. */
  pdf: { checked: boolean; onChange: (next: boolean) => void } | null;
  /** Esošais komentāra lauks (rediģēšana + ✨ + ģenerēšana) - tas pats stāvoklis, ko izmanto avota bloks. */
  editor: ReactNode;
};
