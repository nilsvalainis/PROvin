import { notFound } from "next/navigation";
import { after } from "next/server";
import { AdminQuickEvalCheckcarSection, quickEvalHasCheckcarImport } from "@/components/admin/AdminQuickEvalCheckcarSection";
import { AdminDealerForecastRow } from "@/components/admin/AdminDealerForecastRow";
import type { QuickEvalMoreData } from "@/components/admin/AdminQuickEvalMore";
import { AdminQuickEvalPage, type QuickEvalOfferOption, type QuickEvalPageProps } from "@/components/admin/AdminQuickEvalPage";
import type { VinScanV4Row } from "@/components/admin/vin-scan-v4/AdminVinScanV4";
import { requireAdminPage } from "@/lib/admin-auth";
import { adminOrderHref, paidProductLabel } from "@/lib/admin-customer-identity";
import { listPaidCheckoutSessions } from "@/lib/admin-orders";
import { buildCountryTimelineSegments } from "@/lib/admin-pro-overview-bars";
import { countryLabelToIso2 } from "@/lib/country-names-lv";
import { isSmtpConfigured } from "@/lib/email/send-transactional";
import { listingPeekReminderDue } from "@/lib/listing-peek-reminder";
import { buildListingPeekLibrary } from "@/lib/listing-peek-library";
import { getListingPeekById, listListingPeeks, updateListingPeekStatus, type ListingPeekEntry } from "@/lib/listing-peek-store";
import { readLtabAutoStatus } from "@/lib/ltab-auto-store";
import { readMessageTemplatesDoc } from "@/lib/messages/message-templates-store";
import { canonicalizeListingUrl, isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { AUDIT_PRICE_CENTS, DEALER_CATALOG_CENTS, formatEurFromCents } from "@/lib/order-upsell";
import { refreshQuickEvalSmartId } from "@/lib/quick-eval-auto";
import { dropBrandLevelSafetyGateFlags, quickEvalRelayRef, type QuickEvalAutoStatus } from "@/lib/quick-eval-auto-core";
import { quickEvalContextFacts } from "@/lib/quick-eval-context";
import { csddCardFacts, type CardFact } from "@/lib/quick-eval-cards";
import { buildCompactCards, quickEvalCsddFailed, withoutRecallFlags, withoutRecalls } from "@/lib/quick-eval-compact";
import { listQuickEvalExportCandidates } from "@/lib/quick-eval-service";
import { readQuickEval, type QuickEvalDoc } from "@/lib/quick-eval-store";
import {
  buildAutoSignals,
  buildQuickEvalIdentTiles,
  buildQuickEvalLtabView,
  detectMileageDrops,
  distinctMileagePoints,
  emptySignalsState,
  listingSpecsNeedRefresh,
  toDdMmYyyy,
  type QuickEvalCountrySegment,
} from "@/lib/quick-eval-summary";
import { hasAnyAdminAiProviderKey } from "@/lib/admin-ai-dispatch";
import { autoQuickEvalComment, quickEvalVehicleFacts, refreshQuickEvalListingSpecs } from "@/lib/quick-eval-summary-server";
import { QUICK_EVAL_STEPS, quickEvalBasics, quickEvalCommentTask, quickEvalDraft, quickEvalBoughtLabel, quickEvalSources, quickEvalStepsDone, sortQuickEvalPeeks } from "@/lib/quick-eval-view";
import { csddWithParsedRaw } from "@/lib/quick-eval-transfer";
import { mergeQuickEvalVinScan } from "@/lib/quick-eval-vin-scan";
import { heardAboutDisplayLabel } from "@/lib/stripe-session";
import { buildCountryTimeline } from "@/lib/vehicle-country-timeline";
import { findVinHistory } from "@/lib/vin-history";
import { readVinScanSnapshot } from "@/lib/vin-scan/store";
import { collectWorkspaceCountryTimeline } from "@/lib/workspace-country-timeline";

export const dynamic = "force-dynamic";

const AUTO_LABEL = { none: "Nav palaista", running: "Ielasa", ready: "Gatava", error: "Kļūda" } as const;

export default async function QuickEvalDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ atgadinat?: string; pabeigt?: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  let peek = await getListingPeekById(decodeURIComponent(id));
  if (!peek) notFound();
  // Atverot jaunu vērtējumu, tas automātiski kļūst «procesā».
  if (peek.status === "new") {
    peek = (await updateListingPeekStatus(peek.id, "in_progress").catch(() => null)) ?? { ...peek, status: "in_progress" };
  }
  // e.csdd / LTAB rezultāts varēja pienākt pa šo laiku (atzvans) - ievieto un pārrēķina (releju nesauc).
  if (await refreshQuickEvalSmartId(peek.id, { startIfActive: false }).catch(() => false)) {
    console.info("[quick-eval] smart-id results applied", { peekId: peek.id.slice(0, 8) });
  }
  const now = Date.now();
  const listingUrl = canonicalizeListingUrl(peek.listingUrl);
  const [doc, all, templates, ltabAuto] = await Promise.all([
    readQuickEval(peek.id),
    listListingPeeks(200).catch(() => []),
    readMessageTemplatesDoc({ fresh: true }).catch(() => null),
    readLtabAutoStatus(quickEvalRelayRef(peek.id)).catch(() => null),
  ]);
  const scanVin = normalizeVin(doc?.vin || peek.vin || "");
  // Kopīgais VIN SCAN kešs pēc VIN: userscript importi un «Ātrajā pārbaudē» palaistie avoti redzami arī šeit.
  const sharedScan = isValidVin(scanVin) ? await readVinScanSnapshot(scanVin).catch(() => null) : null;
  const vinScan = mergeQuickEvalVinScan(doc?.vinScan ?? null, sharedScan);
  // e.csdd nobraukums, kas saglabāts tikai kā RAW (vecie ieraksti), grafikā un sarakstā tik un tā jāredz.
  const docView = doc ? { ...doc, sourceBlocks: { ...doc.sourceBlocks, csdd: csddWithParsedRaw(doc.sourceBlocks.csdd) } } : doc;
  const b = quickEvalBasics({ peek, doc: docView, listingUrl, vinScan, now });
  const blocks = doc?.sourceBlocks;
  const summary = doc?.summary;
  const autoStatus = doc?.auto ?? null;
  // ES Safety Gate markas līmeņa brīdinājums nav šī auto karogs.
  const flags = withoutRecallFlags(dropBrandLevelSafetyGateFlags(autoStatus?.flags ?? [], b.v4.rows));
  const rows = withoutRecalls(b.v4.rows);
  const points = distinctMileagePoints(b.points);
  const drops = detectMileageDrops(points);
  const ltab = buildQuickEvalLtabView({
    mark: doc?.ltab?.mark ?? (ltabAuto?.state === "claims" ? "claims" : ltabAuto?.state === "no_claims" ? "clean" : null),
    rows: blocks?.ltab.rows ?? [],
    certificateClaims: ltabAuto?.certificate?.claims ?? blocks?.ltab.certificate?.claims ?? [],
  });

  // Sludinājuma parametrus lapa negaida: rāda saglabātos, trūkstošos ielasa pēc atbildes nākamajai atvēršanai.
  if (listingUrl && peek.status !== "completed" && listingSpecsNeedRefresh(summary?.listingSpecs, now)) {
    const peekId = peek.id;
    after(() => refreshQuickEvalListingSpecs(peekId, listingUrl).catch(() => undefined));
  }

  const queue = sortQuickEvalPeeks(all.filter((e) => e.status === "new" || e.status === "in_progress" || e.id === peek!.id));
  const waiting = queue.filter((e) => e.id !== peek!.id);
  const nav = await neighbours(queue, peek.id, now);
  const vehicle = doc ? quickEvalVehicleFacts(doc, listingUrl) : null;
  const sources = quickEvalSources(b.cards, rows);
  const csddFacts: CardFact[] = blocks ? csddCardFacts(blocks.csdd, peek.vin ?? "", now) : [];
  const problems = summary?.problems ?? null;

  const more: QuickEvalMoreData = {
    peekId: peek.id,
    vin: b.vin,
    scanVin: isValidVin(scanVin) ? scanVin : "",
    sources,
    scanned: Boolean(vinScan),
    ltabMark: doc?.ltab?.mark ?? null,
    ccVin: doc?.ccVin ? { at: doc.ccVin.at, count: doc.ccVin.count } : null,
    checkcar: blocks ? <AdminQuickEvalCheckcarSection peekId={peek.id} block={blocks.cc_vin} /> : null,
    hasCheckcar: quickEvalHasCheckcarImport(blocks?.cc_vin),
    ident: buildQuickEvalIdentTiles({
      csddSource: vehicle?.fromCsddApi ? "CSDD API" : "CSDD",
      engineValue: engineText(vehicle?.fp),
      engineCode: vehicle?.engineCode ?? "",
      engineCodeSource: vehicle?.engineCodeSource ?? "",
      engineCodeGuess: problems?.engineCodeGuess,
      csddYear: csddFacts.find((f) => f.label === "Izlaiduma gads")?.value ?? "",
      listingSpecs: { ...(problems?.listingSpecs ?? {}), ...(summary?.listingSpecs?.specs ?? {}) },
      listingUrl,
      rowYears: b.v4.rows.flatMap((r) => (r.status === "found" && r.vehicle?.year ? [{ id: r.id, label: r.label, year: r.vehicle.year }] : [])),
    }),
    csddFacts,
    engineCode: vehicle?.engineCode ?? "",
    problems,
    client: {
      email: peek.email,
      phone: peek.phone,
      createdAt: peek.createdAt,
      heardAbout: peek.heardAbout ? (heardAboutDisplayLabel(peek.heardAbout, "lv") ?? "") : "",
      listingUrl: peek.listingUrl,
      previousListingUrls: peek.previousListingUrls ?? [],
    },
    photos: peek.photos ?? [],
    auto: autoStatus ? { steps: autoStatus.steps, error: autoStatus.error, cacheHit: autoStatus.cacheHit } : null,
    autoLabel: AUTO_LABEL[b.autoView],
    canRetryAuto: b.autoView === "error" || b.autoView === "none",
    forecast: b.vin ? <AdminDealerForecastRow variant="ios" make={b.title} year={b.year || null} vin={b.vin} /> : null,
    exports: (doc?.exports ?? []).map(({ sessionId, at, mode }) => ({ sessionId, at, mode })),
    log: eventLog(peek, doc),
    // Abi skenē visus pasūtījumus - lapa tos negaida.
    candidates: listQuickEvalExportCandidates(peek.id).catch(() => []),
    vinHistory: findVinHistory([peek.vin, doc?.vin, blocks?.csdd.registrationNumber, blocks?.csdd.vin], { peekId: peek.id }).catch(() => []),
  };

  const bought = await boughtOrder(doc);
  const stored = summary?.comment;
  const library = buildListingPeekLibrary(templates);
  // Komentāra vēl nav (vērtējums no laika pirms automātikas vai tikai piedāvājuma teksts): uzraksta fonā, lapa to sagaida.
  const comment = quickEvalCommentTask({ peek, doc, basics: b, library, hasAi: hasAnyAdminAiProviderKey(), now });
  if (comment === "due") {
    const peekId = peek.id;
    after(() => autoQuickEvalComment(peekId).catch(() => undefined));
  }
  const props: QuickEvalPageProps = {
    now,
    car: { title: b.title, year: b.year, vin: b.vin, plate: b.plate },
    peek: {
      id: peek.id,
      email: peek.email,
      phone: peek.phone,
      listingUrl,
      createdAt: peek.createdAt,
      status: peek.status,
      closedReason: peek.closedReason ?? null,
      sent: peek.comment && peek.commentSentAt ? { text: peek.comment, at: peek.commentSentAt, via: peek.commentVia ?? "email" } : null,
    },
    state: b.state,
    sourcesPending: b.cards.some((c) => c.tone === "pending"),
    steps: { done: quickEvalStepsDone(autoStatus), total: QUICK_EVAL_STEPS.length },
    noBasis: b.state !== "loading" && !b.hasBasis,
    commentPending: comment !== "no",
    csddFailed: b.state !== "loading" && quickEvalCsddFailed(sources.data, sources.empty),
    cards: buildCompactCards({ sources, csdd: docView?.sourceBlocks.csdd ?? null, tirgus: blocks?.tirgus ?? null, ltab, loading: b.state === "loading" }),
    points,
    hasInspections: b.hasInspections,
    drops,
    ltab,
    countries: countrySegments(docView, b.v4.rows),
    autoSignals: buildAutoSignals({ drops, ltab, flags, problems: problems?.lines ?? [], noReadings: b.points.length === 0, context: quickEvalContextFacts({ rows: b.v4.rows, points, tirgus: blocks?.tirgus ?? null, ccVinCount: doc?.ccVin?.count ?? null, hasCsdd: Boolean(b.v4.csdd) }) }),
    signalsState: summary?.signals ?? emptySignalsState(),
    draft: quickEvalDraft(peek, stored, library),
    offer: summary?.offer ?? "audits",
    offers: offerOptions(autoStatus),
    library,
    smtpOk: isSmtpConfigured(),
    remindable: listingPeekReminderDue(peek, { bought: Boolean(bought) }, now),
    openSheet: await openSheetOf(searchParams),
    nav: { ...nav, nextWaitingId: waiting[0]?.id ?? null },
    bought,
    more,
    scan: { rows: rows as unknown as VinScanV4Row[], csdd: b.v4.csdd, csddNotLv: b.v4.csddNotLv, title: b.title, year: b.year, at: vinScan?.at ?? "" },
  };
  return <AdminQuickEvalPage key={peek.id} {...props} />;
}

