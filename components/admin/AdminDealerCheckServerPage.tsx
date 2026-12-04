import { Suspense } from "react";
import { AdminDashboardHeaderWithMenu } from "@/components/admin/AdminDashboardHeaderWithMenu";
import { AdminDealerCheckPageClient } from "@/components/admin/AdminDealerCheckPageClient";
import { requireAdminPage } from "@/lib/admin-auth";
import { currentDealerCheckCreatorId } from "@/lib/dealer-check-actor";
import {
  DEALER_CHECK_PAGE_PATH,
  isSafeDealerCheckId,
  parseDealerCheckSearchPlate,
  parseDealerCheckSearchVin,
  type DealerCheckRecord,
} from "@/lib/dealer-check";
import { prefetchDealerCheckCsdd } from "@/lib/dealer-check-csdd-prefetch";
import type { DealerCheckHistoryEntry } from "@/lib/dealer-check-history";
import { listDealerCheckEntries, readOwnedDealerCheck } from "@/lib/dealer-check-store";

export type DealerCheckSearchParams = { vin?: string; no?: string; vn?: string; id?: string };

/**
 * «Dīlera dati» lapa - kopīga PRO (/admin/dilera-dati) un IRISS (/admin/iriss/dilera-dati) izvēlnei.
 * Tikai admins (tas maksā naudu): darbiniekam `requireAdminPage` neļauj.
 */
export async function AdminDealerCheckServerPage({
  searchParams,
  basePath = DEALER_CHECK_PAGE_PATH,
}: {
  searchParams?: Promise<DealerCheckSearchParams>;
  basePath?: string;
}) {
  await requireAdminPage();
  const sp = searchParams ? await searchParams : undefined;
  const initialId = isSafeDealerCheckId(sp?.id ?? "") ? (sp?.id ?? "") : "";
  let saved: DealerCheckRecord | null = null;
  let initialEntries: DealerCheckHistoryEntry[] = [];
  try {
    const creator = await currentDealerCheckCreatorId();
    initialEntries = await listDealerCheckEntries(creator);
    if (initialId) saved = await readOwnedDealerCheck(initialId, creator);
  } catch {
    saved = null;
    initialEntries = [];
  }
  const searchVin = saved?.vin || parseDealerCheckSearchVin(sp?.vin ?? "");
  const searchPlate = saved?.plate || parseDealerCheckSearchPlate(sp?.vn ?? "");
  const fromAutoparks = !saved && sp?.no === "autoparks";
  const prefetched = saved?.csddSnapshot
    ? { vin: searchVin, plate: searchPlate, csdd: saved.csddSnapshot, message: "" }
    : await prefetchDealerCheckCsdd({ vin: searchVin, plate: searchPlate });
  return (
    <div className="w-full max-w-none">
      <AdminDashboardHeaderWithMenu
        hideOnPhone
        mobileTitle="Dīlera datu pārbaude"
        mobileSubtitle="Iekšējā · bez klienta pasūtījuma · ADMIN"
      >
        {null}
      </AdminDashboardHeaderWithMenu>
      <Suspense fallback={<p className="text-[12px] text-[#86868b]">Ielādē…</p>}>
        <AdminDealerCheckPageClient
          initialVin={prefetched.vin || searchVin}
          initialPlate={prefetched.plate || searchPlate}
          initialCsdd={prefetched.csdd}
          initialCsddMessage={prefetched.message}
          fromAutoparks={fromAutoparks}
          initialRecord={saved}
          initialEntries={initialEntries}
          basePath={basePath}
        />
      </Suspense>
    </div>
  );
}
