import { AdminAuctionArchivePageClient } from "@/components/admin/AdminAuctionArchivePageClient";
import { requireAdminPage } from "@/lib/admin-auth";
import { normalizeVin } from "@/lib/order-field-validation";
import { thecarapiAdminStatus } from "@/lib/thecarapi-cc-vin";

export const metadata = {
  title: "Izsoļu portālu arhīvs",
};

export const dynamic = "force-dynamic";

export default async function AdminAuctionArchivePage({
  searchParams,
}: {
  searchParams?: Promise<{ vin?: string }>;
}) {
  await requireAdminPage();
  const sp = searchParams ? await searchParams : undefined;
  const initialVin = normalizeVin(sp?.vin ?? "");
  const thecarapi = initialVin ? await thecarapiAdminStatus(initialVin).catch(() => null) : null;
  return (
    <>
      <AdminAuctionArchivePageClient
        initialVin={initialVin}
        thecarapi={
          thecarapi
            ? {
                enabled: thecarapi.enabled,
                used: thecarapi.used,
                cap: thecarapi.cap,
                cachedSummary: thecarapi.cache?.summary ?? "",
                cachedStatus: thecarapi.cache?.status ?? "",
                cachedAt: thecarapi.cache?.cachedAt ?? "",
                cacheHasDetail: thecarapi.cacheHasDetail,
                records: thecarapi.records,
              }
            : null
        }
      />
    </>
  );
}
