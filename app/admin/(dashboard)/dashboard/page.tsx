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
import { upsellListOverlay } from "@/lib/order-upsell";
import {
  AdminDashboardOrdersEmptyToolbarClient,
  AdminDashboardOrdersSectionClient,
} from "@/components/admin/AdminDashboardOrdersSectionClient";
import { AdminOrdersListFlash } from "@/components/admin/AdminOrdersListFlash";
import { AdminUnpaidOrdersPanel } from "@/components/admin/AdminUnpaidOrdersPanel";
import { listUnpaidAdminOrders, stripeCheckoutSessionDashboardUrl } from "@/lib/admin-unpaid-orders";
import { isMobileUserAgent, parseAdminOrdersQuery, queryAdminOrderRows } from "@/lib/admin-orders-page-query";
import { headers } from "next/headers";
import { loadAdminOrderIngests } from "@/lib/admin-orders-ingest-load";
import { isDealerDataAutoFetchOrder } from "@/lib/dealer-data-job-types";
import { AUCTION_ARCHIVE_STATUS_LV, AUCTION_ARCHIVE_STATUS_TONE, type AuctionArchiveStatus } from "@/lib/auction-archive-offer";
import { readAuctionArchiveOffer } from "@/lib/auction-archive-offer-store";
import { reviewQueueCandidateRows } from "@/lib/review-queue";
import { getB2bPartnerByEmail, getB2bPartnerById } from "@/lib/b2b-partner-store";
import {
  isB2bPackAdminOrder,
  isPartnerHighlightAdminOrder,
  parsePartnerAuditPurposeFromNotes,
  parsePartnerCheckoutLineFromNotes,
  parsePartnerCompanyFromNotes,
  parsePartnerIdFromNotes,
} from "@/lib/b2b-partner-orders";
import { requireAdminPage } from "@/lib/admin-auth";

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
  const [{ rows: allOrders, stripeError }, peeks] = await Promise.all([
    listAdminOrders(),
    listListingPeeks(500).catch(() => [] as Awaited<ReturnType<typeof listListingPeeks>>),
  ]);
  const hiddenByAmount = countAdminOrdersHiddenByAmountFilter(allOrders);
  // Meklējot - viss arhīvs, arī zem 10 €.
  const orders = filterAdminOrdersForDashboard(allOrders, showAll || Boolean(ordersQuery.q));
  const orderIds = orders.map((o) => o.id);
  // „Izpildīts”, krāsa, upsell — no karodziņu indeksa (1 lasījums), nevis 3×N Blob failu.
  const [draftSummaries, { complete: auditCompleteMap, color: auditResultColorMap, upsell: upsellOffers }] = await Promise.all([
    readOrderDraftSummaries(orderIds),
    getOrderFlags(orderIds),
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
    const partnerCompanyName =
      o.companyName?.trim() ||
      parsePartnerCompanyFromNotes(notes) ||
      (partnerId ? partnerNames.get(partnerId) ?? null : null) ||
      (o.customerEmail?.trim() ? partnerNamesByEmail.get(o.customerEmail.trim().toLowerCase()) ?? null : null);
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
  const ingestInfo = await loadAdminOrderIngests(ordersWithInvoice, draftSummaries);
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
  await Promise.all(
    archiveIds.map(async (id) => {
      const doc = await readAuctionArchiveOffer(id).catch(() => null);
      if (doc && doc.status !== "withdrawn") archiveStatus.set(id, doc.status);
    }),
  );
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
        .map((o) => ({ ...o, repeatVin: repeatVin.get(o.id) ?? 0, clientOrders: clientOrders.get(o.id) ?? [] })),
    ),
  );
  const archCount = (st: AuctionArchiveStatus) => [...archiveStatus.values()].filter((v) => v === st).length;
  const archChipDefs = (
    [
      ["pending", "Gaida klienta izvēli"],
      ["chose_archive", "Jāsūta arhīvs"],
      ["chose_refund", "Jāatmaksā"],
      ["archive_sent", "Arhīvs nosūtīts"],
    ] as const
  )
    .filter(([st]) => archCount(st) > 0 || archFilter === st)
    .map(([st, label]) => ({
      st,
      label,
      count: archCount(st),
      active: archFilter === st,
    }));
  const demoPrefOn = isDemoOrdersEnabled();
  const onlyDemoShown = orders.length > 0 && orders.every((o) => o.isDemo);
  const hasStripeIssue = Boolean(stripeError);

  const amountChipProps =
    hiddenByAmount > 0 || showAll
      ? {
          showAll,
          ordersCount: orders.length,
          allCount: allOrders.length,
          hiddenByAmount,
        }
      : null;
  const paged = queryAdminOrderRows(tableOrders, ordersQuery);
  // «Gaida atsauksmes lūgumu»: no visiem pasūtījumiem, ne tikai redzamās lapas (Nils 02.12).
  const reviewQueueOrders = reviewQueueCandidateRows(tableOrders, Date.now(), (o) =>
    isPartnerHighlightAdminOrder({ partnerId: o.partnerId, partnerCompanyName: o.partnerCompanyName, notes: o.notes }),
  );
  const moreHref = (() => {
    const p = new URLSearchParams();
    if (showAll) p.set("show_all", "1");
    if (ordersQuery.q) p.set("q", ordersQuery.q);
    if (ordersQuery.sort === "oldest") p.set("sort", "oldest");
    p.set("limit", String(ordersQuery.limit + ordersQuery.pageSize));
    return `/admin/dashboard?${p.toString()}`;
  })();
  return (
    <div className="w-full max-w-none">
      <AdminOrdersListFlash />
      {hasStripeIssue && orders.length > 0 ? (
        <div
          className={`mt-3 rounded-2xl border px-4 py-3.5 text-sm shadow-sm max-md:mx-4 max-md:mt-2 max-md:rounded-[14px] max-md:px-3 max-md:py-2 ${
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
        <AdminDashboardOrdersSectionClient
          orders={paged.rows}
          reviewQueueOrders={reviewQueueOrders}
          showUnpaidViewSwitch
          doneOrder={ordersQuery.sort === "oldest" ? "asc" : "desc"}
          moreHref={moreHref}
          matchQuery={ordersQuery.q}
          activeCount={paged.activeCount}
          doneShown={paged.doneShown}
          doneTotal={paged.doneTotal}
          matched={paged.matched}
          loadMoreCount={Math.min(ordersQuery.pageSize, paged.doneTotal - paged.doneShown)}
          archChips={archChipDefs}
          amountChip={amountChipProps}
        />
      ) : (
        <AdminDashboardOrdersEmptyToolbarClient archChips={archChipDefs} amountChip={amountChipProps} />
      )}
    </div>
  );
}
