import { notFound, redirect } from "next/navigation";
import { IrissScanListClient } from "@/components/admin/IrissScanListClient";
import { loadIrissScanPageData } from "@/lib/iriss-scan-page-data";
import { readIrissScanForPage } from "@/lib/admin-detail-page-reads";
import { isIrissScanStoreEnabled, isSafeIrissScanId } from "@/lib/iriss-scan-store";
import { requireIrissSectionPage } from "@/lib/staff-auth";
import { adminIrissScanDetailTitle, adminTitleIriss } from "@/lib/admin-page-titles";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  await requireIrissSectionPage("radars");
  const { id } = await params;
  if (!isSafeIrissScanId(id)) return { title: adminTitleIriss("Radars") };
  const rec = await readIrissScanForPage(id).catch(() => null);
  if (!rec) return { title: adminTitleIriss("Radars") };
  return { title: adminIrissScanDetailTitle(rec.brandModel, rec.vin) };
}

export default async function IrissScanDetailPage({ params }: Props) {
  await requireIrissSectionPage("radars");
  if (!isIrissScanStoreEnabled()) {
    redirect("/admin/iriss/scan");
  }
  const { id } = await params;
  if (!isSafeIrissScanId(id)) notFound();
  const rec = await readIrissScanForPage(id);
  if (!rec) notFound();
  const data = await loadIrissScanPageData();
  return (
    <div className="relative min-h-full w-full max-w-none pb-24 sm:pb-8">
      <IrissScanListClient
        rows={data.rows}
        initialListOrder={data.initialListOrder}
        newHitsByScan={data.newHitsByScan}
        finds={data.finds}
        lastReadAt={data.lastReadAt}
        selectedRecord={rec}
        mode="edit"
      />
    </div>
  );
}
