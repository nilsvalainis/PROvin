/**
 * Dīlera zināšanu bāzes kopsavilkums (markdown) - ikmēneša pārrēķinam un izpētes failam.
 * Salīdzina ar iepriekšējo bāzi: līmeņa / «labākais no» izmaiņas un pēdējo 90 dienu kritums (avots apstājies?).
 */
import {
  DEALER_KB_SUPPLIER,
  DEALER_KB_TYPES,
  DEALER_KB_TYPE_LABEL_LV,
  DEALER_KB_YEAR_GROUPS,
  DEALER_KB_YEAR_GROUP_LABEL,
  dealerCoverageHint,
  type DealerCoverageKb,
  type DealerKbCell,
  type DealerKbLevel,
  type DealerKbMake,
} from "@/lib/dealer-coverage-kb";

export const DEALER_KB_LEVEL_LV: Record<DealerKbLevel, string> = {
  high: "augsts",
  medium: "vidējs",
  low: "zems",
  workshop: "tikai garantija/kampaņas",
  unknown: "maz datu",
};

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "-");
const cellTxt = (c: DealerKbCell | null | undefined) => (c ? `${c.data}/${c.n} (${pct(c.data, c.n)})` : "-");

function topTypes(c: DealerKbCell, min = 0.3): string {
  return DEALER_KB_TYPES.filter((t) => (c.types[t] ?? 0) >= min)
    .sort((a, b) => (c.types[b] ?? 0) - (c.types[a] ?? 0))
    .map((t) => `${DEALER_KB_TYPE_LABEL_LV[t]} ${Math.round((c.types[t] ?? 0) * 100)}%`)
    .join(", ");
}

const svcFrom = (s: DealerKbMake) =>
  s.svcFromYear === undefined ? "-" : s.svcFromYear == null ? "nav" : s.svcAllYears ? `visi gadi (no ${s.svcFromYear})` : `no ${s.svcFromYear}`;

/** Brīdinājumi: marka, kurai pēdējās 90 dienās ≥3 mēģinājumi un trāpījums krities zem pusi no kopējā. */
export function dealerKbRecentDrops(kb: DealerCoverageKb): string[] {
  const out: string[] = [];
  for (const [m, s] of Object.entries(kb.makes)) {
    const [h, n] = s.recent;
    if (n >= 3 && s.n >= 5 && h / n < (s.data / s.n) * 0.5) {
      out.push(`${m}: pēdējās 90 dienās ${h}/${n} (${pct(h, n)}), kopā ${pct(s.data, s.n)} - pārbaudīt, vai avots nav apstājies.`);
    }
  }
  return out;
}

export function dealerKbChanges(prev: DealerCoverageKb | null, next: DealerCoverageKb): string[] {
  if (!prev) return [];
  const out: string[] = [];
  for (const [m, s] of Object.entries(next.makes)) {
    const p = prev.makes[m];
    if (!p) {
      if (s.n >= 3) out.push(`${m}: jauna marka bāzē (${s.n} VIN, ${DEALER_KB_LEVEL_LV[s.level]}).`);
      continue;
    }
    if (p.level !== s.level) out.push(`${m}: līmenis ${DEALER_KB_LEVEL_LV[p.level]} -> ${DEALER_KB_LEVEL_LV[s.level]} (${p.n} -> ${s.n} VIN).`);
    if (p.bestFromYear !== s.bestFromYear || p.allYears !== s.allYears) {
      const f = (x: typeof s) => (x.bestFromYear == null ? "nav" : x.allYears ? `visi gadi (${x.bestFromYear})` : `no ${x.bestFromYear}`);
      out.push(`${m}: labākais pārklājums ${f(p)} -> ${f(s)}.`);
    }
    if (p.svcFromYear !== s.svcFromYear || p.svcAllYears !== s.svcAllYears) {
      out.push(`${m}: apkopju ieraksti parasti ${svcFrom(p)} -> ${svcFrom(s)}.`);
    }
  }
  return out;
}

