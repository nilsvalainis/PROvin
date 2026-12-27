/**
 * Fona darbi «pasūtījuma uzdevumi» (Nils 02.12: «darbība nedrīkst apstāties, pārslēdzot lapu»):
 * avotu PDF parsēšana, CSDD PDF, CSDD reģistra tehniskie dati, VIN SCAN izsoļu bildes, AI komentāri.
 * Serveris pats ieraksta rezultātu pasūtījuma melnrakstā; atvērtā lapa to saņem caur trīspusējo apvienošanu.
 *
 * Šiem darbiem nav maksas par izsaukumu (AI tokeni - jā, tāpēc automātiskas atkārtošanas nav: `maxAttempts: 1`,
 * «Mēģināt vēlreiz» tikai ar pogu). Tīrs fails (bez servera atkarībām) - lieto arī pārlūks.
 */

import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { isAllowedSourcePdfBlobUrl } from "@/lib/admin-source-pdf-blob-constants";
import { mergeSourceBlockFields } from "@/lib/admin-workspace-safety";
import { isAiSourceCommentBlockKey } from "@/lib/admin-source-comment-blocks";
import { isValidVin, isValidVinOrPlate, normalizePlateNumber, normalizeVin } from "@/lib/order-field-validation";

import {
  AI_FIELD_JOB_TYPE,
  AI_FIELD_LABEL,
  AI_SOURCE_COMMENT_TARGET_FIELDS,
  aiFieldJobScope,
  CSDD_PDF_JOB_TYPE,
  CSDD_TECH_JOB_TYPE,
  isAiField,
  isVendorTarget,
  THECARAPI_JOB_TYPE,
  JOJ_JOB_TYPE,
  VENDOR_PDF_JOB_TYPE,
  VENDOR_PDF_TARGET_LABEL,
  VIN_SCAN_PHOTOS_JOB_TYPE,
  type AiFieldJobInput,
  type AiSourceCommentJobTargetField,
  type JojJobInput,
  type OrderTaskJobSpec,
  type OrderTaskJobType,
} from "@/lib/admin-bg-jobs-order-task-types";

export * from "@/lib/admin-bg-jobs-order-task-types";

function str(v: unknown, max = 4000): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function safeFileName(v: unknown): string {
  return (str(v, 160).replace(/[\u0000-\u001f]/g, "") || "report.pdf").slice(0, 160);
}

const MAX_PHOTO_GROUPS = 20;
const MAX_PHOTO_URLS = 200;