async function openSheetOf(searchParams: Promise<{ atgadinat?: string; pabeigt?: string }> | undefined): Promise<"atgadinat" | "pabeigt" | undefined> {
  const sp = searchParams ? await searchParams : undefined;
  return sp?.atgadinat === "1" ? "atgadinat" : sp?.pabeigt === "1" ? "pabeigt" : undefined;
}

function engineText(fp: ReturnType<typeof quickEvalVehicleFacts>["fp"] | undefined): string {
  const cm3 = Number.parseInt(fp?.engineDisplacementCm3 ?? "", 10);
  return [
    [Number.isFinite(cm3) && cm3 > 0 ? (cm3 / 1000).toFixed(1) : "", (fp?.fuelType ?? "").toLowerCase()].filter(Boolean).join(" "),
    fp?.enginePowerKw ? `${fp.enginePowerKw} kW` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

function offerOptions(auto: QuickEvalAutoStatus | null): QuickEvalOfferOption[] {
  const reasons = (product: "audits" | "dealer") => (auto?.recommendations ?? []).filter((r) => r.product === product).map((r) => r.text);
  return [
    { id: "audits", title: "AUDITS", price: formatEurFromCents(AUDIT_PRICE_CENTS), reasons: reasons("audits") },
    { id: "dealer", title: "Dīlera dati", price: formatEurFromCents(DEALER_CATALOG_CENTS), reasons: reasons("dealer") },
    { id: "none", title: "Bez piedāvājuma", price: "", reasons: [] },
  ];
}

/** Valstu periodi: avotu bloki (kā pasūtījuma laika joslā) + VIN SCAN rindu nobraukums ar valsti. */
function countrySegments(doc: QuickEvalDoc | null, rows: ReturnType<typeof quickEvalBasics>["v4"]["rows"]): QuickEvalCountrySegment[] {
  const entries = [
    ...(doc ? collectWorkspaceCountryTimeline(doc.sourceBlocks) : []),
    ...rows
      .filter((r) => r.status === "found")
      .flatMap((r) => (r.mileage ?? []).map((m) => ({ date: toDdMmYyyy(m.date), country: (m.country || r.country || "").trim() })))
      .filter((e) => e.date && e.country),
  ];
  return buildCountryTimelineSegments(buildCountryTimeline(entries)).map((sg) => ({
    country: sg.country,
    code: countryLabelToIso2(sg.country) ?? sg.country.slice(0, 3).toUpperCase(),
    startMs: sg.startMs,
    endMs: sg.endMs,
    yearLabel: sg.yearLabel,
  }));
}

async function neighbours(queue: ListingPeekEntry[], id: string, now: number) {
  const i = queue.findIndex((e) => e.id === id);
  const name = async (e: ListingPeekEntry | undefined) => {
    if (!e) return null;
    const doc = await readQuickEval(e.id).catch(() => null);
    return { id: e.id, title: quickEvalBasics({ peek: e, doc, listingUrl: canonicalizeListingUrl(e.listingUrl), now }).title };
  };
  const [prev, next] = await Promise.all([name(i > 0 ? queue[i - 1] : undefined), name(i >= 0 ? queue[i + 1] : undefined)]);
  return { prev, next };
}

/** Vērtējums jau pārnests uz apmaksātu pasūtījumu. */
async function boughtOrder(doc: QuickEvalDoc | null): Promise<QuickEvalPageProps["bought"]> {
  const ids = (doc?.exports ?? []).map((e) => e.sessionId);
  if (!ids.length) return null;
  const row = (await listPaidCheckoutSessions().catch(() => [])).find((r) => ids.includes(r.id));
  if (!row) return null;
  const product = paidProductLabel({ checkoutLine: row.checkoutLine, amountTotalCents: row.amountTotal });
  return {
    label: quickEvalBoughtLabel(product),
    product,
    at: new Date(row.created < 1_000_000_000_000 ? row.created * 1000 : row.created).toISOString(),
    price: typeof row.amountTotal === "number" ? formatEurFromCents(row.amountTotal) : "",
    href: adminOrderHref({ id: row.id, checkoutLine: row.checkoutLine }),
  };
}

function eventLog(peek: ListingPeekEntry, doc: QuickEvalDoc | null): QuickEvalMoreData["log"] {
  return [
    { at: peek.createdAt, text: "Pieteikums saņemts" },
    ...(doc?.seed?.at ? [{ at: doc.seed.at, text: "Avoti ielasīti" }] : []),
    ...(doc?.reusedFrom ?? []).map((r) => ({ at: r.at, text: `Pārnesti nopirktie dati (${r.keys.join(", ")})` })),
    ...(doc?.ltab ? [{ at: doc.ltab.at, text: `LTAB atzīme: ${doc.ltab.mark === "clean" ? "nav zaudējumu" : "ir zaudējumi"}` }] : []),
    ...(peek.commentSentAt ? [{ at: peek.commentSentAt, text: peek.commentVia === "whatsapp" ? "Atbilde nosūtīta WhatsApp" : "Atbilde nosūtīta e-pastā" }] : []),
    ...(doc?.exports ?? []).map((x) => ({
      at: x.at,
      text: x.mode === "auto" ? "Automātiski pārnests uz pasūtījumu" : "Pārnests uz pasūtījumu",
      href: `/admin/orders/${encodeURIComponent(x.sessionId)}`,
    })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
