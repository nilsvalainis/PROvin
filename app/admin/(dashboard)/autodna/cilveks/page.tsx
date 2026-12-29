import { AdminAutodnaHumanView } from "@/components/admin/AdminAutodnaHumanView";
import { requireAdminPage } from "@/lib/admin-auth";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";

export const metadata = { title: "AutoDNA" };
export const dynamic = "force-dynamic";

/**
 * AutoDNA «ieliec ķeksi» (push saite un pogas pasūtījumā): tikai ielogotam adminam. Releja noVNC skats ir iegults
 * šajā lapā (iframe), nevis pāradresācija uz citu domēnu (sākuma ekrāna lietotne to neatvēra). Ķeksi liek tikai cilvēks.
 */
export default async function AutodnaHumanStepPage({ searchParams }: { searchParams?: Promise<{ ref?: string | string[] }> }) {
  await requireAdminPage();
  const raw = (await searchParams)?.ref;
  const ref = typeof raw === "string" && isSafeOrderDraftSessionId(raw) ? raw : "";
  return <AdminAutodnaHumanView initialRef={ref} />;
}
