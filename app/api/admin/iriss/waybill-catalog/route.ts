import { NextResponse } from "next/server";
import { listCsddMakes, matchWaybillModel, searchCsddAddresses } from "@/lib/iriss-csdd-catalog";
import { readCsddCatalog, readCsddLearned } from "@/lib/iriss-csdd-catalog-store";
import { DEFAULT_WAYBILL_ROUTE_FROM, DEFAULT_WAYBILL_VALID_HOURS } from "@/lib/iriss-waybill-create";
import { requireIrissSectionApi } from "@/lib/staff-auth";
import { compactName } from "@/scripts/iriss-ttr/csdd-models-core.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { headers: { "Cache-Control": "private, no-store" } };
const Q_MAX = 120;

/**
 * Pavadzīmju formas izvēlnes no saglabātā CSDD kataloga (uz CSDD neviens pieprasījums neiet):
 * - bez parametriem: nolasītās markas (biežākās pirmās), CSDD nodaļas, pārstāvji (tikai ĪRISS numuriem), noklusējumi, ready;
 * - ?model=<teksts>[&vin=]: { status: sure|choose|none, choice, candidates, make } vai status "unknown" (nav nolasīts);
 * - ?makes=<teksts>: visas CSDD markas, kas atbilst (nolasītās pirmās);
 * - ?makeId=<id>[&q=]: šīs markas modeļi;
 * - ?address=<teksts> vai ?parentId=<kavId|tukšs>: adreses.
 */
export async function GET(req: Request) {
  const gate = await requireIrissSectionApi("pavadzimes");
  if (!gate.ok) return gate.response;
  const params = new URL(req.url).searchParams;
  const get = (k: string) => params.get(k)?.trim().slice(0, Q_MAX);
  try {
    const catalog = await readCsddCatalog();
    if (params.has("model")) {
      const match = matchWaybillModel(catalog, await readCsddLearned(), { text: get("model") ?? "", vin: (get("vin") ?? "").toUpperCase() });
      return NextResponse.json({ ok: true, ...(match ?? { status: "unknown", choice: null, candidates: [], make: null }) }, NO_STORE);
    }
    if (params.has("makes")) return NextResponse.json({ ok: true, makes: listCsddMakes(catalog, get("makes")) }, NO_STORE);
    if (params.has("makeId")) {
      const list = catalog.models[get("makeId") ?? ""];
      const q = compactName(get("q"));
      return NextResponse.json({ ok: true, read: Boolean(list), models: (list ?? []).filter((m) => !q || compactName(m.name).includes(q)) }, NO_STORE);
    }
    if (params.has("address") || params.has("parentId")) {
      const query = { q: get("address"), ...(params.has("parentId") ? { parentId: get("parentId") } : {}) };
      return NextResponse.json({ ok: true, addresses: searchCsddAddresses(catalog, query) }, NO_STORE);
    }
    return NextResponse.json(
      {
        ok: true,
        ready: catalog.makes.length > 0,
        readAt: catalog.readAt,
        makes: listCsddMakes(catalog),
        offices: catalog.offices,
        representatives: catalog.representatives,
        defaults: { routeFrom: `${DEFAULT_WAYBILL_ROUTE_FROM} 75`, csddOfficeId: "24", validHours: DEFAULT_WAYBILL_VALID_HOURS },
      },
      NO_STORE,
    );
  } catch (err) {
    console.error("[iriss-waybill] catalog_failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Neizdevās ielādēt CSDD sarakstus." }, { status: 500, ...NO_STORE });
  }
}
