import { cache, Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { AdminDashboardHeaderWithMenu } from "@/components/admin/AdminDashboardHeaderWithMenu";
import { AdminListingPeekCommentComposer } from "@/components/admin/AdminListingPeekCommentComposer";
import { AdminListingPeekPhoneField } from "@/components/admin/AdminListingPeekPhoneField";
import { AdminListingPeekPhotos } from "@/components/admin/AdminListingPeekPhotos";
import { AdminListingPeekSla } from "@/components/admin/AdminListingPeekSla";
import {
  AdminCopyVinButton,
  AdminQuickEvalExportMenu,
  AdminQuickEvalFacts,
  AdminQuickEvalRefreshAll,
  AdminQuickEvalSourceGrid,
  AdminQuickEvalVinBar,
} from "@/components/admin/AdminQuickEvalDetail";
import { AdminWhatsAppOpenButton } from "@/components/admin/AdminWhatsAppOpenButton";
import { AdminClipboardButton } from "@/components/admin/AdminClipboardButton";
import { AdminVinCopyButton } from "@/components/admin/AdminVinClipboardAndLinks";
import { ADMIN_RAIL_ASIDE, ADMIN_RAIL_BOX, ADMIN_RAIL_BTN } from "@/lib/admin-rail-styles";
import { pickInitialComment } from "@/lib/listing-peek-draft";
import { isSmtpConfigured } from "@/lib/email/send-transactional";
import { parseListingPeekCustomerComment } from "@/lib/listing-peek-comment-presets";
import { getListingPeekById, listListingPeeks, updateListingPeekStatus } from "@/lib/listing-peek-store";
import { canonicalizeListingUrl, isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { buildLetterFacts, buildSourceCards, csddCardFacts, fmtLv, type QuickEvalCardInput } from "@/lib/quick-eval-cards";
import { listQuickEvalExportCandidates } from "@/lib/quick-eval-service";
import { readQuickEval } from "@/lib/quick-eval-store";
import { mergeQuickEvalVinScan } from "@/lib/quick-eval-vin-scan";
import { buildQuickEvalV4View, quickEvalMileageReadings } from "@/lib/quick-eval-v4";
import { buildCheckcarVinReportUrl, CHECKCAR_VIN_HOME_URL, normalizeVinForServiceUrls } from "@/lib/admin-vin-urls";
import { AdminQuickEvalAutoPanel } from "@/components/admin/AdminQuickEvalAutoPanel";
import { refreshQuickEvalSmartId } from "@/lib/quick-eval-auto";
import { dropBrandLevelSafetyGateFlags, quickEvalAutoView } from "@/lib/quick-eval-auto-core";
import { readVinScanSnapshot } from "@/lib/vin-scan/store";
import { AdminVinMemoryPanel } from "@/components/admin/AdminVinMemoryPanel";
import { AdminQuickEvalCheckcarSection } from "@/components/admin/AdminQuickEvalCheckcarSection";
import { heardAboutDisplayLabel } from "@/lib/stripe-session";
import { findVinHistory } from "@/lib/vin-history";
import { saveQuickEvalContact, setQuickEvalStatus } from "../actions";
import { requireAdminPage } from "@/lib/admin-auth";
import { AdminQuickEvalSummary, type QuickEvalOfferOption } from "@/components/admin/AdminQuickEvalSummary";
import { readLtabAutoStatus } from "@/lib/ltab-auto-store";
import { quickEvalRelayRef } from "@/lib/quick-eval-auto-core";
import { AUDIT_PRICE_CENTS, DEALER_CATALOG_CENTS, formatEurFromCents } from "@/lib/order-upsell";
import {
  buildAutoSignals,
  buildQuickEvalLtabView,
  buildQuickEvalMileagePoints,
  detectMileageDrops,
  draftCommentFromSignals,
  emptySignalsState,
  mergeSignals,
  type QuickEvalMileageReading,
} from "@/lib/quick-eval-summary";
import { quickEvalVehicleFacts, refreshQuickEvalListingSpecs } from "@/lib/quick-eval-summary-server";
import { buildQuickEvalIdentTiles, listingSpecsNeedRefresh, toDdMmYyyy, type QuickEvalCountrySegment } from "@/lib/quick-eval-summary";
import type { QuickEvalSpecTile } from "@/components/admin/AdminQuickEvalSummary";
import { buildCountryTimelineSegments } from "@/lib/admin-pro-overview-bars";
import { buildCountryTimeline } from "@/lib/vehicle-country-timeline";
import { collectWorkspaceCountryTimeline } from "@/lib/workspace-country-timeline";
import { countryLabelToIso2 } from "@/lib/country-names-lv";

export const dynamic = "force-dynamic";

const candidatesFor = cache((peekId: string) => listQuickEvalExportCandidates(peekId).catch(() => []));

async function ExportSection({
  peekId,
  exports,
  dropUp = false,
  rail = false,
  convert = false,
}: {
  peekId: string;
  exports: Array<{ sessionId: string; at: string; mode: string }>;
  dropUp?: boolean;
  rail?: boolean;
  /** Kopsavilkuma logā: tā pati eksporta izvēlne kā «Pārvērst par pasūtījumu» (makets A). */
  convert?: boolean;
}) {
  const candidates = await candidatesFor(peekId);
  return (
    <AdminQuickEvalExportMenu
      peekId={peekId}
      candidates={candidates}
      exports={exports}
      dropUp={dropUp}
      {...(rail ? { triggerClassName: ADMIN_RAIL_BTN, triggerLabel: "Eksportēt" } : {})}
      {...(convert
        ? {
            className: "block w-full",
            triggerClassName:
              "inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#f0f0f3] px-4 text-[14px] font-semibold text-[var(--color-apple-text)] hover:bg-[#e5e5ea]",
            triggerLabel: "+ Pārvērst par pasūtījumu",
          }
        : {})}
    />
  );
}

async function VinBarSection({ peekId, keys }: { peekId: string; keys: Array<string | null | undefined> }) {
  const entries = await findVinHistory(keys, { peekId }).catch(() => []);
  return <AdminQuickEvalVinBar peekId={peekId} entries={entries} />;
}

/** Viena poga - viena forma: servera darbība spiestās pogas `name/value` nesaņem (28.12: «Pabeigts» neko nedarīja). */
function StatusForm({ id, back, status, children }: { id: string; back: string; status: "rejected" | "completed" | "in_progress"; children: ReactNode }) {
  return (
    <form action={setQuickEvalStatus} className="contents">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="status" value={status} />
      {children}
    </form>
  );
}

const STATUS_PILL: Record<string, { label: string; cls: string }> = {
  new: { label: "Jauns", cls: "bg-sky-50 text-sky-800 ring-sky-200" },
  in_progress: { label: "Procesā", cls: "bg-amber-50 text-amber-900 ring-amber-200" },
  completed: { label: "Pabeigts", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  rejected: { label: "Noraidīts", cls: "bg-slate-100 text-slate-600 ring-slate-300" },
};

const hdrBtn =
  "inline-flex items-center justify-center rounded-[9px] border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-semibold text-[var(--color-apple-text)] hover:bg-slate-50";

export default async function QuickEvalDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ contact?: string }>;
}) {
  await requireAdminPage();
  const { id } = await params;
  const sp = searchParams ? await searchParams : undefined;
  let peek = await getListingPeekById(decodeURIComponent(id));
  if (!peek) notFound();
  // Atverot jaunu vērtējumu, tas automātiski kļūst „Procesā” (manuālās pogas vairs nav).
  if (peek.status === "new") {
    peek = (await updateListingPeekStatus(peek.id, "in_progress").catch(() => null)) ?? { ...peek, status: "in_progress" };
  }
  // e.csdd / LTAB rezultāts varēja pienākt pa šo laiku (atzvans) - ievieto un pārrēķina (releju nesauc).
  if (await refreshQuickEvalSmartId(peek.id, { startIfActive: false }).catch(() => false)) {
    console.info("[quick-eval] smart-id results applied", { peekId: peek.id.slice(0, 8) });
  }
  const [doc, all] = await Promise.all([readQuickEval(peek.id), listListingPeeks(200).catch(() => [])]);
  const autoStatus = doc?.auto ?? null;
  const autoView = quickEvalAutoView(autoStatus, Date.now());
  const recommended = [...new Set((autoStatus?.recommendations ?? []).map((r) => r.product))];
  // VIN vēsture un eksporta kandidāti skenē visus pasūtījumus → straumē ar Suspense, lapa nerāda tukšu ekrānu.
  const vinKeys = [peek.vin, doc?.vin, doc?.sourceBlocks.csdd.registrationNumber, doc?.sourceBlocks.csdd.vin];

  const listingUrl = canonicalizeListingUrl(peek.listingUrl);
  const blocks = doc?.sourceBlocks;
  const input: QuickEvalCardInput | null = blocks
    ? {
        blocks,
        parts: (doc?.seed?.parts ?? {}) as Record<string, string | undefined>,
        sourceAt: doc?.sourceAt ?? {},
        seedAt: doc?.seed?.at ?? null,
        peekVin: peek.vin ?? "",
        listingUrl,
        ltab: doc?.ltab ?? null,
        ccVinCount: doc?.ccVin?.count ?? null,
      }
    : null;
  const cards = input ? buildSourceCards(input) : [];
  const facts = input ? buildLetterFacts(input) : {};
  const csdd = blocks ? csddCardFacts(blocks.csdd, peek.vin ?? "") : [];
  const csddTitle = csdd.find((f) => f.label === "Marka, modelis")?.value || "";
  const plateVinRaw = csdd.find((f) => f.label === "Reģ. nr. · VIN")?.value.replace(/ \(VIN.*$/, "");
  const railPlate = (plateVinRaw ?? "").split(" · ")[0]?.trim() || "";
  const csddYear = csdd.find((f) => f.label === "Izlaiduma gads")?.value;
  const vin = doc?.vin || peek.vin || "";
  // Kopīgais VIN SCAN kešs pēc VIN: userscript importi un «Ātrajā pārbaudē» palaistie avoti redzami arī šeit.
  const scanVin = normalizeVin(vin);
  const sharedScan = isValidVin(scanVin) ? await readVinScanSnapshot(scanVin).catch(() => null) : null;
  const vinScanView = mergeQuickEvalVinScan(doc?.vinScan ?? null, sharedScan);
  // 27.11: kopsavilkums un kartītes no VISIEM avotiem (sludinājums, ārvalstu reģistri, priekšskati) vienā v4 skatā.
  const v4View = buildQuickEvalV4View({
    blocks: blocks ?? null,
    parts: (doc?.seed?.parts ?? {}) as Record<string, string | undefined>,
    sourceAt: doc?.sourceAt ?? {},
    seedAt: doc?.seed?.at ?? null,
    listingUrl,
    vinScan: vinScanView,
    ccVin: doc?.ccVin ?? null,
    ccVinUrl: buildCheckcarVinReportUrl(normalizeVinForServiceUrls(vin)) ?? CHECKCAR_VIN_HOME_URL,
  });
  const title = csddTitle || v4View.title || "Auto";
  const year = csddYear || v4View.year;

  // ── Kopsavilkuma logs (04.12, variants A): problēmas, LTAB, nobraukuma grafiks, signāli, komentārs. ──
  const readings: QuickEvalMileageReading[] = quickEvalMileageReadings(v4View.rows, blocks?.csdd.mileageHistory ?? []);
  // ES Safety Gate markas līmeņa brīdinājums («modelis nav zināms») nav šī auto karogs - ne signāls, ne sarkanais/dzeltenais karogs.
  const autoFlags = dropBrandLevelSafetyGateFlags(autoStatus?.flags ?? [], v4View.rows);
  const autoStatusShown = autoStatus ? { ...autoStatus, flags: autoFlags } : autoStatus;
  const mileagePoints = buildQuickEvalMileagePoints(readings);
  const mileageDrops = detectMileageDrops(mileagePoints);
  const ltabAuto = await readLtabAutoStatus(quickEvalRelayRef(peek.id)).catch(() => null);
  const ltabView = buildQuickEvalLtabView({
    mark: doc?.ltab?.mark ?? (ltabAuto?.state === "claims" ? "claims" : ltabAuto?.state === "no_claims" ? "clean" : null),
    rows: blocks?.ltab.rows ?? [],
    certificateClaims: ltabAuto?.certificate?.claims ?? blocks?.ltab.certificate?.claims ?? [],
  });
  const summary = doc?.summary;
  const vehicleFacts = doc ? quickEvalVehicleFacts(doc, listingUrl) : null;
  const autoSignals = buildAutoSignals({
    drops: mileageDrops,
    ltab: ltabView,
    flags: autoFlags,
    problems: summary?.problems?.lines ?? [],
  });
  const signalsState = summary?.signals ?? emptySignalsState();
  const offer = summary?.offer ?? "audits";
  const sentNewer =
    peek.status === "completed" && peek.comment && (!summary?.comment || Date.parse(summary.comment.at) < Date.parse(peek.commentSentAt ?? ""));
  const baseComment = sentNewer
    ? { text: peek.comment!, at: peek.commentSentAt ?? null, source: "sent" as const }
    : summary?.comment
      ? { text: summary.comment.text, at: summary.comment.at, source: summary.comment.source }
      : { text: draftCommentFromSignals(mergeSignals(autoSignals, signalsState), offer), at: null, source: "template" as const };
  // Saglabātais melnraksts (asistents / admins) uzvar šablonu un AI sākumtekstu, kamēr komentārs nav nosūtīts.
  const summaryComment = pickInitialComment({
    draft: peek.commentDraft ? { text: peek.commentDraft, ...(peek.commentDraftAt ? { at: peek.commentDraftAt } : {}) } : null,
    fallback: baseComment,
    sent: Boolean(sentNewer),
  });
  // Valstu periodi: avotu bloki (kā pasūtījuma laika joslā) + VIN SCAN rindu nobraukums ar valsti.
  const countryEntries = [
    ...(blocks ? collectWorkspaceCountryTimeline(blocks) : []),
    ...v4View.rows
      .filter((r) => r.status === "found")
      .flatMap((r) => (r.mileage ?? []).map((m) => ({ date: toDdMmYyyy(m.date), country: (m.country || r.country || "").trim() })))
      .filter((e) => e.date && e.country),
  ];
  const countrySegments: QuickEvalCountrySegment[] = buildCountryTimelineSegments(buildCountryTimeline(countryEntries)).map((sg) => ({
    country: sg.country,
    code: countryLabelToIso2(sg.country) ?? sg.country.slice(0, 3).toUpperCase(),
    startMs: sg.startMs,
    endMs: sg.endMs,
    yearLabel: sg.yearLabel,
  }));
  // Identitātes josla (makets A): Dzinējs, Dzinēja kods, Kārba, Piedziņa, Gads + avota žetons.
  const fpv = vehicleFacts?.fp;
  const apiSrc = vehicleFacts?.fromCsddApi ? "CSDD API" : "CSDD";
  const cm3 = Number.parseInt(fpv?.engineDisplacementCm3 ?? "", 10);
  const engineValue = [
    [Number.isFinite(cm3) && cm3 > 0 ? (cm3 / 1000).toFixed(1) : "", (fpv?.fuelType ?? "").toLowerCase()].filter(Boolean).join(" "),
    fpv?.enginePowerKw ? `${fpv.enginePowerKw} kW` : "",
  ]
    .filter(Boolean)
    .join(", ");
  // Sludinājuma parametri: saglabātie (no ģenerēšanas) vai uz vietas nolasīti (bezmaksas, īss taimauts).
  // Lapa negaida ielasi: saglabātie parametri uzreiz, trūkstošos ielasa pēc atbildes (after) un saglabā nākamajai atvēršanai.
  const listingSpecs = { ...(summary?.problems?.listingSpecs ?? {}), ...(summary?.listingSpecs?.specs ?? {}) };
  if (listingUrl && peek.status !== "completed" && listingSpecsNeedRefresh(summary?.listingSpecs, Date.now())) {
    const peekIdForSpecs = peek.id;
    after(() => refreshQuickEvalListingSpecs(peekIdForSpecs, listingUrl).catch(() => undefined));
  }
  const identSpecs: QuickEvalSpecTile[] = buildQuickEvalIdentTiles({
    csddSource: apiSrc,
    engineValue,
    engineCode: vehicleFacts?.engineCode ?? "",
    engineCodeSource: vehicleFacts?.engineCodeSource ?? "",
    engineCodeGuess: summary?.problems?.engineCodeGuess,
    csddYear: csddYear || "",
    listingSpecs,
    listingUrl,
    rowYears: v4View.rows.flatMap((r) => (r.status === "found" && r.vehicle?.year ? [{ id: r.id, label: r.label, year: r.vehicle.year }] : [])),
  });

  const offers: QuickEvalOfferOption[] = [
    { id: "audits", title: "AUDITS", sub: "Pilna vēstures atskaite", price: formatEurFromCents(AUDIT_PRICE_CENTS) },
    { id: "dealer", title: "Dīlera dati", sub: "Servisa un garantijas ieraksti", price: formatEurFromCents(DEALER_CATALOG_CENTS) },
    { id: "none", title: "Bez piedāvājuma", sub: "Tikai komentārs", price: "-" },
  ];

  const queue = all.filter((e) => e.status === "new" || e.status === "in_progress" || e.id === peek!.id);
  const idx = queue.findIndex((e) => e.id === peek!.id);
  const prev = idx > 0 ? queue[idx - 1] : null;
  const next = idx >= 0 && idx < queue.length - 1 ? queue[idx + 1] : null;
  const smtpOk = isSmtpConfigured();
  const isDone = peek.status === "completed";
  const isRejected = peek.status === "rejected";
  const parsed = peek.comment ? parseListingPeekCustomerComment(peek.comment) : null;
  const back = `/admin/atras-vertesanas/${encodeURIComponent(peek.id)}`;
  const pill = STATUS_PILL[peek.status] ?? STATUS_PILL.new!;

  return (
    <div className="w-full max-w-none pb-24 max-md:px-4 max-md:pt-[max(4px,env(safe-area-inset-top))] md:pb-6 lg:pr-[4.75rem]">
      <AdminDashboardHeaderWithMenu>
        <p className="text-[11px] text-[var(--color-provin-muted)]">
          <Link href="/admin/atras-vertesanas" className="text-[var(--color-provin-accent)] hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center">
            ← Ātrie vērtējumi
          </Link>
          {queue.length > 1 && idx >= 0 ? (
            <span className="ml-3">
              {prev ? (
                <Link href={`/admin/atras-vertesanas/${encodeURIComponent(prev.id)}`} className="hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center">
                  ‹ iepriekšējais
                </Link>
              ) : null}
              <span className="mx-1.5">
                {idx + 1}/{queue.length}
              </span>
              {next ? (
                <Link href={`/admin/atras-vertesanas/${encodeURIComponent(next.id)}`} className="hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center">
                  nākamais ›
                </Link>
              ) : null}
            </span>
          ) : null}
        </p>
        <h1 className="mt-1 flex flex-wrap items-center gap-2 text-[1.3rem] font-semibold leading-tight tracking-tight text-[var(--color-apple-text)]">
          {title}
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${pill.cls}`}>{pill.label}</span>
        </h1>
      </AdminDashboardHeaderWithMenu>

      {sp?.contact === "saved" ? (
        <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">Kontakti saglabāti.</p>
      ) : sp?.contact ? (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-950">
          Kontaktus neizdevās saglabāt{sp.contact === "invalid" ? " (adrese/tālrunis nav derīgs)" : ""}.
        </p>
      ) : null}

      {/* Galvene: auto + klients + darbības */}
      <section className="mt-3 rounded-[12px] border border-[#e5e5ea] bg-white px-3 py-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]">
            <p className="text-[var(--color-provin-muted)]">
              <b className="text-[var(--color-apple-text)]">{peek.email}</b>
              {peek.phone ? ` · ${peek.phone}` : ""}
              {peek.heardAbout ? ` · uzzināja: ${heardAboutDisplayLabel(peek.heardAbout, "lv")}` : ""}
            </p>
            <a href={listingUrl} target="_blank" rel="noopener noreferrer" className="block max-w-full truncate text-[var(--color-provin-accent)] hover:underline max-md:py-2">
              {listingUrl} ↗
            </a>
            <AdminListingPeekSla createdAt={peek.createdAt} complete={isDone} rejected={isRejected} />
          </div>
          <div className="hidden flex-wrap items-center gap-1.5 md:flex lg:hidden">
            {peek.phone ? (
              <AdminWhatsAppOpenButton phone={peek.phone} variant="pill" templateId="wa.listing_peek" />
            ) : null}
            <AdminCopyVinButton vin={vin} />
            <Suspense fallback={<span className={`${hdrBtn} opacity-60`}>Eksportēt…</span>}>
              <ExportSection peekId={peek.id} exports={doc?.exports ?? []} />
            </Suspense>
            {isDone || isRejected ? (
              <StatusForm id={peek.id} back={back} status="in_progress">
                <button type="submit" className={hdrBtn}>
                  Atvērt vēlreiz
                </button>
              </StatusForm>
            ) : null}
            <StatusForm id={peek.id} back={back} status="rejected">
              <button type="submit" disabled={isRejected} className={`${hdrBtn} text-rose-700 disabled:opacity-40`}>
                Noraidīt
              </button>
            </StatusForm>
            <StatusForm id={peek.id} back={back} status="completed">
              <button
                type="submit"
                disabled={isDone}
                className="inline-flex items-center rounded-[9px] bg-emerald-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
              >
                Pabeigts
              </button>
            </StatusForm>
          </div>
        </div>
        <details className="mt-1 text-[12px]">
          <summary className="cursor-pointer text-[11px] max-md:min-h-11 max-md:py-3 font-semibold text-[var(--color-provin-muted)]">✎ Labot kontaktus</summary>
          <form action={saveQuickEvalContact} className="mt-2 grid gap-1.5 sm:max-w-xl sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <input type="hidden" name="id" value={peek.id} />
            <input type="hidden" name="back" value={back} />
            <label className="min-w-0">
              <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--color-provin-muted)]">E-pasts</span>
              <input
                type="email"
                name="email"
                required
                defaultValue={peek.email}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm outline-none focus:border-[var(--color-provin-accent)]"
              />
            </label>
            <AdminListingPeekPhoneField defaultValue={peek.phone} />
            <button type="submit" className={hdrBtn}>
              Saglabāt
            </button>
          </form>
        </details>
      </section>

      <AdminQuickEvalAutoPanel peekId={peek.id} view={autoView} status={autoStatusShown} />

      <AdminQuickEvalSummary
        factsSlot={<AdminQuickEvalFacts vin={vin} v4={v4View} hasListing={Boolean(listingUrl)} />}
        recommended={recommended}
        peekId={peek.id}
        smtpOk={smtpOk}
        listingUrl={listingUrl}
        sentAt={peek.commentSentAt ?? null}
        engineCode={vehicleFacts?.engineCode ?? ""}
        engineCodeSource={vehicleFacts?.engineCodeSource ?? ""}
        problems={summary?.problems ?? null}
        points={mileagePoints}
        drops={mileageDrops}
        ltab={ltabView}
        autoSignals={autoSignals}
        signalsState={signalsState}
        comment={summaryComment}
        offer={offer}
        offers={offers}
        ident={{ vin, make: csddTitle || v4View.title, year, specs: identSpecs }}
        countries={countrySegments}
        convertSlot={
          <Suspense fallback={null}>
            <ExportSection peekId={peek.id} exports={doc?.exports ?? []} convert />
          </Suspense>
        }
      />

      <Suspense fallback={null}>
        <VinBarSection peekId={peek.id} keys={vinKeys} />
      </Suspense>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--color-provin-muted)]">
          Avoti {doc?.seed?.at ? <span className="font-normal normal-case tracking-normal">· ielasīts {fmtLv(doc.seed.at)}</span> : null}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {isValidVin(scanVin) ? (
            <Link href={`/admin/vin-scan?vin=${encodeURIComponent(scanVin)}`} className={hdrBtn} title="Maksas avoti (JoJ, OneAuto, Speckr) un pārlūka avoti - rezultāts parādās arī šeit">
              Ātrā pārbaude ↗
            </Link>
          ) : null}
          <AdminQuickEvalRefreshAll peekId={peek.id} />
        </div>
      </div>
      {isValidVin(scanVin) ? (
        <div className="mt-2">
          <AdminVinMemoryPanel vin={scanVin} />
        </div>
      ) : null}
      {input ? (
        <AdminQuickEvalSourceGrid
          peekId={peek.id}
          vin={vin}
          cards={cards}
          vinScan={vinScanView}
          ccVin={doc?.ccVin ?? null}
          v4={{ ...v4View, absorbed: [...v4View.absorbed] }}
          hasListing={Boolean(listingUrl)}
        />
      ) : (
        <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-[13px] text-[var(--color-provin-muted)]">
          Bezmaksas avoti vēl nav ielasīti. Spied „Atjaunot visus avotus”.
        </p>
      )}
      {doc ? <AdminQuickEvalCheckcarSection peekId={peek.id} block={doc.sourceBlocks.cc_vin} /> : null}

    {/* 28.12: vēstuli raksta «Komentārs klientam» augšā; šis redaktors paliek sakļauts. */}
    <details className="mt-3 rounded-[12px] border border-[#e5e5ea] bg-white px-3 py-2">
      <summary className="cursor-pointer select-none text-[12px] font-semibold text-[#3a3a3c]">
        {isDone ? "Vēstule klientam · nosūtīta" : "Vēstule klientam (otrs redaktors)"}
        {peek.commentSentAt ? (
          <span className="ml-2 font-normal normal-case tracking-normal text-[var(--color-provin-muted)]">{fmtLv(peek.commentSentAt)}</span>
        ) : null}
      </summary>
      <div className="mt-2">
      <AdminListingPeekCommentComposer
        fieldId={`peek-${peek.id}`}
        peekId={peek.id}
        listingUrl={listingUrl}
        smtpOk={smtpOk}
        facts={facts}
        {...(isDone && peek.comment
          ? {
              initialLines: parsed?.lines,
              initialCloser: parsed?.closer,
              initialLetter: peek.comment,
              submitLabel: "Nosūtīt vēlreiz",
            }
          : {})}
      />
      </div>
    </details>
    <details id="qe-foto" className="group mt-3 rounded-2xl bg-white px-4 py-3 shadow-[0_0_0_0.5px_rgba(0,0,0,0.1)]">
      <summary className="cursor-pointer select-none text-[12px] font-semibold text-[#3a3a3c]">Foto ({(peek.photos ?? []).length})</summary>
      <div className="mt-2">
      <AdminListingPeekPhotos peekId={peek.id} photos={peek.photos ?? []} />
    </div>
    </details>
    <details id="qe-vesture" className="mt-3 rounded-2xl bg-white px-4 py-3 text-[12px] shadow-[0_0_0_0.5px_rgba(0,0,0,0.1)]">
      <summary className="cursor-pointer select-none text-[12px] font-semibold text-[#3a3a3c]">Vēsture</summary>
      <div className="mt-2">
      <ul className="space-y-1 text-[var(--color-provin-muted)]">
        <li>{fmtLv(peek.createdAt)} · pieprasījums saņemts</li>
        {doc?.seed?.at ? <li>{fmtLv(doc.seed.at)} · bezmaksas avoti ielasīti</li> : null}
        {(doc?.reusedFrom ?? []).map((r) => (
          <li key={`${r.fromId}-${r.at}`}>
            {fmtLv(r.at)} · pārnesti nopirktie dati ({r.keys.join(", ")})
          </li>
        ))}
        {doc?.ltab ? <li>{fmtLv(doc.ltab.at)} · LTAB atzīme: {doc.ltab.mark === "clean" ? "nav zaudējumu" : "ir zaudējumi"}</li> : null}
        {peek.commentSentAt ? <li>{fmtLv(peek.commentSentAt)} · vēstule nosūtīta</li> : null}
        {(doc?.exports ?? []).map((x) => (
          <li key={`${x.sessionId}-${x.at}`}>
            {fmtLv(x.at)} · {x.mode === "auto" ? "automātiski importēts" : "eksportēts"} uz{" "}
            <Link href={`/admin/orders/${x.sessionId}`} className="text-[var(--color-provin-accent)] hover:underline">
              pasūtījumu
            </Link>
          </li>
        ))}
      </ul>
    </div>
    </details>

      {/* Labā mala 1:1 kā pasūtījuma darba zonā (AdminOrderStickyActionRail stils) + ātrā vērtējuma darbības. */}
      <aside className={ADMIN_RAIL_ASIDE} aria-label="Ātrās darbības">
        <div className={ADMIN_RAIL_BOX}>
          <div className="flex flex-col items-center gap-0.5 px-0.5">
            <span className="font-mono text-[8px] leading-none tracking-tight" title={vin || "VIN"}>
              {vin ? vin.slice(-6) : "VIN"}
            </span>
            {vin ? <AdminVinCopyButton value={vin} /> : null}
          </div>
          <div className="flex flex-col items-center gap-0.5 px-0.5">
            <span className="max-w-full truncate font-mono text-[8px] leading-none" title={railPlate || "Reģ. nr."}>
              {railPlate || "Reģ."}
            </span>
            <AdminClipboardButton
              value={railPlate}
              titleReady="Kopēt reģistrācijas numuru"
              titleCopied="Kopēts"
              ariaReady="Kopēt reģistrācijas numuru starpliktuvē"
              ariaCopied="Reģistrācijas numurs nokopēts"
            />
          </div>
          <div className="flex justify-center">
            <AdminWhatsAppOpenButton phone={peek.phone ?? ""} templateId="wa.listing_peek" />
          </div>
          {listingUrl ? (
            <a href={listingUrl} target="_blank" rel="noopener noreferrer" className={ADMIN_RAIL_BTN} title={listingUrl}>
              ss.lv
            </a>
          ) : (
            <span className={`${ADMIN_RAIL_BTN} cursor-not-allowed opacity-40`} title="Nav sludinājuma saites">
              ss.lv
            </span>
          )}
          <div className="my-0.5 h-px bg-black/10" aria-hidden />
          <Suspense fallback={<span className={`${ADMIN_RAIL_BTN} opacity-60`}>Eksportēt</span>}>
            <ExportSection peekId={peek.id} exports={doc?.exports ?? []} rail />
          </Suspense>
          {isDone || isRejected ? (
            <StatusForm id={peek.id} back={back} status="in_progress">
              <button type="submit" className={ADMIN_RAIL_BTN}>
                Atvērt
              </button>
            </StatusForm>
          ) : null}
          <StatusForm id={peek.id} back={back} status="rejected">
            <button type="submit" disabled={isRejected} className={`${ADMIN_RAIL_BTN} text-rose-700`}>
              Noraidīt
            </button>
          </StatusForm>
          <StatusForm id={peek.id} back={back} status="completed">
            <button
              type="submit"
              disabled={isDone}
              className={`${ADMIN_RAIL_BTN} border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700`}
            >
              Pabeigts
            </button>
          </StatusForm>
          <div className="my-0.5 h-px bg-black/10" aria-hidden />
          <a href="#qe-foto" className={ADMIN_RAIL_BTN}>
            Foto {(peek.photos ?? []).length}
          </a>
          <a href="#qe-vesture" className={ADMIN_RAIL_BTN}>
            Vēsture
          </a>
        </div>
      </aside>

      {/* Telefonā: lēmums īkšķa zonā. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-3 py-2 backdrop-blur md:hidden">
        {isDone || isRejected ? (
          <StatusForm id={peek.id} back={back} status="in_progress">
            <button type="submit" className="mb-2 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white text-[13px] font-semibold text-[var(--color-apple-text)]">
              Atvērt vēlreiz
            </button>
          </StatusForm>
        ) : null}
        <div className="grid grid-cols-[1fr_1fr_1.3fr] gap-2">
          <StatusForm id={peek.id} back={back} status="rejected">
            <button type="submit" disabled={isRejected} className="rounded-xl border border-rose-200 bg-rose-50 py-3 text-[13px] font-semibold text-rose-700 disabled:opacity-40">
              Noraidīt
            </button>
          </StatusForm>
            {peek.phone ? (
              <span className="flex items-center justify-center rounded-xl border border-slate-200">
                <AdminWhatsAppOpenButton phone={peek.phone} variant="pill" templateId="wa.listing_peek" />
              </span>
            ) : (
              <span />
            )}
          <StatusForm id={peek.id} back={back} status="completed">
            <button type="submit" disabled={isDone} className="rounded-xl bg-emerald-600 py-3 text-[13px] font-semibold text-white disabled:opacity-40">
              Pabeigts
            </button>
          </StatusForm>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <AdminCopyVinButton vin={vin} />
          <Suspense fallback={<span className={`${hdrBtn} opacity-60`}>Eksportēt…</span>}>
            <ExportSection peekId={peek.id} exports={doc?.exports ?? []} dropUp />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
