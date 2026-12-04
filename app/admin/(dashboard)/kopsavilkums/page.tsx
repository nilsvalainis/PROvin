import { AdminDashboardHeaderWithMenu } from "@/components/admin/AdminDashboardHeaderWithMenu";
import { AdminMorningSummaryView } from "@/components/admin/AdminMorningSummaryView";
import { loadMorningSummary } from "@/lib/admin-morning-summary-load";
import { requireAdminPage } from "@/lib/admin-auth";

export const metadata = {
  title: "Rīta kopsavilkums",
};

export const dynamic = "force-dynamic";

export default async function AdminMorningSummaryPage() {
  await requireAdminPage();
  const { summary, stripeError } = await loadMorningSummary();

  return (
    <div className="amx amx-pg amx-pg--rits w-full max-w-none">
      <AdminDashboardHeaderWithMenu mobileTitle="Rīta kopsavilkums">
        <h1 className="text-[1.35rem] font-semibold leading-tight tracking-tight text-[var(--color-apple-text)] sm:text-[1.5rem]">
          Rīta kopsavilkums
        </h1>
        <p className="mt-1.5 text-[13px] text-[var(--color-provin-muted)]" data-amx-hint>
          Audita SLA 48 h, dīlera datu 24 h, un neatbildētie ātrie vērtējumi.
        </p>
      </AdminDashboardHeaderWithMenu>
      <div className="mt-5 max-md:px-4">
        <AdminMorningSummaryView summary={summary} stripeError={stripeError} />
      </div>
    </div>
  );
}