/** Pilns markdown kopsavilkums (bez VIN un personas datiem). */
export function dealerKbSummaryMarkdown(kb: DealerCoverageKb, prev: DealerCoverageKb | null = null): string {
  const L: string[] = [];
  const t = kb.total;
  L.push(`# Dīlera datu zināšanu bāze - ${kb.generatedAt.slice(0, 10)}`, "");
  if (kb.basis) L.push(kb.basis, "");
  L.push(
    `Kopā ${t.n} VIN: ar datiem ${t.data} (${pct(t.data, t.n)}), tikai garantija/kampaņas ${t.workshop} (${pct(t.workshop, t.n)}), nav ${
      t.n - t.data - t.workshop
    } (${pct(t.n - t.data - t.workshop, t.n)}).`,
    "",
  );
  const drops = dealerKbRecentDrops(kb);
  const changes = dealerKbChanges(prev, kb);
  if (drops.length || changes.length) {
    L.push("## Izmaiņas un brīdinājumi", "");
    for (const x of [...drops, ...changes]) L.push(`- ${x}`);
    L.push("");
  }
  L.push(
    "## Pa markām",
    "",
    "| Marka | VIN | Ar datiem | Ar apkopēm | Apkopes parasti no | Tikai garantija/kamp. | Līmenis | Labākais pārklājums | No šī gada | Vecākiem | Vecākais ieraksts | No jauna auto | Ierakstu mediāna | Tipiskie ieraksti | Piegādātāji |",
    "|---|---:|---:|---:|---|---:|---|---|---:|---:|---:|---:|---:|---|---|",
  );
  for (const [m, s] of Object.entries(kb.makes)) {
    const best = s.bestFromYear == null ? "-" : s.allYears ? `visi gadi (no ${s.bestFromYear})` : `no ${s.bestFromYear}`;
    L.push(
      `| ${m} | ${s.n} | ${s.data} (${pct(s.data, s.n)}) | ${s.svc ?? "-"} (${pct(s.svc ?? 0, s.n)}) | ${svcFrom(s)} | ${s.workshop} | ${DEALER_KB_LEVEL_LV[s.level]} | ${best} | ${
        s.allYears ? "-" : cellTxt(s.fromSet)
      } | ${s.allYears ? "-" : cellTxt(s.olderSet)} | ${s.oldestRecordYear ?? "-"} | ${s.fromNew[1] ? `${s.fromNew[0]}/${s.fromNew[1]}` : "-"} | ${
        s.medRecords ?? "-"
      } | ${topTypes(s) || "-"} | ${DEALER_KB_SUPPLIER[m]?.note ?? "-"} |`,
    );
  }
  L.push("", "## Marka × gadu grupa (≥3 VIN)", "", "| Marka | Gadi | VIN | Ar datiem | Ar apkopēm | Tikai garantija/kamp. | Mediāna | Tipiskie |", "|---|---|---:|---:|---:|---:|---:|---|");
  for (const [m, s] of Object.entries(kb.makes)) {
    for (const g of DEALER_KB_YEAR_GROUPS) {
      const c = s.years[g];
      if (!c || c.n < 3) continue;
      L.push(`| ${m} | ${DEALER_KB_YEAR_GROUP_LABEL[g]} | ${c.n} | ${c.data} (${pct(c.data, c.n)}) | ${c.svc ?? "-"} (${pct(c.svc ?? 0, c.n)}) | ${c.workshop} | ${c.medRecords ?? "-"} | ${topTypes(c) || "-"} |`);
    }
  }
  L.push("", "## Klienta teksts (LV) pa markām", "");
  for (const m of Object.keys(kb.makes)) {
    const h = dealerCoverageHint({ make: m }, kb);
    if (h) L.push(`- **${m}**: ${h.text}`);
  }
  L.push("");
  return L.join("\n");
}