/** Ievades validācija serverī (pārlūks to pašu lieto pirms sūtīšanas). */
export function parseOrderTaskJobInput(
  type: OrderTaskJobType,
  sessionId: string,
  raw: unknown,
): { ok: true; spec: OrderTaskJobSpec } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "invalid_input" };
  const r = raw as Record<string, unknown>;

  if (type === VENDOR_PDF_JOB_TYPE || type === CSDD_PDF_JOB_TYPE) {
    const blobUrl = str(r.blobUrl, 1000);
    if (!isAllowedSourcePdfBlobUrl(sessionId, blobUrl)) return { ok: false, error: "invalid_blob_url" };
    const fileName = safeFileName(r.fileName);
    if (type === CSDD_PDF_JOB_TYPE) {
      return { ok: true, spec: { input: { blobUrl, fileName }, contentKey: `csdd_pdf|${blobUrl}`.slice(0, 400), label: `CSDD PDF · ${fileName}` } };
    }
    const target = str(r.target, 40);
    if (!isVendorTarget(target)) return { ok: false, error: "invalid_target" };
    return {
      ok: true,
      spec: {
        input: { target, blobUrl, fileName },
        scope: target,
        contentKey: `vendor_pdf|${target}|${blobUrl}`.slice(0, 400),
        label: `${VENDOR_PDF_TARGET_LABEL[target]} · ${fileName}`,
      },
    };
  }

  if (type === CSDD_TECH_JOB_TYPE) {
    const rawNr1 = str(r.nr1, 40);
    const vin = normalizeVin(rawNr1);
    const nr1 = isValidVinOrPlate(vin) ? vin : normalizePlateNumber(rawNr1);
    if (!nr1 || !isValidVinOrPlate(nr1)) return { ok: false, error: "invalid_nr1" };
    return {
      ok: true,
      spec: { input: { nr1, orderVin: normalizeVin(str(r.orderVin, 40)) }, contentKey: `csdd_tech|${nr1}`, label: `CSDD reģistrs · ${nr1}` },
    };
  }

  if (type === VIN_SCAN_PHOTOS_JOB_TYPE) {
    const groups: { title: string; urls: string[] }[] = [];
    let total = 0;
    for (const g of Array.isArray(r.groups) ? r.groups : []) {
      if (groups.length >= MAX_PHOTO_GROUPS || total >= MAX_PHOTO_URLS) break;
      if (!g || typeof g !== "object") continue;
      const rec = g as Record<string, unknown>;
      const urls = (Array.isArray(rec.urls) ? rec.urls : [])
        .filter((u): u is string => typeof u === "string" && /^https:\/\//i.test(u.trim()) && u.length <= 2000)
        .map((u) => u.trim())
        .slice(0, MAX_PHOTO_URLS - total);
      if (urls.length === 0) continue;
      total += urls.length;
      groups.push({ title: str(rec.title, 120) || "VIN SCAN", urls });
    }
    if (groups.length === 0) return { ok: false, error: "no_photos" };
    const key = groups.map((g) => `${g.title}:${g.urls.length}`).join(",");
    return { ok: true, spec: { input: { groups }, contentKey: `vin_scan_photos|${key}`.slice(0, 400), label: `VIN SCAN bildes · ${total}` } };
  }

  if (type === THECARAPI_JOB_TYPE || type === JOJ_JOB_TYPE) {
    const vin = normalizeVin(str(r.vin, 40));
    if (!isValidVin(vin)) return { ok: false, error: "invalid_vin" };
    const skipCache = r.skipCache === true;
    if (type === THECARAPI_JOB_TYPE) {
      return { ok: true, spec: { input: { vin, skipCache }, contentKey: `thecarapi|${vin}|${skipCache ? 1 : 0}`, label: `TheCarApi · ${vin}` } };
    }
    const lotRaw = r.knownLot && typeof r.knownLot === "object" ? (r.knownLot as Record<string, unknown>) : null;
    const lot = lotRaw ? str(lotRaw.lot, 24).replace(/[^\dA-Za-z-]/g, "") : "";
    const domain = lotRaw ? str(lotRaw.domain, 20) : "";
    const retry: { title: string; urls: string[] }[] = [];
    for (const g of Array.isArray(r.retryPhotoGroups) ? r.retryPhotoGroups.slice(0, MAX_PHOTO_GROUPS) : []) {
      if (!g || typeof g !== "object") continue;
      const rec = g as Record<string, unknown>;
      const urls = (Array.isArray(rec.urls) ? rec.urls : [])
        .filter((u): u is string => typeof u === "string" && u.trim().startsWith("https://"))
        .slice(0, MAX_PHOTO_URLS);
      if (urls.length) retry.push({ title: str(rec.title, 120) || "JoJ", urls });
    }
    const input: JojJobInput = {
      vin,
      listingUrl: str(r.listingUrl, 2000),
      skipCache,
      ...(lot ? { knownLot: { lot, domain } } : {}),
      ...(retry.length ? { retryPhotoGroups: retry } : {}),
    };
    return {
      ok: true,
      spec: { input, contentKey: `joj|${vin}|${retry.length ? "photos" : skipCache ? "fresh" : "cache"}`, label: `JoJ · ${vin}` },
    };
  }

  // AI_FIELD_JOB_TYPE
  const field = str(r.field, 40);
  if (!isAiField(field)) return { ok: false, error: "invalid_field" };
  const extra: Partial<AiFieldJobInput> = {};
  if (field === "source_comment") {
    const blockKey = str(r.blockKey, 40);
    if (!isAiSourceCommentBlockKey(blockKey)) return { ok: false, error: "invalid_block_key" };
    const tf = str(r.targetField, 40) || "comments";
    if (!(AI_SOURCE_COMMENT_TARGET_FIELDS as readonly string[]).includes(tf)) return { ok: false, error: "invalid_target_field" };
    if (tf !== "comments" && blockKey !== "auto_records" && blockKey !== "oneauto") return { ok: false, error: "invalid_target_field" };
    extra.blockKey = blockKey;
    extra.targetField = tf as AiSourceCommentJobTargetField;
    if (typeof r.citiAvotiSectionIndex === "number" && Number.isInteger(r.citiAvotiSectionIndex) && r.citiAvotiSectionIndex >= 0) {
      extra.citiAvotiSectionIndex = Math.min(r.citiAvotiSectionIndex, 200);
    }
    const checkoutLine = str(r.checkoutLine, 80);
    if (checkoutLine) extra.checkoutLine = checkoutLine;
    if (typeof r.amountTotalCents === "number" && Number.isFinite(r.amountTotalCents)) extra.amountTotalCents = r.amountTotalCents;
  }
  if (field === "listing_seller") {
    const seller = str(r.extraSellerName, 300);
    if (seller) extra.extraSellerName = seller;
  }
  const input: AiFieldJobInput = {
    field,
    existingDraftPlain: str(r.existingDraftPlain, 60_000),
    operatorNotes: str(r.operatorNotes, 8000),
    modelTier: str(r.modelTier, 40),
    ...(str(r.commentBreadth, 20) ? { commentBreadth: str(r.commentBreadth, 20) } : {}),
    vin: str(r.vin, 40),
    listingUrl: str(r.listingUrl, 2000),
    customerName: str(r.customerName, 200),
    notes: str(r.notes, 8000),
    internalComment: str(r.internalComment, 30_000),
    mileageComment: str(r.mileageComment, 30_000),
    sourcesComparisonComment: str(r.sourcesComparisonComment, 30_000),
    ...(r.hideTechnicalRiskCostBands === true ? { hideTechnicalRiskCostBands: true } : {}),
    ...(r.overwriteManual === true ? { overwriteManual: true } : {}),
    ...(r.sharedNotes === true ? { sharedNotes: true } : {}),
    ...extra,
  };
  const scope = aiFieldJobScope(input);
  const what = input.blockKey ? `${AI_FIELD_LABEL[field]} (${input.blockKey})` : AI_FIELD_LABEL[field];
  return {
    ok: true,
    spec: { input, scope, contentKey: `ai_field|${scope}|${Date.now()}`, label: input.vin ? `${what} · ${input.vin}` : what },
  };
}

