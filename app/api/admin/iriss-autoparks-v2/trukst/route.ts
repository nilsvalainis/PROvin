import { readAutoparksState } from "@/lib/iriss-autoparks-store";
import { autoparksV2Json } from "@/lib/iriss-autoparks-v2-access";
import { AUTOPARKS_MISSING_GROUP_LV, autoparksMissingReport, parseAutoparksMissingGroup } from "@/lib/iriss-autoparks-v2-missing";
import { readAutoparksV2State } from "@/lib/iriss-autoparks-v2-store";
import { listCabinetDocuments } from "@/lib/iriss-logistics-cabinet-store";
import { requireAdminOnlyApi } from "@/lib/staff-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * «Autoparks: kam kas trūkst» (titulbilde, tehniskie lauki, dokumenti, īpašnieks).
 * Tikai lasīšana, tikai administrators. `?grupa=photo|tech|docs|owner` - tikai auto, kam trūkst šīs grupas.
 */
export async function GET(req: Request) {
  const gate = await requireAdminOnlyApi();
  if (!gate.ok) return gate.response;
  const [v1, v2, cabinetDocs] = await Promise.all([readAutoparksState(), readAutoparksV2State(), listCabinetDocuments()]);
  const report = autoparksMissingReport({ cars: v1.cars, files: v1.files ?? [], v2, cabinetDocs });
  const group = parseAutoparksMissingGroup(new URL(req.url).searchParams.get("grupa"));
  return autoparksV2Json({
    ok: true,
    labels: AUTOPARKS_MISSING_GROUP_LV,
    ...report,
    rows: group ? report.rows.filter((r) => r.missing[group]) : report.rows,
  });
}
