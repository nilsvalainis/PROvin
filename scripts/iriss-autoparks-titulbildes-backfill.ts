/**
 * Autoparks titulbildes un izsoles lauku backfill (Nils 28.10).
 *
 *   npx tsx --import ./scripts/stub-server-only.mjs scripts/iriss-autoparks-titulbildes-backfill.ts --dry-run
 *   npx tsx --import ./scripts/stub-server-only.mjs scripts/iriss-autoparks-titulbildes-backfill.ts --apply
 *
 * Prasa ADMIN_IRISS_LOGISTICS_DIR (vai VERCEL ar Blob). Pirms --apply veido JSON dublējumu mapē backfill/.
 */
import fs from "node:fs/promises";
import path from "node:path";

const APPLY = process.argv.includes("--apply");

async function main() {
  const {
    readAutoparksState,
  } = await import("@/lib/iriss-autoparks-store");
  const {
    buildAutoparksAuctionFillPlanForCar,
    applyAutoparksAuctionFillPlan,
  } = await import("@/lib/iriss-autoparks-auction-fill-server");

  const v1 = await readAutoparksState();
  const { readAutoparksV2State } = await import("@/lib/iriss-autoparks-v2-store");
  const v2 = await readAutoparksV2State();

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = path.join(process.env.ADMIN_IRISS_LOGISTICS_DIR || process.cwd(), "backfill", stamp);
  await fs.mkdir(backupDir, { recursive: true });
  await fs.writeFile(path.join(backupDir, "autoparks.json"), JSON.stringify(v1, null, 2));
  await fs.writeFile(path.join(backupDir, "autoparks-v2.json"), JSON.stringify(v2, null, 2));
  console.log(`Dublējums: ${backupDir}`);

  const actor = { id: "backfill", name: "Titulbildes backfill" };
  let changed = 0;

  for (const car of v1.cars) {
    const plan = await buildAutoparksAuctionFillPlanForCar(car.id, { allowRelay: false });
    if (!plan) continue;
    const bulk = Object.entries(plan.bulk.updates).map(([field, value]) => ({
      field,
      value,
      source: plan.bulkFieldSources[field as keyof typeof plan.bulkFieldSources] ?? "",
    }));
    const extras = Object.entries(plan.extras).map(([field, spec]) => ({ field, value: spec!.value, source: spec!.source }));
    const line = {
      carId: car.id,
      vin: car.vin,
      bulk,
      extras,
      titlePhoto: plan.titlePhoto,
      skippedBulk: plan.bulk.skippedExisting,
      invalidBulk: plan.bulk.invalid,
    };
    const hasWork = bulk.length > 0 || extras.length > 0 || plan.titlePhoto.action === "set";
    if (!hasWork) continue;
    console.log(JSON.stringify(line));
    if (APPLY) {
      const res = await applyAutoparksAuctionFillPlan(plan, actor);
      if (res.updatedFields.length) changed += 1;
    }
  }

  console.log(APPLY ? `Pielietots: ${changed} auto` : "Dry-run (bez rakstīšanas). Lai rakstītu, palaid ar --apply");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});