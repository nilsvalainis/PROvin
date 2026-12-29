/**
 * Pasūtījuma konteksts likumu pārbaudei pirms PDF (22.12.2026, 2. daļa): tie paši aprēķini, ko redz AI
 * (faktu lapa, SITUĀCIJAS KARTE, tirgus aprēķins), lai arī ar roku labotu tekstu salīdzina ar tiem pašiem faktiem.
 *
 * Tīrs fails (klients + serveris).
 */
import type { CsddEmissionsForm } from "@/lib/csdd-inspection-emissions";
import type { DpfLawForm } from "@/lib/dpf-foreign-inspection-law";
import { dealerLatestRecord, type DealerLatestRecord } from "@/lib/source-comment-fact-guards";
import { buildSituationMap, type SituationMap } from "@/lib/ai-situation-map";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import { mergeSourceBlocksWithDefaults, type TirgusFormFields, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { buildFlashMaxReviewSourceEvidence } from "@/lib/flash-max-review-evidence";
import { oilOemUnknownFromFacts, type OdometerLawFacts } from "@/lib/law-order-guards";
import { computeMarketFacts, type MarketFacts } from "@/lib/market-facts";
import type { OrderVinScanRecord } from "@/lib/order-vin-scan";
import type { PdfVisibilitySettings } from "@/lib/pdf-visibility";

export type LawOrderContext = {
  /** Auto ievests caur starpniekiem (SITUĀCIJAS KARTE). */
  intermediary: boolean;
  clientKind: "b2b" | "private";
  /** Eļļas faktu lapā «Ražotāja intervāls: nav droši zināms». */
  oilOemUnknown: boolean;
  /** Tie paši aprēķini, ko AI redz SITUĀCIJAS KARTĒ. */
  situation: Pick<SituationMap, "practicallyNew" | "standstills" | "damageSeverity" | "damageAmounts">;
  odometer: OdometerLawFacts;
  /** Avotu dati + VIN SCAN bez AI komentāriem. */
  evidence: string;
  /** Kuri «Kopsavilkuma» lauki un sludinājuma sadaļa šajā PDF drukājas. */
  printed: { risks: boolean; inspection: boolean; summary: boolean; listing: boolean };
  /** 25.12: foto analīzes lauks ir tukšs - neviens bildes nav aprakstījis. */
  photoTextEmpty?: boolean;
  /** Drukātie sludinājuma teksti (pārdevēja portrets, foto analīze, tirgus komentārs). */
  listingText: string;
  market: MarketFacts;
  tirgus: Pick<TirgusFormFields, "listedForSale" | "priceDrop" | "priceHistory">;
  /** 23.12: CSDD izplūdes mērījumi (katrs ar savu apskates datumu). */
  csdd?: CsddEmissionsForm & DpfLawForm;
  /** 23.12: jaunākais dīlera ieraksts (darbu saraksts un nobraukuma tabula). */
  dealerLatest?: DealerLatestRecord;
};

export type LawOrderContextInput = {
  sourceBlocks: WorkspaceSourceBlocks;
  vin: string | null;
  notes?: string | null;
  /** B2B partnera pasūtījums, ja tas zināms no `partnerId` (piezīmēs partnera var nebūt). */
  b2b?: boolean;
  listingUrl?: string | null;
  vinScan?: Pick<OrderVinScanRecord, "indicators"> | null;
  pdfVisibility?: Pick<PdfVisibilitySettings, "irissTechnicalRisks" | "irissInspection" | "irissSummary" | "sludinajums"> | null;
  now?: Date;
};

export function buildLawOrderContext(input: LawOrderContextInput): LawOrderContext {
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  const orderInput = {
    vin: input.vin,
    sourceBlocks: input.sourceBlocks,
    notes: input.notes ?? null,
    listingUrl: input.listingUrl ?? null,
  };
  const facts = buildCanonicalFacts(orderInput);
  const situation = buildSituationMap(orderInput, { facts, ...(input.now ? { now: input.now } : {}) });
  const vis = input.pdfVisibility;
  const la = blocks.listing_analysis;
  return {
    intermediary: situation.intermediaryImport,
    clientKind: input.b2b ? "b2b" : situation.clientKind,
    oilOemUnknown: oilOemUnknownFromFacts(facts),
    situation,
    odometer: facts,
    evidence: buildFlashMaxReviewSourceEvidence(input.sourceBlocks, { vinScan: input.vinScan }),
    printed: {
      risks: vis?.irissTechnicalRisks ?? true,
      inspection: vis?.irissInspection ?? true,
      summary: vis?.irissSummary ?? true,
      listing: vis?.sludinajums ?? true,
    },
    photoTextEmpty: !adminRichHtmlToPlainText(la.photoAnalysis ?? "").trim(),
    listingText: [la.sellerPortrait, la.photoAnalysis, blocks.tirgus.comments]
      .map((t) => adminRichHtmlToPlainText(t ?? "").trim())
      .filter(Boolean)
      .join("\n"),
    market: computeMarketFacts({ tirgus: blocks.tirgus, ...(input.now ? { now: input.now } : {}) }),
    tirgus: blocks.tirgus,
    csdd: blocks.csdd,
    dealerLatest: dealerLatestRecord(input.sourceBlocks),
  };
}
