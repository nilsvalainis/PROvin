import { autoparksV2Json, requireAutoparksV2Api } from "@/lib/iriss-autoparks-v2-access";
import { readAutoparksState } from "@/lib/iriss-autoparks-store";
import { readAutoparksV2State } from "@/lib/iriss-autoparks-v2-store";
import {
  applyAutoparksAuctionFillPlan,
  buildAutoparksAuctionFillPlanForCar,
} from "@/lib/iriss-autoparks-auction-fill-server";
import { mutateLogisticsJsonFile } from "@/lib/iriss-logistics-store";
import { AUTOPARKS_V2_FILE } from "@/lib/iriss-autoparks-v2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST ?apply=1 - staff ar pamatdati; noklusējums dry-run. */
export async function POST(req: Request) {
  const gate = await requireAutoparksV2Api("pamatdati");
  if (!gate.ok) return gate.response;

  const url = new URL(req.url);
  const apply = url.searchParams.get("apply") === "1";

  const [v1, v2] = await Promise.all([readAutoparksState(), readAutoparksV2State()]);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await mutateLogisticsJsonFile(`backfill/autoparks-${stamp}.json`, async () => ({ next: v1, result: undefined })).catch(() => null);
  await mutateLogisticsJsonFile(`backfill/autoparks-v2-${stamp}.json`, async () => ({ next: v2, result: undefined })).catch(() => null);

  const actor = { id: gate.actorId, name: gate.actorName };
  const rows: unknown[] = [];
  let applied = 0;

  for (const car of v1.cars) {
    const plan = await buildAutoparksAuctionFillPlanForCar(car.id, { allowRelay: false });
    if (!plan) continue;
    const bulk = Object.entries(plan.bulk.updates).map(([field, value]) => ({
      field,
      value,
      source: plan.bulkFieldSources[field as keyof typeof plan.bulkFieldSources] ?? "",
    }));
    const extras = Object.entries(plan.extras).map(([field, spec]) => ({ field, value: spec!.value, source: spec!.source }));
    const row = { carId: car.id, bulk, extras, titlePhoto: plan.titlePhoto };
    const hasWork = bulk.length > 0 || extras.length > 0 || plan.titlePhoto.action === "set";
    if (!hasWork) continue;
    rows.push(row);
    if (apply) {
      const res = await applyAutoparksAuctionFillPlan(plan, actor);
      if (res.updatedFields.length) applied += 1;
    }
  }

  return autoparksV2Json({
    ok: true,
    dryRun: !apply,
    backupPrefix: `backfill/autoparks-${stamp}`,
    backupV2File: AUTOPARKS_V2_FILE,
    cars: rows.length,
    applied,
    rows,
  });
}