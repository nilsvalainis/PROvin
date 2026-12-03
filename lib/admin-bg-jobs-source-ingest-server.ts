import "server-only";

/**
 * Fona darbi «avota ielāde» serverī: avots -> pasūtījuma melnraksts (bez pārlūka).
 * Maksas izsaukums tikai `commit` daļā (nekad automātiski neatkārto). Pēc maksas soļa kļūdu NEMET
 * (citādi «Mēģināt vēlreiz» pirktu vēlreiz) - rezultātā `draftError`, dati paliek avota kešā/žurnālā.
 */

import type { BgJob, BgJobHandler } from "@/lib/admin-bg-jobs-core";
import { BgJobPermanentError } from "@/lib/admin-bg-jobs-core";
import {
  ASV_INGEST_JOB_TYPE,
  ONEAUTO_INGEST_JOB_TYPE,
  SPECKR_INGEST_JOB_TYPE,
  sourceIngestDoneTitle,
  type AsvIngestJobInput,
  type OneautoIngestJobInput,
  type SourceIngestJobResult,
  type SpeckrIngestJobInput,
} from "@/lib/admin-bg-jobs-source-ingest";
import { readOrderDraftBlock, writeOrderDraftBlock } from "@/lib/admin-order-draft-block-write";
import type { DraftBlockWriteResult } from "@/lib/admin-order-draft-block-write-core";
import { runAsvManualIngest } from "@/lib/asv-manual-ingest";
import { normalizeAsvBlock } from "@/lib/asv-report";
import {
  applyOneautoOutcomeToBlock,
  oneautoIngestOutcome,
  oneautoIngestValueForProducts,
  type OneautoIngestOutcome,
  type OneautoIngestResponseBody,
} from "@/lib/oneauto-ingest-apply";
import { oneautoIngestProductsSummary } from "@/lib/oneauto-catalog";
import { registryModelCandidates } from "@/lib/oneauto-decoder-trust";
import { runOneautoManualIngest } from "@/lib/oneauto-manual-ingest";
import { asvBlockAfterIngest, asvIngestOutcome, speckrIngestOutcome, type AsvIngestResponseBody } from "@/lib/source-ingest-outcomes";
import { runSpeckrManualIngest } from "@/lib/speckr-manual-ingest";

function anyOk(results: unknown): boolean {
  if (!results || typeof results !== "object") return false;
  return Object.values(results as Record<string, unknown>).some((r) => Boolean(r) && (r as { ok?: unknown }).ok === true);
}

function draftFields(w: DraftBlockWriteResult | null, block: string): Pick<SourceIngestJobResult, "draftUpdated" | "draftError" | "draftBlocks"> {
  if (!w) return { draftUpdated: false };
  if (!w.ok) return { draftUpdated: false, draftError: w.error };
  return w.written ? { draftUpdated: true, draftBlocks: [block] } : { draftUpdated: false };
}

function asResult(r: SourceIngestJobResult): Record<string, unknown> {
  const detail = r.draftError ? "Dati saņemti, bet pasūtījumā neierakstījās - atver pasūtījumu un pārbaudi pirms jaunas ielādes." : r.detail;
  return { ...r, ...(detail ? { detail } : {}) };
}