function same(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/**
 * PDF parsēšanas rezultāts -> pašreizējie servera bloki (tīri). Tā pati loģika kā pārlūkā (`applyCopilotPatchedBlocks`):
 * - `listing_analysis` - tikai titulbilde un tikai, ja tā vēl nekad nav iestatīta;
 * - bloks nav mainīts kopš parsēšanas sākuma -> parsētā versija;
 * - bloks pa to laiku mainīts (admins / cits darbs) -> pa laukiem: parsēšanas mainītie lauki no parsētā, pārējie paliek.
 * `ccVinPolicy` - `cc_vin` noklusētā komentāra politika (pārlūkā tā pati).
 */
export function applyParsedBlocksToCurrent(args: {
  current: WorkspaceSourceBlocks;
  base: WorkspaceSourceBlocks;
  patched: Partial<WorkspaceSourceBlocks>;
  changedKeys: readonly string[];
  ccVinPolicy?: (next: WorkspaceSourceBlocks["cc_vin"], prev: WorkspaceSourceBlocks["cc_vin"]) => WorkspaceSourceBlocks["cc_vin"];
}): { blocks: WorkspaceSourceBlocks; changed: string[] } {
  const current = mergeSourceBlocksWithDefaults(args.current);
  const base = mergeSourceBlocksWithDefaults(args.base);
  const out = { ...current } as Record<string, unknown>;
  const changed: string[] = [];
  for (const key of args.changedKeys) {
    const p = (args.patched as Record<string, unknown>)[key];
    if (p == null || !(key in current)) continue;
    const cur = (current as unknown as Record<string, unknown>)[key];
    if (key === "listing_analysis") {
      const cover = (p as { coverPhoto?: { id?: string } }).coverPhoto;
      const la = cur as { coverPhoto?: unknown };
      if (cover?.id && la.coverPhoto === undefined) {
        out[key] = { ...la, coverPhoto: cover };
        changed.push(key);
      }
      continue;
    }
    const b = (base as unknown as Record<string, unknown>)[key];
    // Parsētais bloks normalizēts tāpat kā pārējie (noklusētie lauki) - salīdzināšana bez viltus atšķirībām.
    const pn = (mergeSourceBlocksWithDefaults({ [key]: p } as Partial<WorkspaceSourceBlocks>) as unknown as Record<string, unknown>)[key];
    let next: unknown = same(cur, b) ? pn : mergeSourceBlockFields(pn, cur, b);
    if (key === "cc_vin" && args.ccVinPolicy) {
      next = args.ccVinPolicy(next as WorkspaceSourceBlocks["cc_vin"], current.cc_vin);
    }
    if (!same(next, cur)) {
      out[key] = next;
      changed.push(key);
    }
  }
  return { blocks: out as unknown as WorkspaceSourceBlocks, changed };
}

/** PDF parsēšanas atbilde (maršruta / kodola `body`) - tikai lauki, ko vajag paziņojumam. */
export type VendorPdfParseBody = {
  ok?: boolean;
  error?: string;
  detail?: string;
  summary?: string;
  notes?: string[];
  applied?: string[];
  skipped?: { label: string; reason: string }[];
  patchedSourceBlocks?: Partial<WorkspaceSourceBlocks>;
  changedKeys?: string[];
};

/** Paziņojuma teksts pēc PDF parsēšanas (tas pats, ko pārlūks rādīja zem augšupielādes lauka). */
export function vendorPdfNoticeText(data: VendorPdfParseBody, fileName: string, opts: { deferApply?: boolean } = {}): string {
  const changedKeys = data.changedKeys ?? [];
  const canApply = Boolean(data.patchedSourceBlocks && changedKeys.length > 0);
  const dropped = (data.skipped ?? []).filter((s) => !s.reason.endsWith("already_filled") && s.reason !== "needs_confirm");
  const lines = [
    data.summary?.trim() || `„${fileName}” apstrādāts.`,
    canApply
      ? opts.deferApply
        ? `Nolasīts: ${changedKeys.join(", ")} (${data.applied?.length ?? 0} ieraksti). Ievieto ar pogu zemāk.`
        : `Aizpildīts: ${changedKeys.join(", ")} (${data.applied?.length ?? 0} ieraksti).`
      : "Jaunu rindu nebija - tabulas jau atbilst atskaitei.",
    dropped.length > 0
      ? `Neievietoti ${dropped.length}: ${dropped
          .slice(0, 3)
          .map((s) => `${s.label} (${s.reason})`)
          .join("; ")}.`
      : "",
    ...(data.notes ?? []).slice(0, 4),
  ];
  return lines.filter(Boolean).join(" ");
}
