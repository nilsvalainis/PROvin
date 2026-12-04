import { listAdminConsultations } from "@/lib/admin-orders";
import { serializeAdminOrderTableRows } from "@/lib/serialize-admin-order-table";
import { readConsultationDraftSummaries } from "@/lib/admin-consultation-draft-summaries";
import { AdminDashboardHeaderWithMenu } from "@/components/admin/AdminDashboardHeaderWithMenu";
import { AdminOrdersTablePageClient } from "@/components/admin/AdminOrdersTablePageClient";
import { renderProvinText } from "@/lib/provin-wordmark";
import { requireAdminPage } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminConsultationsPage() {
  await requireAdminPage();
  const { rows: consultations, stripeError } = await listAdminConsultations();
  const draftSummaries = await readConsultationDraftSummaries(consultations.map((o) => o.id));
  const rowsWithDraft = consultations.map((o) => {
    const draft = draftSummaries.get(o.id);
    return {
      ...o,
      customerEmail: draft?.customerEmail ? draft.customerEmail : o.customerEmail,
      customerName: draft?.customerName || null,
      customerPhone: draft?.customerPhone || null,
      invoicePdfUrl: null,
    };
  });
  const tableRows = serializeAdminOrderTableRows(rowsWithDraft);
  const onlyDemoShown = consultations.length > 0 && consultations.every((o) => o.isDemo);
  const hasStripeIssue = Boolean(stripeError);

  return (
    <div className="amx amx-pg amx-pg--konsultacijas w-full max-w-none">
      {/* Telefonā virsraksts "Konsultācijas" ir saraksta mobilajā galvenē. */}
      <div className="max-md:hidden">
        <AdminDashboardHeaderWithMenu>
          <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[var(--color-provin-muted)]">
            Apstrādes telpa
          </p>
          <h1 className="mt-1 text-[1.35rem] font-semibold leading-tight tracking-tight text-[var(--color-apple-text)] sm:text-[1.5rem]">
            Konsultācijas
          </h1>
        </AdminDashboardHeaderWithMenu>
      </div>

      {hasStripeIssue && consultations.length > 0 ? (
        <div
          className={`mt-6 rounded-2xl border px-4 max-md:mx-4 py-3.5 text-sm shadow-sm ${
            onlyDemoShown
              ? "border-[var(--color-provin-accent)]/20 bg-[var(--color-provin-accent-soft)]/60 text-[var(--color-apple-text)]"
              : "border-amber-200/90 bg-amber-50/90 text-amber-950"
          }`}
        >
          <p className="font-semibold tracking-tight">
            {onlyDemoShown ? "Tikai parauga dati" : "Stripe nav pieejams"}
          </p>
          <p className={`mt-1.5 leading-relaxed ${onlyDemoShown ? "text-[var(--color-provin-muted)]" : "text-amber-900/90"}`}>
            {onlyDemoShown
              ? "Īstu konsultāciju sarakstu varēsi ielādēt, kad serverī būs STRIPE_SECRET_KEY."
              : stripeError}
          </p>
        </div>
      ) : null}

      {!hasStripeIssue && consultations.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed max-md:mx-4 border-slate-200/90 bg-white px-6 py-12 text-center shadow-sm">
          <p className="font-medium text-[var(--color-apple-text)]">Nav konsultāciju</p>
          <p className="mt-2 text-sm text-[var(--color-provin-muted)]">
            {renderProvinText("Kad klienti apmaksās PROVIN SELECT formu, ieraksti parādīsies šeit.", {
              proAndSuffixClassName: "provin-wordmark-pro--rail-inherit",
              vinAmberOnlyBeforeSelect: true,
            })}
          </p>
        </div>
      ) : null}

      {consultations.length > 0 ? (
        <AdminOrdersTablePageClient
          orders={tableRows}
          orderDetailHrefBase="/admin/konsultacijas"
          orderEditsLocalStorageKeyPrefix="provin-admin-consultation-edits-v1-"
          consultationList
        />
      ) : null}
    </div>
  );
}
