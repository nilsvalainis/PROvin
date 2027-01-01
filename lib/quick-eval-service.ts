import "server-only";

import { quickEvalVehicleName } from "@/lib/quick-eval-v4";
import { copyQuickEvalCheckcarPhotosToOrder } from "@/lib/checkcar-import-server";
import { computeFreeSourceSeed } from "@/lib/admin-free-source-seed";
import { canonicalizeListingUrl, isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { quickEvalVinScanInput } from "@/lib/quick-eval-vin-scan";
import { recordSourceOutcomes } from "@/lib/source-health-store";
import { runSharedVinScan } from "@/lib/vin-scan/shared-scan";
import { vinScanSourceHealthOutcomes } from "@/lib/vin-scan/source-health-outcomes";
import { readOrderDraft, patchOrderDraft } from "@/lib/admin-order-draft-store";
import type { OrderDraftOrderEdits, OrderDraftWorkspaceBody } from "@/lib/admin-order-draft-types";
import { orderEditsEtag } from "@/lib/admin-order-edits-merge";
import { readOrderDraftSummaries } from "@/lib/admin-order-draft-summaries";
import {
  orderDraftWorkspaceToPersistBody,
  persistBodyToOrderDraftWorkspace,
} from "@/lib/admin-order-draft-workspace-merge";
import { paidProductLabel } from "@/lib/admin-customer-identity";
import { getCheckoutSessionDetail, listPaidCheckoutSessions } from "@/lib/admin-orders";
import {
  collectSourceBlockPhotoIdsFromWorkspace,
  readSourceBlockPhotoJpeg,
  writeSourceBlockPhotoJpeg,
} from "@/lib/admin-source-block-photo-store";
import { parseSourceBlockWipes } from "@/lib/admin-source-block-wipes";
import {
  createDefaultSourceBlocks,
  csddFormToPlainText,
  mergeSourceBlocksWithDefaults,
  tirgusFormToPlainText,
  vinRegistryBlockToPlainText,
  SOURCE_BLOCK_LABELS,
  type SourceBlockKey,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import { ltabBlockHasOnlyNoClaimTemplate } from "@/lib/ltab-auto-logic";
import { csddWithParsedRaw, ltabAutoTemplateAsEmpty, orderEditsFromQuickEval, quickEvalVehicleConflict } from "@/lib/quick-eval-transfer";
import { readVinScanSnapshot, writeVinScanSnapshot } from "@/lib/vin-scan/store";
import { emptyVinScanPlates } from "@/lib/vin-scan/plates";
import { getListingPeekById, listListingPeeks, type ListingPeekEntry } from "@/lib/listing-peek-store";
import {
  pickAutoImportPeek,
  quickEvalExpired,
  rankExportCandidates,
  vehicleKeys,
  type ExportCandidate,
  type QuickEvalMatchOrder,
  type QuickEvalMatchPeek,
} from "@/lib/quick-eval-match";
import { FREE_SOURCE_BLOCK_KEYS, importSourceBlocks, sourceBlockHasContent } from "@/lib/quick-eval-merge";
import {
  deleteQuickEval,
  emptyQuickEvalDoc,
  readQuickEval,
  updateQuickEval,
  type QuickEvalDoc,
} from "@/lib/quick-eval-store";

function emptyWorkspaceBody(): OrderDraftWorkspaceBody {
  return {
    sourceBlocks: createDefaultSourceBlocks(),
    iriss: "",
    apskatesPlāns: "",
    tehniskoRiskuAnalize: "",
    cenasAtbilstiba: "",
    previewConfirmed: false,
  };
}

// ── F2: bezmaksas avoti ───────────────────────────────────────────────

export const QUICK_EVAL_SEED_PART_BLOCKS: Record<string, SourceBlockKey[]> = {
  listing: ["tirgus", "listing_analysis"],
  csdd: ["csdd"],
  tjekbil: ["tjekbil"],
  mnt_ee: ["mnt_ee"],
  lkf_ee: ["lkf_ee"],
  carinfo: ["carinfo"],
};

function resetFreeBlocks(baseline: WorkspaceSourceBlocks, keys: readonly SourceBlockKey[]): WorkspaceSourceBlocks {
  const defaults = mergeSourceBlocksWithDefaults(null);
  const fresh: WorkspaceSourceBlocks = { ...baseline };
  for (const key of keys) {
    if (key === "csdd") {
      // PDF daļa (ja atkārtoti izmantota) paliek; API ielasa no jauna un tas atkal ir prioritārs.
      const c = { ...baseline.csdd };
      delete c.registry;
      delete c.conflicts;
      fresh.csdd = c;
    } else {
      (fresh as Record<SourceBlockKey, unknown>)[key] = defaults[key];
    }
  }
  return fresh;
}

/**
 * Bezmaksas avotu ielase ātrajam vērtējumam (CSDD, sludinājums, DK/EE/SE)
 * plus VIN SCAN ar to pašu izpildītāju un kešu kā VIN SCAN lapa (`runSharedVinScan`, avoti `defaultVinScanSourceIds`).
 * `refresh` ielasa visu no jauna; `only` – tikai vienu avotu (kartītes „Mēģināt vēlreiz”).
 * `skipVinScan` - automātika (`quick-eval-auto`) jau ņem svaigu (< 24 h) VIN SCAN momentuzņēmumu;
 * `vin` - VIN, ko automātika jau atrada pēc numurzīmes (CSDD ar atkārtojumiem).
 */
export async function seedQuickEval(
  peekId: string,
  opts: { refresh?: boolean; only?: string; skipVinScan?: boolean; vin?: string } = {},
): Promise<QuickEvalDoc | null> {
  const peek = await getListingPeekById(peekId);
  if (!peek) return null;
  const current = (await readQuickEval(peek.id)) ?? emptyQuickEvalDoc(peek.id);
  let baseline = current.sourceBlocks;
  if (opts.only && QUICK_EVAL_SEED_PART_BLOCKS[opts.only]) {
    baseline = resetFreeBlocks(baseline, QUICK_EVAL_SEED_PART_BLOCKS[opts.only]!);
  } else if (opts.refresh) {
    baseline = resetFreeBlocks(baseline, FREE_SOURCE_BLOCK_KEYS);
  }
  const doScan = (!opts.only || opts.only === "vin_scan") && !opts.skipVinScan;
  const seedPromise =
    opts.only === "vin_scan"
      ? Promise.resolve(null)
      : computeFreeSourceSeed(baseline, { vin: peek.vin, listingUrl: peek.listingUrl });
  const seeded = await seedPromise;
  const knownVin = isValidVin(normalizeVin(opts.vin ?? "")) ? normalizeVin(opts.vin ?? "") : "";
  const vin = seeded?.resolvedVin || knownVin || current.vin || (isValidVin(normalizeVin(peek.vin ?? "")) ? normalizeVin(peek.vin ?? "") : "");
  const blocksForScan = seeded?.blocks ?? current.sourceBlocks;
  // Tas pats izpildītājs, avotu saraksts un kešs pēc VIN kā VIN SCAN / «Ātrā pārbaude» lapā.
  const scanInput =
    doScan && vin && isValidVin(vin)
      ? quickEvalVinScanInput({
          vin,
          listingUrl: peek.listingUrl,
          registrationNumber: blocksForScan.csdd.registry?.data?.registrationNumber || blocksForScan.csdd.registrationNumber,
        })
      : null;
  const shared = scanInput
    ? await runSharedVinScan({ ...scanInput, force: Boolean(opts.refresh || opts.only === "vin_scan") }).catch(() => null)
    : null;
  if (shared?.scanned.length) {
    await recordSourceOutcomes(vinScanSourceHealthOutcomes(shared.scanned)).catch(() => undefined);
  }
  const scan = shared?.indicators ?? null;
  const now = new Date().toISOString();
  return updateQuickEval(peek.id, (doc) => {
    const parts = seeded ? { ...(opts.only ? doc.seed?.parts : {}), ...seeded.parts } : doc.seed?.parts ?? {};
    const sourceAt = { ...(doc.sourceAt ?? {}) };
    if (seeded) for (const k of Object.keys(seeded.parts)) if (!opts.only || k === opts.only) sourceAt[k] = now;
    return {
      ...doc,
      vin: vin || doc.vin,
      sourceBlocks: seeded ? seeded.blocks : doc.sourceBlocks,
      seed: { at: now, parts },
      sourceAt,
      ...(scan ? { vinScan: { at: now, indicators: scan } } : {}),
    };
  });
}

export async function setQuickEvalLtabMark(peekId: string, mark: "clean" | "claims" | null): Promise<QuickEvalDoc | null> {
  return updateQuickEval(peekId, (doc) => {
    const next = { ...doc };
    if (mark) next.ltab = { at: new Date().toISOString(), mark };
    else delete next.ltab;
    return next;
  });
}

export async function setQuickEvalCcVin(peekId: string, count: number | null, error?: string): Promise<QuickEvalDoc | null> {
  return updateQuickEval(peekId, (doc) => ({
    ...doc,
    ccVin: { at: new Date().toISOString(), count, ...(error ? { error } : {}) },
  }));
}

// ── F5: eksports uz pasūtījumu ───────────────────────────────────────

export type QuickEvalExportResult =
  | { ok: true; copied: SourceBlockKey[]; conflicts: SourceBlockKey[] }
  | { ok: false; error: string };

/** Nokopē source-block foto no avota darbiem uz mērķa pasūtījumu (citādi tos izdzēstu kā bāreņus). */
async function copyPhotos(fromSessionIds: string[], toSessionId: string, blocks: WorkspaceSourceBlocks, keys: SourceBlockKey[]) {
  if (fromSessionIds.length === 0 || keys.length === 0) return;
  const picked: Record<string, unknown> = {};
  for (const k of keys) picked[k] = blocks[k];
  const ids = collectSourceBlockPhotoIdsFromWorkspace({ sourceBlocks: picked });
  for (const photoId of ids) {
    for (const from of fromSessionIds) {
      if (from === toSessionId) continue;
      const buf = await readSourceBlockPhotoJpeg(from, photoId).catch(() => null);
      if (!buf) continue;
      await writeSourceBlockPhotoJpeg(toSessionId, photoId, buf).catch((err) => {
        console.warn("[quick-eval] photo copy failed", { from, toSessionId, photoId, err });
      });
      break;
    }
  }
}

/**
 * Ieliek avotu blokus (un, ja vajag, tukšos `orderEdits` laukus) pasūtījumā. Neko neaizvieto: aizpildīts bloks/lauks paliek.
 * Raksta ar revīzijas sargu (nevis `force`): ja pa to laiku kāds saglabājis, lasa vēlreiz un mēģina vēlreiz (1 reizi).
 */
export async function importBlocksIntoOrder(
  sessionId: string,
  incoming: WorkspaceSourceBlocks,
  opts: {
    keys?: readonly SourceBlockKey[];
    photoSessions?: string[];
    /** Atgriež `orderEdits` laukus, ko pievienot (pēc pašreizējām vērtībām). */
    orderEdits?: (prev: OrderDraftOrderEdits) => OrderDraftOrderEdits;
  } = {},
): Promise<QuickEvalExportResult & { orderEdits?: string[] }> {
  let lastError = "patch_failed";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const prev = await readOrderDraft(sessionId);
    const baseline = prev?.workspace ?? emptyWorkspaceBody();
    // Automātikas LTAB šablons «nav atlīdzību» nav rokas teksts: īstu izziņu drīkst likt tā vietā.
    const target = mergeSourceBlocksWithDefaults(baseline.sourceBlocks);
    const targetBlocks = sourceBlockHasContent(incoming, "ltab") && !ltabBlockHasOnlyNoClaimTemplate(incoming.ltab) ? ltabAutoTemplateAsEmpty(target) : target;
    const result = importSourceBlocks(targetBlocks, incoming, {
      keys: opts.keys,
      wipes: parseSourceBlockWipes(baseline.sourceBlockWipes),
    });
    const conflicts = result.conflicts.map((c) => c.key);
    const edits = opts.orderEdits?.(prev?.orderEdits ?? {}) ?? {};
    const editKeys = Object.keys(edits);
    if (!result.changed && editKeys.length === 0) return { ok: true, copied: [], conflicts };
    if (result.changed) await copyPhotos(opts.photoSessions ?? [], sessionId, result.blocks, result.copied);
    const workspace = result.changed
      ? persistBodyToOrderDraftWorkspace(
          { ...orderDraftWorkspaceToPersistBody(baseline), sourceBlocks: result.blocks },
          baseline.pdfVisibility,
          baseline.pdfBannerInclude,
          baseline.manualBanners,
        )
      : undefined;
    const rev = prev?.workspaceRevision ?? 0;
    const patched = await patchOrderDraft(
      sessionId,
      { ...(workspace ? { workspace } : {}), ...(editKeys.length ? { orderEdits: edits } : {}) },
      {
        ...(workspace && rev > 0 ? { expectedWorkspaceRevision: rev } : {}),
        ...(editKeys.length && prev ? { expectedOrderEditsEtag: orderEditsEtag(prev.orderEdits ?? {}) } : {}),
      },
    );
    if (patched.ok) return { ok: true, copied: result.copied, conflicts, ...(editKeys.length ? { orderEdits: editKeys } : {}) };
    lastError = patched.error ?? "patch_failed";
    if (lastError !== "stale_revision" && lastError !== "stale_order_edits") break;
  }
  return { ok: false, error: lastError };
}

function photoSessionsOf(doc: QuickEvalDoc): string[] {
  return [...new Set((doc.reusedFrom ?? []).map((r) => r.fromId).filter((id) => !id.startsWith("qe:")))];
}

/** LTAB atzīme no ātrā vērtējuma → LTAB bloka komentārs pasūtījumā (tikai, ja tur tukšs). */
function withLtabMark(doc: QuickEvalDoc): WorkspaceSourceBlocks {
  // Tikai automātikas šablons «nav atlīdzību» nav rokas teksts (23.12: iepriekš tas bloķēja jauno izziņu).
  if (!doc.ltab || (doc.sourceBlocks.ltab.comments.trim() && !ltabBlockHasOnlyNoClaimTemplate(doc.sourceBlocks.ltab))) return doc.sourceBlocks;
  const base = ltabAutoTemplateAsEmpty(doc.sourceBlocks);
  const d = new Date(doc.ltab.at);
  const when = Number.isFinite(d.getTime()) ? d.toLocaleDateString("lv-LV", { timeZone: "Europe/Riga" }) : "";
  const text = `LTAB pārbaudīts ātrajā vērtējumā${when ? ` (${when})` : ""}: ${doc.ltab.mark === "clean" ? "zaudējumu nav" : "ir zaudējumi"}.`;
  return { ...base, ltab: { ...base.ltab, comments: text } };
}

export type QuickEvalOrderContext = { vin?: string | null; listingUrl?: string | null; licensePlate?: string | null };

/** Pasūtījuma VIN un sludinājuma saite, ja izsaucējs tos nezina (manuālais eksports). Kļūda = nav zināms. */
async function orderContextOf(sessionId: string): Promise<QuickEvalOrderContext> {
  const row = await getCheckoutSessionDetail(sessionId).catch(() => null);
  return { vin: row?.vin ?? null, listingUrl: row?.listingUrl ?? null };
}

export async function exportQuickEvalToOrder(
  peekId: string,
  sessionId: string,
  mode: "auto" | "manual",
  ctx?: QuickEvalOrderContext,
): Promise<QuickEvalExportResult> {
  const doc = await readQuickEval(peekId);
  if (!doc) return { ok: false, error: "no_quick_eval_data" };
  const peek = await getListingPeekById(peekId);
  const order = ctx ?? (await orderContextOf(sessionId));
  const existing = await readOrderDraft(sessionId).catch(() => null);
  // Cits auto (VIN/numurs nesakrīt) - nekad nesaista (bijusi kļūda: pasūtījumam piesaistīts cits auto).
  if (peek && quickEvalVehicleConflict([order.vin, order.licensePlate, existing?.orderEdits?.vin, existing?.orderEdits?.licensePlate], { vin: peek.vin, doc })) {
    return { ok: false, error: "vin_mismatch" };
  }
  const blocks = withLtabMark({ ...doc, sourceBlocks: { ...doc.sourceBlocks, csdd: csddWithParsedRaw(doc.sourceBlocks.csdd) } });
  const r = await importBlocksIntoOrder(sessionId, blocks, {
    photoSessions: photoSessionsOf(doc),
    orderEdits: (prev) => (peek ? orderEditsFromQuickEval({ prev, paid: order, peek, doc }) : {}),
  });
  if (!r.ok) return r;
  await carryVinScan(doc, order).catch((err) => console.warn("[quick-eval] vin scan carry failed", { sessionId, err }));
  // CheckCar.vin foto (pārlūka imports) glabājas ātrā vērtējuma cc_vin krātuvē - līdzi uz pasūtījumu.
  if (r.copied.includes("cc_vin")) {
    await copyQuickEvalCheckcarPhotosToOrder(doc.peekId, sessionId, blocks.cc_vin).catch((err) => {
      console.warn("[quick-eval] checkcar photo copy failed", { sessionId, err });
    });
  }
  await updateQuickEval(doc.peekId, (d) => ({
    ...d,
    exports: [
      ...(d.exports ?? []).filter((e) => e.sessionId !== sessionId),
      { sessionId, at: new Date().toISOString(), mode, copied: r.copied, conflicts: r.conflicts },
    ],
  }));
  return r;
}

/** VIN SCAN momentuzņēmums pāriet uz pasūtījumu (kopīgā krātuve pēc VIN); esošu, jaunāku nepārraksta. */
async function carryVinScan(doc: QuickEvalDoc, order: QuickEvalOrderContext): Promise<void> {
  const vin = [doc.vin, order.vin].map((v) => normalizeVin(String(v ?? ""))).find((v) => isValidVin(v));
  if (!vin || !doc.vinScan?.indicators.length) return;
  if (await readVinScanSnapshot(vin)) return;
  await writeVinScanSnapshot({ vin, plates: emptyVinScanPlates(), scannedAt: doc.vinScan.at, indicators: doc.vinScan.indicators });
}

async function matchPeek(peek: ListingPeekEntry, doc: QuickEvalDoc | null): Promise<QuickEvalMatchPeek> {
  return {
    id: peek.id,
    email: peek.email,
    phone: peek.phone,
    createdAt: peek.createdAt,
    vehicle: vehicleKeys(peek.vin, doc?.vin, doc?.sourceBlocks.csdd.registrationNumber, doc?.sourceBlocks.csdd.vin),
    exportedTo: (doc?.exports ?? []).map((e) => e.sessionId),
    listingUrl: canonicalizeListingUrl(peek.listingUrl),
  };
}

/**
 * Stripe webhook: ja klients ar to pašu e-pastu jau saņēma ātro vērtējumu par šo VIN,
 * vērtējuma dati automātiski pāriet uz pasūtījumu (pirms bezmaksas ielases, lai tā neko neatkārto).
 */
export async function autoImportQuickEvalForPaidOrder(
  sessionId: string,
  order: { vin?: string | null; email?: string | null; listingUrl?: string | null; licensePlate?: string | null; linkEmail?: string | null },
): Promise<{ peekId: string; result: QuickEvalExportResult } | null> {
  const orderVehicle = vehicleKeys(order.vin, order.licensePlate);
  const emails = [order.email, order.linkEmail].map((e) => String(e ?? "").trim().toLowerCase()).filter(Boolean);
  const listing = canonicalizeListingUrl(order.listingUrl ?? "");
  // Bez VIN pietiek ar to pašu sludinājuma saiti (+ e-pastu); VIN, ja zināms, nedrīkst nesakrist.
  if (emails.length === 0 || (orderVehicle.size === 0 && !listing)) return null;
  const peeks = (await listListingPeeks(500)).filter((p) => emails.includes(p.email.trim().toLowerCase()));
  const candidates: QuickEvalMatchPeek[] = [];
  for (const p of peeks) {
    const doc = await readQuickEval(p.id);
    if (doc) candidates.push(await matchPeek(p, doc));
  }
  const hit = pickAutoImportPeek(
    { id: sessionId, createdMs: Date.now(), emails, phones: [], vehicle: orderVehicle, listingUrls: listing ? [listing] : [] },
    candidates,
  );
  if (!hit) return null;
  const result = await exportQuickEvalToOrder(hit.id, sessionId, "auto", { vin: order.vin, listingUrl: order.listingUrl, licensePlate: order.licensePlate });
  return { peekId: hit.id, result };
}

export type QuickEvalCandidateView = ExportCandidate & { email: string | null; vin: string | null; name: string | null; product: string };

export async function listQuickEvalExportCandidates(peekId: string): Promise<QuickEvalCandidateView[]> {
  const peek = await getListingPeekById(peekId);
  if (!peek) return [];
  const [doc, paidAll] = await Promise.all([readQuickEval(peek.id).catch(() => null), listPaidCheckoutSessions()]);
  const paid = paidAll.filter((r) => !r.isDemo && r.checkoutLine !== "provin_select");
  const drafts = await readOrderDraftSummaries(paid.map((r) => r.id)).catch(() => new Map());
  const orders: QuickEvalMatchOrder[] = paid.map((r) => {
    const d = drafts.get(r.id);
    return {
      id: r.id,
      createdMs: r.created < 1_000_000_000_000 ? r.created * 1000 : r.created,
      emails: [r.customerEmail, d?.customerEmail],
      phones: [d?.customerPhone],
      vehicle: vehicleKeys(r.vin, d?.vin),
    };
  });
  const ranked = rankExportCandidates(await matchPeek(peek, doc), orders).slice(0, 8);
  return ranked.map((c) => {
    const row = paid.find((r) => r.id === c.id);
    const d = drafts.get(c.id);
    return { ...c, email: row?.customerEmail ?? null, vin: d?.vin ?? row?.vin ?? null, name: d?.customerName ?? null, product: paidProductLabel({ checkoutLine: row?.checkoutLine, amountTotalCents: row?.amountTotal }) };
  });
}

// ── 30 dienu glabāšana ─────────────────────────────────────────────

export async function cleanupExpiredQuickEvals(now = Date.now()): Promise<{ checked: number; deleted: number }> {
  const peeks = await listListingPeeks(500);
  let deleted = 0;
  let checked = 0;
  for (const p of peeks) {
    if (!quickEvalExpired(p.createdAt, false, now)) continue;
    const doc = await readQuickEval(p.id);
    if (!doc) continue;
    checked += 1;
    if (quickEvalExpired(p.createdAt, (doc.exports ?? []).length > 0, now)) {
      await deleteQuickEval(p.id);
      deleted += 1;
    }
  }
  return { checked, deleted };
}

// ── F4: AI konteksts un īss kopsavilkums ──────────────────────────────

export function quickEvalPlainContext(doc: QuickEvalDoc | null): string {
  if (!doc) return "";
  const b = doc.sourceBlocks;
  const parts: string[] = [];
  const csdd = csddFormToPlainText(b.csdd).trim();
  if (csdd) parts.push(`CSDD reģistrs:\n${csdd}`);
  const tirgus = tirgusFormToPlainText(b.tirgus).trim();
  if (tirgus) parts.push(`Sludinājuma vēsture:\n${tirgus}`);
  for (const key of ["tjekbil", "mnt_ee", "lkf_ee", "carinfo", "finnik", "traficom_fi"] as const) {
    const t = vinRegistryBlockToPlainText(b[key], { omitRaw: true }).trim();
    if (t) parts.push(`${SOURCE_BLOCK_LABELS[key]}:\n${t}`);
  }
  return parts.join("\n\n").slice(0, 12_000);
}

export async function quickEvalAiContextForPeek(peekId: string): Promise<string> {
  if (!peekId.trim()) return "";
  const [doc, peek] = await Promise.all([readQuickEval(peekId).catch(() => null), getListingPeekById(peekId).catch(() => null)]);
  // Tas pats nosaukums, ko rāda galvene: CARFAX priekšskata modelis AI ievadē nedrīkst uzvarēt sludinājumu.
  const { title } = quickEvalVehicleName({ csdd: doc?.sourceBlocks.csdd, rows: doc?.vinScan?.indicators ?? [], listingUrl: canonicalizeListingUrl(peek?.listingUrl ?? "") });
  return [title ? `Auto: ${title}` : "", quickEvalPlainContext(doc)].filter(Boolean).join("\n\n");
}

export type QuickEvalBlockSummary = { key: SourceBlockKey; label: string; text: string };

const REGISTRY_KEYS = new Set<SourceBlockKey>(["tjekbil", "mnt_ee", "lkf_ee", "carinfo", "finnik", "traficom_fi"]);

/** Īss, lasāms kopsavilkums kartītei (bez rediģēšanas, lai UI paliek viegls). */
export function quickEvalBlockSummaries(doc: QuickEvalDoc | null): QuickEvalBlockSummary[] {
  if (!doc) return [];
  const b = doc.sourceBlocks;
  const out: QuickEvalBlockSummary[] = [];
  for (const key of Object.keys(SOURCE_BLOCK_LABELS) as SourceBlockKey[]) {
    if (!sourceBlockHasContent(b, key)) continue;
    let text = "";
    if (key === "csdd") text = csddFormToPlainText(b.csdd);
    else if (key === "tirgus") text = tirgusFormToPlainText(b.tirgus);
    else if (REGISTRY_KEYS.has(key)) text = vinRegistryBlockToPlainText(b[key as "tjekbil"], { omitRaw: true });
    else if (key === "listing_analysis") text = String(b.listing_analysis.listingPasteRaw ?? "");
    else text = "Dati ir (atkārtoti izmantoti no iepriekšējā darba).";
    text = text.trim();
    if (!text) continue;
    out.push({ key, label: SOURCE_BLOCK_LABELS[key], text: text.length > 900 ? `${text.slice(0, 900)}…` : text });
  }
  return out;
}
