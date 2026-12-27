import { isDemoOrdersEnabled, listAdminOrders } from "@/lib/admin-orders";
import {
  countAdminOrdersHiddenByAmountFilter,
  filterAdminOrdersForDashboard,
} from "@/lib/admin-order-amount-filter";
import { serializeAdminOrderTableRows } from "@/lib/serialize-admin-order-table";
import { sortAdminOrdersIncompleteFirst } from "@/lib/admin-audit-deadline-complete";
import { countRepeatVins } from "@/lib/admin-repeat-vin";
import { previousOrdersByEmail } from "@/lib/admin-client-orders";
import { listListingPeeks } from "@/lib/listing-peek-store";
import { readOrderDraftSummaries } from "@/lib/admin-order-draft-summaries";
import { getOrderFlags } from "@/lib/admin-orders-flags";
import { readOrderFlagsIndex } from "@/lib/admin-orders-flags-index-store";
import { prefetchDashboardDraftIndex } from "@/lib/admin-dashboard-draft-index";
import { upsellListOverlay } from "@/lib/order-upsell";
import { AdminBusinessLinkButton } from "@/components/admin/AdminBusinessLinkButton";
import { AdminClientLinkButton } from "@/components/admin/AdminClientLinkButton";
import { AdminCreateManualOrderButton } from "@/components/admin/AdminCreateManualOrderButton";
import { AdminOrdersExportButton } from "@/components/admin/AdminOrdersExportButton";
import { AdminOrdersTable } from "@/components/admin/AdminOrdersTable";
import { AdminOrdersListFlash } from "@/components/admin/AdminOrdersListFlash";
import { AdminUnpaidOrdersPanel } from "@/components/admin/AdminUnpaidOrdersPanel";
import { AdminOrdersViewSwitch } from "@/components/admin/AdminOrdersViewSwitch";
import { listUnpaidAdminOrders, stripeCheckoutSessionDashboardUrl } from "@/lib/admin-unpaid-orders";
import { isMobileUserAgent, parseAdminOrdersQuery, queryAdminOrderRows } from "@/lib/admin-orders-page-query";
import { headers } from "next/headers";
import { loadAdminOrderIngests } from "@/lib/admin-orders-ingest-load";
import { isDealerDataAutoFetchOrder } from "@/lib/dealer-data-job-types";
import { AUCTION_ARCHIVE_STATUS_LV, AUCTION_ARCHIVE_STATUS_TONE, type AuctionArchiveStatus } from "@/lib/auction-archive-offer";
import { readAuctionArchiveOffers } from "@/lib/auction-archive-offer-store";
import { AdminOrdersSearchBar } from "@/components/admin/AdminOrdersSearchBar";
import { reviewQueueCandidateRows } from "@/lib/review-queue";
import Link from "next/link";
import { getB2bPartnerByEmail, getB2bPartnerById, prefetchB2bPartners } from "@/lib/b2b-partner-store";
import {
  isB2bPackAdminOrder,
  isPartnerHighlightAdminOrder,
  parsePartnerAuditPurposeFromNotes,
  parsePartnerCheckoutLineFromNotes,
  partnerCompanyNameForAdmin,
  parsePartnerIdFromNotes,
} from "@/lib/b2b-partner-orders";
import { requireAdminPage } from "@/lib/admin-auth";
import { readUrgentRefundMap } from "@/lib/urgent-order-store";
import { AdminUrgentSettingsButton } from "@/components/admin/AdminUrgentSettingsButton";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();
  const sp = await searchParams;
  const showAll = sp.show_all === "1" || sp.show_all === "true";
  const unpaidView = sp.view === "unpaid";
  if (unpaidView) {
    const unpaid = await listUnpaidAdminOrders().catch(() => ({
      rows: [] as Awaited<ReturnType<typeof listUnpaidAdminOrders>>["rows"],
      stripeError: "Neizdevās ielādēt neapmaksātos pasūtījumus.",
    }));
    return (
      <div className="w-full max-w-none">
        <AdminUnpaidOrdersPanel
          stripeError={unpaid.stripeError}
          orders={unpaid.rows.map((r) => ({
            ...r,
            stripeDashboardUrl: stripeCheckoutSessionDashboardUrl(r.sessionId),
          }))}
        />
      </div>
    );
  }
  const ordersQuery = parseAdminOrdersQuery(sp, { mobile: isMobileUserAgent((await headers()).get("user-agent")) });
  // Indeksi nav atkarīgi no pasūtījumu saraksta - sāk uzreiz, lai pirmais saturs gaida vienu Blob posmu, ne piecus.
  prefetchDashboardDraftIndex();
  prefetchB2bPartners();
  const flagsIndexP = readOrderFlagsIndex();
  const [{ rows: allOrders, stripeError }, peeks] = await Promise.all([
    listAdminOrders(),
    listListingPeeks(500).catch(() => [] as Awaited<ReturnType<typeof listListingPeeks>>),
  ]);
  const hiddenByAmount = countAdminOrdersHiddenByAmountFilter(allOrders);
  // Meklējot - viss arhīvs, arī zem 10 €.
  const orders = filterAdminOrdersForDashboard(allOrders, showAll || Boolean(ordersQuery.q));
  const orderIds = orders.map((o) => o.id);
  // „Izpildīts”, krāsa, upsell — no karodziņu indeksa (1 lasījums), nevis 3×N Blob failu.
  const [draftSummaries, { complete: auditCompleteMap, reopened: reopenedMap, color: auditResultColorMap, upsell: upsellOffers }] = await Promise.all([
    readOrderDraftSummaries(orderIds),
    getOrderFlags(orderIds, flagsIndexP),
  ]);
  const partnerIds = new Set<string>();
  const packEmails = new Set<string>();
  for (const o of orders) {
    const fromNotes = parsePartnerIdFromNotes(draftSummaries.get(o.id)?.notes);
    if (fromNotes) partnerIds.add(fromNotes);
    if (o.partnerId) partnerIds.add(o.partnerId);
    const line = (o.checkoutLine ?? "").trim().toLowerCase();
    if (
      o.customerEmail?.trim() &&
      !o.isManual &&
      !(o.vin ?? "").trim() &&
      (isB2bPackAdminOrder(o) || line === "business" || line === "dealer")
    ) {
      packEmails.add(o.customerEmail.trim().toLowerCase());
    }
  }
  const partnerNames = new Map<string, string>();
  const partnerNamesByEmail = new Map<string, string>();
  await Promise.all([
    ...[...partnerIds].map(async (id) => {
      const p = await getB2bPartnerById(id);
      if (p?.companyName.trim()) partnerNames.set(id, p.companyName.trim());
    }),
    ...[...packEmails].map(async (email) => {
      const p = await getB2bPartnerByEmail(email);
      if (p?.companyName.trim()) partnerNamesByEmail.set(email, p.companyName.trim());
    }),
  ]);
  const ordersWithInvoice = orders.map((o) => {
    const draft = draftSummaries.get(o.id);
    const notes = draft?.notes ?? "";
    const emailKey = o.customerEmail?.trim().toLowerCase() ?? "";
    const isPack =
      isB2bPackAdminOrder(o) ||
      (!o.isManual &&
        !(o.vin ?? "").trim() &&
        (o.checkoutLine === "business" || o.checkoutLine === "dealer") &&
        Boolean(emailKey && partnerNamesByEmail.has(emailKey)));
    const partnerId = o.partnerId || parsePartnerIdFromNotes(notes);
    // Uzņēmuma nosaukums (Stripe «Pērku kā uzņēmums») rindu par partneri nepadara.
    const partnerCompanyName = partnerCompanyNameForAdmin({
      partnerId,
      notes,
      isPack,
      companyName: o.companyName,
      registeredNames: [partnerId ? partnerNames.get(partnerId) : null, emailKey ? partnerNamesByEmail.get(emailKey) : null],
    });
    const partnerLine = parsePartnerCheckoutLineFromNotes(notes);
    const partnerAuditPurpose =
      parsePartnerAuditPurposeFromNotes(notes) ||
      (o.auditPurpose === "client" || o.auditPurpose === "internal" ? o.auditPurpose : null);
    return {
      ...o,
      vin: isPack ? null : draft?.vin || o.vin,
      customerEmail: draft?.customerEmail ? draft.customerEmail : o.customerEmail,
      customerName: draft?.customerName || o.companyName || null,
      customerPhone: draft?.customerPhone || null,
      invoicePdfUrl: draft?.invoicePdfUrl ?? null,
      makeModel: isPack ? null : draft?.makeModel || null,
      auditComplete: isPack ? true : Boolean(auditCompleteMap.get(o.id)),
      ...(!isPack && reopenedMap.get(o.id) ? { reopened: true as const } : {}),
      auditResultColor: isPack ? null : auditResultColorMap.get(o.id) ?? null,
      checkoutLine: partnerLine ?? o.checkoutLine,
      ...(isPack ? { isB2bPack: true as const } : {}),
      ...(partnerId ? { partnerId } : {}),
      ...(partnerCompanyName ? { partnerCompanyName } : {}),
      ...(partnerAuditPurpose && !isPack ? { partnerAuditPurpose } : {}),
      ...(notes && !isPack ? { notes } : {}),
      ...(draft?.adminNote && !isPack ? { adminNote: draft.adminNote } : {}),
    };
  });
  // Dīlera datu ielases problēmas sarakstā (Nils 20.11) + telefona ielases indikācija (22.11 makets v3).
  const ingestInfoP = loadAdminOrderIngests(ordersWithInvoice, draftSummaries);
  // «Steidzami» (Nils 05.12): automātiskās piemaksas atmaksas atzīme (tikai steidzamie - maz failu).
  const urgentRefundsP = readUrgentRefundMap(ordersWithInvoice.filter((o) => o.urgent).map((o) => o.id)).catch(
    () => new Map<string, { status: string }>(),
  );
  // Izsoļu arhīva piedāvājumi (Nils 23.11): statuss sarakstā; «Nav nosūtīts» vietā, ja piedāvājums ir.
  const dealerAlertSince = Math.floor(Date.now() / 1000) - 60 * 24 * 3600;
  const archiveIds = ordersWithInvoice
    .filter(
      (o) =>
        !o.isB2bPack &&
        o.created >= dealerAlertSince &&
        isDealerDataAutoFetchOrder({ checkoutLine: o.checkoutLine, amountTotalCents: o.amountTotal }),
    )
    .map((o) => o.id);
  const archiveStatus = new Map<string, AuctionArchiveStatus>();
  const [ingestInfo, archiveOffers, urgentRefunds] = await Promise.all([
    ingestInfoP,
    readAuctionArchiveOffers(archiveIds),
    urgentRefundsP,
  ]);
  for (const id of archiveIds) {
    const doc = archiveOffers.get(id);
    if (doc && doc.status !== "withdrawn") archiveStatus.set(id, doc.status);
  }
  const ordersWithDealerAlert = ordersWithInvoice.map((o) => {
    const info = ingestInfo.get(o.id);
    const label = info?.dealerJobAlert ?? null;
    const ingest = info?.ingest ?? null;
    const ctrTodo = info?.ctrTodo ?? null;
    return {
      ...o,
      ...(label ? { dealerJobAlert: label } : {}),
      ...(ingest ? { ingest } : {}),
      ...(ctrTodo ? { ctrTodo } : {}),
    };
  });
  const ordersWithArchive = ordersWithDealerAlert.map((o) => {
    const st = archiveStatus.get(o.id);
    if (!st) return o;
    const { dealerJobAlert: alert, ...rest } = o as typeof o & { dealerJobAlert?: string };
    return {
      ...rest,
      ...(alert && alert !== "Nav nosūtīts" ? { dealerJobAlert: alert } : {}),
      archiveStatus: { label: AUCTION_ARCHIVE_STATUS_LV[st], tone: AUCTION_ARCHIVE_STATUS_TONE[st] },
    };
  });
  const ordersWithUpsell = ordersWithArchive.map((o) => {
    const overlay = upsellListOverlay(upsellOffers.get(o.id) ?? []);
    if (!overlay) return o;
    return {
      ...o,
      amountTotal: overlay.targetCents,
      checkoutLine: overlay.targetLine,
      deadlineFromUnix: overlay.paidAtUnix,
      activityUnix: overlay.paidAtUnix,
      upsellBadge: overlay.badge,
    };
  });
  // „Atkārtots VIN”: marķieris rindā, ja šis VIN jau ir citā pasūtījumā vai ātrajā vērtējumā.
  const repeatVin = countRepeatVins(
    ordersWithUpsell.filter((o) => !o.isB2bPack).map((o) => ({ id: o.id, vins: [o.vin] })),
    [
      ...allOrders
        .filter((o) => !o.isDemo && o.checkoutLine !== "provin_select")
        .map((o) => ({ id: o.id, vins: [o.vin, draftSummaries.get(o.id)?.vin] })),
      ...peeks.map((p) => ({ id: `qe:${p.id}`, vins: [p.vin] })),
    ],
  );
  // Klienta kartīte: „N×” — iepriekšējie pasūtījumi ar to pašu e-pastu.
  const clientOrders = previousOrdersByEmail(
    ordersWithUpsell.filter((o) => !o.isB2bPack),
    allOrders
      .filter((o) => !o.isDemo && o.checkoutLine !== "provin_select")
      .map((o) => ({
        id: o.id,
        created: o.created,
        customerEmail: draftSummaries.get(o.id)?.customerEmail || o.customerEmail,
        vin: draftSummaries.get(o.id)?.vin || o.vin,
        amountTotal: o.amountTotal,
        currency: o.currency,
      })),
  );
  // Filtrs ?arh=pending|chose_archive|chose_refund|archive_sent (makets 5. solis).
  const archFilter = typeof sp.arh === "string" && archiveStatus.size > 0 ? sp.arh : "";
  const tableOrders = sortAdminOrdersIncompleteFirst(
    serializeAdminOrderTableRows(
      ordersWithUpsell
        .filter((o) => !archFilter || archiveStatus.get(o.id) === archFilter)
        .map((o) => ({
          ...o,
          repeatVin: repeatVin.get(o.id) ?? 0,
          clientOrders: clientOrders.get(o.id) ?? [],
          urgentRefunded: urgentRefunds.get(o.id)?.status === "refunded",
        })),
    ),
  );
  const archCount = (st: AuctionArchiveStatus) => [...archiveStatus.values()].filter((v) => v === st).length;
  const archFilters = (
    [
      ["pending", "Gaida klienta izvēli"],
      ["chose_archive", "Jāsūta arhīvs"],
      ["chose_refund", "Jāatmaksā"],
      ["archive_sent", "Arhīvs nosūtīts"],
    ] as const
  )
    .filter(([st]) => archCount(st) > 0 || archFilter === st)
    .map(([st, label]) => ({ st, label, n: archCount(st), on: archFilter === st, href: archFilter === st ? "/admin/dashboard" : `/admin/dashboard?arh=${st}` }));
  const archChips = archFilters.map(({ st, label, href }) => (
      <Link
        key={st}
        href={href}
        aria-pressed={archFilter === st}
        className={`admin-nav-link inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[12px] transition ${
          archFilter === st ? "bg-[#1d1d1f] font-semibold text-white" : st === "chose_refund" ? "bg-[#fdecec] text-[#c62828]" : "bg-[#e9e9ee] text-[#3a3a3c]"
        }`}
      >
        {label} · {archCount(st)}
      </Link>
    ));
  const demoPrefOn = isDemoOrdersEnabled();
  const onlyDemoShown = orders.length > 0 && orders.every((o) => o.isDemo);
  const hasStripeIssue = Boolean(stripeError);

  /** V1 rīkjosla: summas filtra slēdzis (aizstāj agrāko paziņojumu) + kompakts „＋ Jauns”. */
  const amountChip =
    hiddenByAmount > 0 || showAll ? (
      <Link
        href={showAll ? "/admin/dashboard" : "/admin/dashboard?show_all=1"}
        title={
          showAll
            ? `Rāda visus apmaksātos pasūtījumus (${allOrders.length}). Klikšķis: tikai virs 10 €.`
            : `Rāda tikai pasūtījumus virs 10 € (${orders.length} no ${allOrders.length}). Slēpti: ${hiddenByAmount}. Klikšķis: rādīt visus.`
        }
        aria-pressed={!showAll}
        className={`admin-nav-link inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[12px] transition ${
          showAll ? "bg-[#e9e9ee] text-[#8e8e93]" : "bg-[#e9e9ee] font-semibold text-[#3a3a3c]"
        }`}
      >
        &gt;10 €
        <span className="hidden sm:inline">· {showAll ? `visi ${allOrders.length}` : `${orders.length}/${allOrders.length}`}</span>
        {showAll ? null : <span aria-hidden>✓</span>}
      </Link>
    ) : null;
  const paged = queryAdminOrderRows(tableOrders, ordersQuery);
  // «Gaida atsauksmes lūgumu»: no visiem pasūtījumiem, ne tikai redzamās lapas (Nils 02.12).
  const reviewQueueOrders = reviewQueueCandidateRows(tableOrders, Date.now(), (o) =>
    isPartnerHighlightAdminOrder({ partnerId: o.partnerId, notes: o.notes }),
  );
  const moreHref = (() => {
    const p = new URLSearchParams();
    if (showAll) p.set("show_all", "1");
    if (ordersQuery.q) p.set("q", ordersQuery.q);
    if (ordersQuery.sort === "oldest") p.set("sort", "oldest");
    p.set("limit", String(ordersQuery.limit + ordersQuery.pageSize));
    return `/admin/dashboard?${p.toString()}`;
  })();
  /** 03.12: rīkjosla 2 rindās - 1. filtri + plaša meklēšana, 2. skaitītāji (kreisi) un darbības (labi). */
  const toolbarInfo = (
    <>
      {amountChip}
      {archChips}
    </>
  );
  const toolbarActionsEnd = <AdminCreateManualOrderButton compact />;

  return (
    <div className="w-full max-w-none">
      <AdminOrdersListFlash />
      {hasStripeIssue && orders.length > 0 ? (
        <div
          className={`mt-3 max-lg:hidden rounded-2xl border px-4 py-3.5 text-sm shadow-sm max-md:mx-4 max-md:mt-2 max-md:rounded-[14px] max-md:px-3 max-md:py-2 ${
            onlyDemoShown
              ? "border-[var(--color-provin-accent)]/20 bg-[var(--color-provin-accent-soft)]/60 text-[var(--color-apple-text)]"
              : "border-amber-200/90 bg-amber-50/90 text-amber-950"
          }`}
        >
          <p className="font-semibold tracking-tight max-md:text-[13px]">
            {onlyDemoShown ? "Tikai parauga dati" : "Papildu avots (Stripe) nav pieejams"}
          </p>
          <p className={`mt-1.5 leading-relaxed max-md:hidden ${onlyDemoShown ? "text-[var(--color-provin-muted)]" : "text-amber-900/90"}`}>
            {onlyDemoShown
              ? "Īstu maksājumu sarakstu varēsi ielādēt vēlāk, kad serverī būs iestatīts STRIPE_SECRET_KEY. Kamēr turpini dizaina un darba plūsmas uzlabošanu ar demo ierakstiem."
              : stripeError}
          </p>
          {!onlyDemoShown && stripeError ? (
            <p className="mt-2 text-amber-900/85">Zemāk redzami arī parauga pasūtījumi (ja ieslēgti).</p>
          ) : null}
        </div>
      ) : null}

      {hasStripeIssue && orders.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-red-200/90 bg-red-50/95 px-4 py-3.5 text-sm text-red-950 shadow-sm">
          {stripeError}
        </div>
      ) : null}

      {!hasStripeIssue && orders.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-200/90 bg-white px-6 py-12 text-center shadow-sm">
          <p className="font-medium text-[var(--color-apple-text)]">Nav rindu</p>
          <p className="mt-2 text-sm text-[var(--color-provin-muted)]">
            Kad būs apmaksāti pasūtījumi, tie parādīsies šeit.
          </p>
          {!demoPrefOn ? (
            <p className="mt-4 text-sm text-[var(--color-provin-muted)]">
              Lai redzētu paraugus, noņem{" "}
              <code className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-xs">ADMIN_DEMO_ORDERS=0</code> vai
              neiestati šo mainīgo.
            </p>
          ) : null}
        </div>
      ) : null}

      {orders.length > 0 ? (
        <>
          <AdminOrdersTable
            orders={paged.rows}
            reviewQueueOrders={reviewQueueOrders}
            showUnpaidViewSwitch
            phone={{
              nowMs: Date.now(),
              stripeError: onlyDemoShown ? null : stripeError,
              paging: { doneShown: paged.doneShown, doneTotal: paged.doneTotal, moreHref, pageSize: ordersQuery.pageSize },
              extraFilters: [
                ...(hiddenByAmount > 0 || showAll
                  ? [{ id: "amount", label: "Tikai virs 10 €", href: showAll ? "/admin/dashboard" : "/admin/dashboard?show_all=1", on: !showAll }]
                  : []),
                ...archFilters.map((f) => ({ id: f.st, label: `${f.label} (${f.n})`, href: f.href, on: f.on })),
              ],
            }}
            doneOrder={ordersQuery.sort === "oldest" ? "asc" : "desc"}
            toolbarSearch={<AdminOrdersSearchBar />}
            toolbarInfo={toolbarInfo}
            toolbarActions={
              <>
                <AdminUrgentSettingsButton />
                <AdminClientLinkButton />
                <AdminBusinessLinkButton />
                {toolbarActionsEnd}
              </>
            }
          />
          {ordersQuery.q && paged.matched === 0 ? (
            <p className="mt-6 text-center text-sm text-[#86868b] max-lg:hidden">Nekas netika atrasts pēc „{ordersQuery.q}”.</p>
          ) : null}
          <div className="mt-6 flex flex-col items-center gap-2 max-lg:hidden">
            <p className="text-xs text-[#86868b]">
              Aktīvie: {paged.activeCount} · izpildītie: {paged.doneShown} no {paged.doneTotal}
            </p>
            {paged.doneShown < paged.doneTotal ? (
              <Link
                href={moreHref}
                scroll={false}
                prefetch={false}
                className="rounded-lg border border-[#d2d2d7] bg-white px-4 py-2 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
              >
                Ielādēt vēl {Math.min(ordersQuery.pageSize, paged.doneTotal - paged.doneShown)}
              </Link>
            ) : null}
          </div>
        </>
      ) : (
        <div className="mt-4 flex items-center justify-between gap-1.5">
          <AdminOrdersViewSwitch />
          <div className="flex items-center gap-1.5">
            <AdminClientLinkButton />
            <AdminBusinessLinkButton />
            {toolbarInfo}
            {toolbarActionsEnd}
          </div>
        </div>
      )}

      {/* Telefonā eksports ir galvenes izvēlnē "Darbības". */}
      <div className="mt-8 flex flex-wrap items-start justify-end gap-3 border-t border-slate-100/80 pt-4 max-lg:hidden">
        <AdminOrdersExportButton />
      </div>
    </div>
  );
}
