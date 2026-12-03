/**
 * Dīlera datu zināšanu bāzes pārrēķins (ikmēneša; Nila uzdevums 02.12.2026).
 *
 *   npx --yes tsx --import ./scripts/stub-server-only.mjs scripts/dealer-coverage-refresh.ts \
 *     [--export /ceļš/admin-eksports.json] [--summary /ceļš/kopsavilkums.md] [--dry]
 *
 * 1. Nolasa bāzes novērojumus data/dealer-coverage-kb-baseline.json (izpēte 03.12: pasūtījumi, OneAuto,
 *    auto-records, CheckThisReg, Dropbox auditi - anonīmi).
 * 2. Ja dots --export (admin «Pasūtījumi -> Eksports JSON», GET /api/admin/orders/export?format=json), pievieno
 *    novērojumus no visiem pasūtījumu melnrakstiem (lib/dealer-coverage-kb-observe.ts) un tos ieraksta arī bāzē,
 *    lai nākamreiz tie nepazūd.
 * 3. Uzbūvē data/dealer-coverage-kb.json (to lieto mājas lapa un admins) un markdown kopsavilkumu ar izmaiņām.
 *
 * Rezultāts - izmaiņas repo failos: tās iesniedz kā PR (nesapludina automātiski). Prod datus nemaina.
 * Servera puse to pašu dara katra mēneša 1. datumā: /api/cron/dealer-coverage-refresh (Blob).
 */
import fs from "node:fs";
import path from "node:path";

import { buildDealerCoverageKb, mergeDealerKbObservationLists, type DealerCoverageKb, type DealerKbObservation } from "@/lib/dealer-coverage-kb";
import { dealerKbObservationsFromDraft } from "@/lib/dealer-coverage-kb-observe";
import { dealerKbSummaryMarkdown } from "@/lib/dealer-coverage-kb-summary";

const ROOT = path.resolve(__dirname, "..");
const BASELINE = path.join(ROOT, "data/dealer-coverage-kb-baseline.json");
const KB = path.join(ROOT, "data/dealer-coverage-kb.json");

function arg(name: string): string | null {
  const i = process.argv.indexOf(name);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}

const now = new Date();
const baselineFile = JSON.parse(fs.readFileSync(BASELINE, "utf8")) as { observations: DealerKbObservation[] } & Record<string, unknown>;
let obs = baselineFile.observations;
let fromOrders = 0;

const exportPath = arg("--export");
if (exportPath) {
  const exp = JSON.parse(fs.readFileSync(exportPath, "utf8")) as { orderDrafts?: Record<string, string> };
  const fresh: DealerKbObservation[] = [];
  for (const body of Object.values(exp.orderDrafts ?? {})) {
    try {
      fresh.push(...dealerKbObservationsFromDraft(JSON.parse(body), now));
    } catch {
      /* bojāts melnraksts - izlaižam */
    }
  }
  fromOrders = fresh.length;
  obs = mergeDealerKbObservationLists(obs, fresh).sort((a, b) => a.k.localeCompare(b.k));
}

let prev: DealerCoverageKb | null = null;
try {
  prev = JSON.parse(fs.readFileSync(KB, "utf8")) as DealerCoverageKb;
} catch {
  prev = null;
}

const kb = buildDealerCoverageKb(obs, {
  now,
  basis: `Avoti: ${obs.length} VIN novērojumi (bāze 03.12.2026${exportPath ? ` + ${fromOrders} no pasūtījumiem ${now.toISOString().slice(0, 10)}` : ""}). Līmenis: augsts ≥75%, vidējs 45-74%, zems <45%, «maz datu» <3 VIN.`,
});
const md = dealerKbSummaryMarkdown(kb, prev);

if (process.argv.includes("--dry")) {
  process.stdout.write(md);
} else {
  fs.writeFileSync(KB, `${JSON.stringify(kb, null, 1)}\n`);
  if (exportPath) fs.writeFileSync(BASELINE, JSON.stringify({ ...baselineFile, generatedAt: now.toISOString().slice(0, 10), observations: obs }));
  const summary = arg("--summary");
  if (summary) fs.writeFileSync(summary, md);
  console.log(`OK: ${obs.length} novērojumi, ${Object.keys(kb.makes).length} markas -> ${path.relative(ROOT, KB)}${summary ? `, ${summary}` : ""}`);
}
