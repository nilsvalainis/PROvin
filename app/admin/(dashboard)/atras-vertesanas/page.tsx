import { AdminQuickEvalList, type QuickEvalTab } from "@/components/admin/AdminQuickEvalList";
import { LargeTitle, Page, StateBox } from "@/components/admin/ios/ui";
import { requireAdminPage } from "@/lib/admin-auth";
import { paidProductLabel } from "@/lib/admin-customer-identity";
import { listPaidCheckoutSessions } from "@/lib/admin-orders";
import { loadListingPeekConversionStats } from "@/lib/listing-peek-conversion-load";
import { listingPeekReminderDue } from "@/lib/listing-peek-reminder";
import { listListingPeeks, type ListingPeekEntry } from "@/lib/listing-peek-store";
import { canonicalizeListingUrl } from "@/lib/order-field-validation";
import { readQuickEval } from "@/lib/quick-eval-store";
import { readMessageTemplatesDoc } from "@/lib/messages/message-templates-store";
import { buildListingPeekLibrary } from "@/lib/listing-peek-library";
import { quickEvalBasics, quickEvalDraft, quickEvalListRow, quickEvalWaitingSummary, sortQuickEvalPeeks } from "@/lib/quick-eval-view";

export const dynamic = "force-dynamic";

const TABS: readonly QuickEvalTab[] = ["pending", "completed", "rejected", "all"];
const SHOWN = 80;

function inTab(e: ListingPeekEntry, tab: QuickEvalTab): boolean {
  if (tab === "all") return true;
  if (tab === "pending") return e.status === "new" || e.status === "in_progress";
  return e.status === tab;
}

function matchesQuery(e: ListingPeekEntry, q: string): boolean {
  if (!q) return true;
  const hay = [e.email, e.phone, e.vin, e.listingUrl, e.comment].join(" ").toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((t) => hay.includes(t));
}

export default async function AdminListingPeeksPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string; q?: string }>;
}) {
  await requireAdminPage();
  const sp = searchParams ? await searchParams : undefined;
  const tab = TABS.find((t) => t === sp?.tab) ?? "pending";
  const q = (sp?.q ?? "").trim();
  const entries = await listListingPeeks(200).catch((err) => {
    console.error("[atras-vertesanas] list read failed", err instanceof Error ? err.message : err);
    return null;
  });
  // Lasīšanas kļūda nav «0 pieteikumu».
  if (!entries) {
    return (
      <Page>
        <LargeTitle>Ātrie</LargeTitle>
        <StateBox kind="error" title="Neizdevās nolasīt" text="Dati nav pazuduši. Pārlādē lapu pēc brīža." />
      </Page>
    );
  }
  const counts = Object.fromEntries(TABS.map((t) => [t, entries.filter((e) => inTab(e, t)).length])) as Record<QuickEvalTab, number>;
  const found = sortQuickEvalPeeks(entries.filter((e) => inTab(e, tab) && matchesQuery(e, q)));
  const shown = found.slice(0, SHOWN);
  const [docs, stats, templates] = await Promise.all([
    Promise.all(shown.map((e) => readQuickEval(e.id).catch(() => null))),
    loadListingPeekConversionStats().catch(() => null),
    readMessageTemplatesDoc({ fresh: true }).catch(() => null),
  ]);
  // Pasūtījumus vajag tikai, lai nosauktu nopirkto produktu.
  const exportedTo = new Set(docs.flatMap((d) => (d?.exports ?? []).map((x) => x.sessionId)));
  const paid = exportedTo.size ? await listPaidCheckoutSessions().catch(() => []) : [];
  const product = new Map(paid.filter((r) => exportedTo.has(r.id)).map((r) => [r.id, paidProductLabel({ checkoutLine: r.checkoutLine, amountTotalCents: r.amountTotal })]));
  const library = buildListingPeekLibrary(templates);
  const now = Date.now();
  const rows = shown.map((peek, i) => {
    const doc = docs[i] ?? null;
    const listingUrl = canonicalizeListingUrl(peek.listingUrl);
    const exports = doc?.exports ?? [];
    return quickEvalListRow({
      peek,
      basics: quickEvalBasics({ peek, doc, listingUrl, now }),
      listingUrl,
      exported: exports.length > 0,
      remind: listingPeekReminderDue(peek, { bought: exports.length > 0 }, now),
      // Automātiski ģenerētais teksts nav operatora iesākts melnraksts.
      hasDraft: quickEvalDraft(peek, doc?.summary?.comment, library)?.source === "manual",
      bought: exports.map((x) => product.get(x.sessionId)).find(Boolean) ?? null,
      now,
    });
  });
  const lv = (n: number) => n.toLocaleString("lv-LV");
  const conversion =
    stats && stats.conversionRatePct != null && stats.uniquePeople > 0
      ? {
          value: `${stats.conversionRatePct.toLocaleString("lv-LV", { maximumFractionDigits: 1 })} %`,
          sub: `${lv(stats.convertedPeople)} no ${lv(stats.uniquePeople)} klientiem`,
        }
      : null;

  return <AdminQuickEvalList rows={rows} total={found.length} tab={tab} query={q} counts={counts} waiting={quickEvalWaitingSummary(entries.filter((e) => inTab(e, "pending")), now)} conversion={conversion} />;
}
