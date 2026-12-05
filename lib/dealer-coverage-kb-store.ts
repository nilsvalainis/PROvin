import "server-only";

import { get, put } from "@vercel/blob";

import baseline from "@/data/dealer-coverage-kb-baseline.json";
import { collectAllDraftJson } from "@/lib/admin-orders-backup";
import { getOrderDraftBlobConfig } from "@/lib/admin-order-draft-store";
import {
  DEALER_KB,
  buildDealerCoverageKb,
  mergeDealerKbObservationLists,
  type DealerCoverageKb,
  type DealerKbObservation,
} from "@/lib/dealer-coverage-kb";
import { dealerKbObservationsFromDraft } from "@/lib/dealer-coverage-kb-observe";
import { dealerKbRecentDrops, dealerKbSummaryMarkdown } from "@/lib/dealer-coverage-kb-summary";

/**
 * Dīlera zināšanu bāzes ikmēneša pārrēķins (Blob):
 *   `{prefix}dealer_coverage/kb.json`              - jaunākā bāze (admins to lasa; mājas lapa lieto repo failu)
 *   `{prefix}dealer_coverage/kb-YYYY-MM.md`        - mēneša kopsavilkums ar izmaiņām (e-pastā NEsūta)
 *   `{prefix}dealer_coverage/observations.json`    - visi anonīmie novērojumi (bāze + pasūtījumi)
 * Repo failu `data/dealer-coverage-kb.json` atjauno ar scripts/dealer-coverage-refresh.ts (PR).
 */
const DIR = "dealer_coverage";
export const DEALER_COVERAGE_KB_READ_CACHE_MS = 60 * 1000;
const CACHE_MS = DEALER_COVERAGE_KB_READ_CACHE_MS;
let cache: { at: number; kb: DealerCoverageKb } | null = null;

async function readBlobJson<T>(pathname: string, token: string): Promise<T | null> {
  try {
    const res = await get(pathname, { access: "private", token, useCache: false });
    if (res?.statusCode === 200 && res.stream) return JSON.parse(await new Response(res.stream).text()) as T;
  } catch {
    /* nav faila */
  }
  return null;
}

async function putBlob(pathname: string, body: string, token: string, contentType: string): Promise<void> {
  await put(pathname, body, { access: "private", token, addRandomSuffix: false, allowOverwrite: true, contentType });
}

/** Jaunākā bāze: Blob (ja ir un nav vecāka par repo failu), citādi repo fails. Kešs 10 min. */
export async function readDealerCoverageKb(): Promise<DealerCoverageKb> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.kb;
  let kb = DEALER_KB;
  const blob = getOrderDraftBlobConfig();
  if (blob) {
    const live = await readBlobJson<DealerCoverageKb>(`${blob.prefix}${DIR}/kb.json`, blob.token);
    if (live?.v === 1 && live.makes && live.generatedAt > (DEALER_KB.generatedAt ?? "")) kb = live;
  }
  cache = { at: Date.now(), kb };
  return kb;
}

export type DealerCoverageRefreshResult = {
  ok: boolean;
  observations: number;
  fromOrders: number;
  makes: number;
  warnings: string[];
  summaryPath?: string;
};

/** Pārrēķins no visiem pasūtījumu melnrakstiem + repo bāzes novērojumiem. Prod pasūtījumus nemaina. */
export async function runDealerCoverageRefresh(now = new Date()): Promise<DealerCoverageRefreshResult> {
  const blob = getOrderDraftBlobConfig();
  if (!blob) return { ok: false, observations: 0, fromOrders: 0, makes: 0, warnings: ["blob_not_configured"] };
  const { map } = await collectAllDraftJson();
  const fresh: DealerKbObservation[] = [];
  for (const body of map.values()) {
    try {
      fresh.push(...dealerKbObservationsFromDraft(JSON.parse(body), now));
    } catch {
      /* bojāts melnraksts */
    }
  }
  const prevObs = await readBlobJson<{ observations?: DealerKbObservation[] }>(`${blob.prefix}${DIR}/observations.json`, blob.token);
  const base = (baseline as { observations: DealerKbObservation[] }).observations;
  const obs = mergeDealerKbObservationLists(base, prevObs?.observations ?? [], fresh).sort((a, b) => a.k.localeCompare(b.k));
  const prev = await readDealerCoverageKb();
  const kb = buildDealerCoverageKb(obs, {
    now,
    basis: `Ikmēneša pārrēķins ${now.toISOString().slice(0, 10)}: ${obs.length} VIN novērojumi (repo bāze ${base.length}, pasūtījumi ${fresh.length}). Līmenis: augsts ≥75%, vidējs 45-74%, zems <45%, «maz datu» <3 VIN.`,
  });
  const md = dealerKbSummaryMarkdown(kb, prev);
  const month = now.toISOString().slice(0, 7);
  const summaryPath = `${blob.prefix}${DIR}/kb-${month}.md`;
  await putBlob(`${blob.prefix}${DIR}/observations.json`, JSON.stringify({ v: 1, updatedAt: now.toISOString(), observations: obs }), blob.token, "application/json");
  await putBlob(`${blob.prefix}${DIR}/kb.json`, JSON.stringify(kb), blob.token, "application/json");
  await putBlob(summaryPath, md, blob.token, "text/markdown; charset=utf-8");
  cache = { at: Date.now(), kb };
  return { ok: true, observations: obs.length, fromOrders: fresh.length, makes: Object.keys(kb.makes).length, warnings: dealerKbRecentDrops(kb), summaryPath };
}
