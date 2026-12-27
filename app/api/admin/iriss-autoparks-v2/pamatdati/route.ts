import { after } from "next/server";
import { isAutoparksOwner } from "@/lib/iriss-autoparks";
import { autoparksNewCarErrors } from "@/lib/iriss-autoparks-new-car";
import { linkAutoparksCarToDropbox } from "@/lib/iriss-autoparks-dropbox-sync";
import { createAutoparksCarDedup, readAutoparksState } from "@/lib/iriss-autoparks-store";
import { autoparksV2Json, requireAutoparksV2Api } from "@/lib/iriss-autoparks-v2-access";
import { autoparksV2ListRows } from "@/lib/iriss-autoparks-v2-list";
import { readAutoparksV2State } from "@/lib/iriss-autoparks-v2-store";
import { carIdsWithActiveLogistics, findActiveOrderForVin } from "@/lib/iriss-autoparks-transit";
import { isLogisticsOrderActive } from "@/lib/iriss-logistics-archive";
import { listLogisticsOrders } from "@/lib/iriss-logistics-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Saraksts (T1, D1). Bez summām. */
export async function GET() {
  const gate = await requireAutoparksV2Api("pamatdati");
  if (!gate.ok) return gate.response;
  const [v1, v2, orders] = await Promise.all([readAutoparksState(), readAutoparksV2State(), listLogisticsOrders().catch(() => null)]);
  const activeLogistics = orders ? carIdsWithActiveLogistics(v1.cars, orders, isLogisticsOrderActive, v2) : undefined;
  return autoparksV2Json({ ok: true, cars: autoparksV2ListRows(v1.cars, v2, { activeLogistics }) });
}

/**
 * "+ Auto": jauns ieraksts (vecie netiek aiztikti); /STOCK mape tiek sasaistīta pēc atbildes.
 * P2 (Nils 20.11): noklusējums «Noliktavā»; «Ceļā» tikai, ja ir aktīvs Loģistikas ieraksts ar šo VIN (tiek sasaistīts).
 */
export async function POST(req: Request) {
  const gate = await requireAutoparksV2Api("pamatdati");
  if (!gate.ok) return gate.response;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return autoparksV2Json({ error: "invalid_json" }, 400);
  }
  const t = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");
  const vin = t("vin").replace(/[\s-]/g, "");
  if (!t("make").trim() && !t("model").trim() && !vin) return autoparksV2Json({ error: "missing_car" }, 400);
  const wrong = autoparksNewCarErrors({ vin, year: t("year") });
  if (wrong.vin || wrong.year) return autoparksV2Json({ error: wrong.vin ? "invalid_vin" : "invalid_year" }, 400);
  let orderId = "";
  if (body.status === "in_transit") {
    const order = findActiveOrderForVin(await listLogisticsOrders(), vin, isLogisticsOrderActive);
    if (!order) return autoparksV2Json({ error: "no_logistics" }, 409);
    orderId = order.id;
  }
  // Bugfix 20.11: auto jau Autoparkā (VIN, arī v2 / saīsināts) - atgriež esošā id, dublikātu neveido.
  const { car, created, matchedBy } = await createAutoparksCarDedup(
    {
      orderId,
      make: t("make"),
      model: t("model"),
      vin,
      year: t("year").trim(),
      color: t("color"),
      status: orderId ? "in_transit" : "prep_waiting",
      owner: isAutoparksOwner(body.owner) ? body.owner : "IRISS",
    },
    { id: gate.actorId, name: gate.actorName },
  );
  if (created) after(() => linkAutoparksCarToDropbox(car.id));
  return autoparksV2Json({ ok: true, id: car.id, existing: !created, matchedBy });
}