export const oneautoIngestHandler: BgJobHandler = {
  commitFailureUncertain: true,
  async commit(job: BgJob) {
    const input = job.input as unknown as OneautoIngestJobInput;
    if (!input?.vin || !Array.isArray(input.products)) throw new BgJobPermanentError("Nederīga ievade.");
    const out = await runOneautoManualIngest({ vin: input.vin, products: input.products, sessionId: job.sessionId });
    const body = out.body as OneautoIngestResponseBody;
    const nowIso = new Date().toISOString();
    let last: OneautoIngestOutcome | null = null;
    const w = await writeOrderDraftBlock(job.sessionId, "auto_records", (cur, blocks) => {
      const outcome = oneautoIngestOutcome({
        value: oneautoIngestValueForProducts(cur, input.products, input.vinOverride),
        status: out.status,
        body,
        effectiveVin: input.vin,
        nowIso,
      });
      last = outcome;
      // VIN Decoder modelis nepārraksta reģistru (CSDD, mnt.ee u.c.) - tas pats kā pārlūkā.
      return applyOneautoOutcomeToBlock(cur, outcome, registryModelCandidates(blocks));
    }).catch((e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : "write_failed", attempts: 0 }));
    const outcome = last as OneautoIngestOutcome | null;
    const errorCode = outcome ? outcome.errorCode : body.error ?? (out.status >= 300 ? "upstream_error" : null);
    const applied = Boolean(outcome?.apply);
    // 03.12: paziņojumā - kuri produkti deva datus un kuri ne (204/206 = nav datu, bez maksas).
    const summary = outcome?.apply ? oneautoIngestProductsSummary(input.products, outcome.ingest.results) : null;
    let title = sourceIngestDoneTitle(ONEAUTO_INGEST_JOB_TYPE, errorCode, applied);
    if (summary && !errorCode && summary.total > 0) {
      title =
        summary.withData === 0
          ? "OneAuto: nav datu (bez maksas)"
          : summary.withData < summary.total
            ? `OneAuto: dati ielasīti (${summary.withData} no ${summary.total})`
            : "OneAuto: dati ielasīti";
    }
    return asResult({
      title,
      ...(summary?.text ? { detail: summary.text } : {}),
      errorCode,
      ...draftFields(w, "auto_records"),
      repeatFree: !anyOk(body.results),
    });
  },
};

export const asvIngestHandler: BgJobHandler = {
  commitFailureUncertain: true,
  async commit(job: BgJob) {
    const input = job.input as unknown as AsvIngestJobInput;
    if (!input?.vin || !Array.isArray(input.products)) throw new BgJobPermanentError("Nederīga ievade.");
    // `prev` - kas melnrakstā jau ir (foto un iepriekšējie rezultāti netiek pazaudēti).
    const prev = normalizeAsvBlock(await readOrderDraftBlock(job.sessionId, "asv"));
    const out = await runAsvManualIngest({
      vin: input.vin,
      products: input.products,
      sessionId: job.sessionId,
      reportId: input.reportId || undefined,
      prev,
    });
    const body = out.body as AsvIngestResponseBody;
    const outcome = asvIngestOutcome({ status: out.status, body, products: input.products });
    const w = outcome.apply
      ? await writeOrderDraftBlock(job.sessionId, "asv", (cur) => asvBlockAfterIngest(cur, outcome.block)).catch((e: unknown) => ({
          ok: false as const,
          error: e instanceof Error ? e.message : "write_failed",
          attempts: 0,
        }))
      : null;
    return asResult({
      title: sourceIngestDoneTitle(ASV_INGEST_JOB_TYPE, outcome.errorCode, outcome.apply),
      errorCode: outcome.errorCode,
      ...draftFields(w, "asv"),
      repeatFree: !anyOk(body.results),
    });
  },
};

export const speckrIngestHandler: BgJobHandler = {
  commitFailureUncertain: true,
  async commit(job: BgJob) {
    const input = job.input as unknown as SpeckrIngestJobInput;
    if (!input?.vin) throw new BgJobPermanentError("Nederīga ievade.");
    const out = await runSpeckrManualIngest(input.vin);
    const outcome = speckrIngestOutcome({ status: out.status, body: out.body, vin: input.vin });
    const snapshot = outcome.snapshot;
    const w = snapshot
      ? await writeOrderDraftBlock(job.sessionId, "auto_records", (cur) => ({ ...cur, speckrSnapshot: snapshot })).catch((e: unknown) => ({
          ok: false as const,
          error: e instanceof Error ? e.message : "write_failed",
          attempts: 0,
        }))
      : null;
    const outcomeOk = snapshot?.result?.outcome === "ok";
    return asResult({
      title: sourceIngestDoneTitle(SPECKR_INGEST_JOB_TYPE, outcome.errorCode, outcomeOk),
      errorCode: outcome.errorCode,
      ...draftFields(w, "auto_records"),
      // Speckr var iekasēt arī par «nav datu» - bez maksas tikai kļūdas (nav kredītu, atslēga).
      repeatFree: outcome.errorCode !== null,
    });
  },
};
