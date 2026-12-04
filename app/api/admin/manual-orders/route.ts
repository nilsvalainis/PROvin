/**
 * Manuālie pasūtījumi — izveide, Summas/Laika labošana un dzēšana no admin saraksta.
 * Pasūtījumiem, kas neienāk caur tiešsaistes formu (individuāli piedāvājumi).
 */
import { NextResponse, after } from "next/server";
import { runOrderFreeVinScan } from "@/lib/order-vin-scan-run";
import { getAdminSession } from "@/lib/admin-auth";
import {
  createManualOrder,
  deleteManualOrder,
  updateManualOrder,
} from "@/lib/admin-manual-orders";
import { currentDealerCheckCreatorId } from "@/lib/dealer-check-actor";
import { createDealerCheckManualOrder } from "@/lib/dealer-check-create-manual-order";
import { convertDealerCheckToOrder } from "@/lib/dealer-check-store";
import {
  DEALER_CHECK_MANUAL_ORDER_ORIGIN,
  parseDealerCheckManualOrderBody,
} from "@/lib/dealer-check-manual-order";
import { createVinScanManualOrder } from "@/lib/vin-scan/create-manual-order";
import { parseVinScanManualOrderInput } from "@/lib/vin-scan/manual-order-seed";
import {
  ATRA_MANUAL_ORDER_ORIGIN,
  buildAtraManualOrderSeed,
  parseAtraManualOrderBody,
} from "@/lib/atra-parbaude-manual-order";
import { patchOrderDraft } from "@/lib/admin-order-draft-store";
import { ensureOrderDropboxFolderSafe } from "@/lib/order-dropbox";
import type { OrderDropboxCategory } from "@/lib/order-dropbox-folder";
import {
  payloadTooLargeResponse,
  readRawBodyLimited,
  REQUEST_BODY_LIMIT_ADMIN_MANUAL_ORDER_JSON_BYTES,
} from "@/lib/read-request-body-limited";

/**
 * Dropbox pasūtījuma mape uzreiz pēc izveides (dīlera datiem - pie pirmā faila, Nils 27.11); kļūda pasūtījumu neaptur. Virsmape pēc produkta: dīlera pārbaude ->
 * DILERA DATI, pārējie -> AUDITI. Ja produkts vēlāk mainās (admins sūta Business / Dīlera PDF), mapi pārvieto
 * `notify-report-ready` (`moveOrderDropboxFolderToCategory`).
 */
function dropboxFolderAfter(orderId: string, vin: string | null | undefined, category: OrderDropboxCategory = "audits") {
  after(() => ensureOrderDropboxFolderSafe(orderId, { category, createdMs: Date.now(), vin: vin ?? null }));
}

export const runtime = "nodejs";

function storeErrorStatus(error: string): number {
  if (error === "not_found") return 404;
  if (error === "invalid_id" || error === "invalid_created" || error === "invalid_amount") return 400;
  return 503;
}

export async function POST(req: Request) {
  try {
    const ok = await getAdminSession();
    if (!ok) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const rawBody = await readRawBodyLimited(req, REQUEST_BODY_LIMIT_ADMIN_MANUAL_ORDER_JSON_BYTES);
    if (!rawBody.ok) {
      return payloadTooLargeResponse();
    }
    let body: unknown = null;
    if (rawBody.text.trim()) {
      try {
        body = JSON.parse(rawBody.text) as unknown;
      } catch {
        return NextResponse.json({ error: "invalid_json" }, { status: 400 });
      }
    }
    if (body && typeof body === "object" && (body as Record<string, unknown>).origin === ATRA_MANUAL_ORDER_ORIGIN) {
      // Ātrā pārbaude: viens pasūtījums ar VIN SCAN + dīlera datiem (+ Speckr). Neko maksas neizsauc.
      const parsed = parseAtraManualOrderBody(body);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }
      const created = await createManualOrder({ amountTotal: null });
      if (!created.ok) {
        return NextResponse.json({ error: created.error }, { status: storeErrorStatus(created.error) });
      }
      const orderId = created.record.id;
      const patched = await patchOrderDraft(orderId, buildAtraManualOrderSeed(parsed.input), { force: true });
      if (!patched.ok) {
        console.warn("[atra-parbaude] manual order seed failed", { orderId, error: patched.error });
        return NextResponse.json({ error: patched.error }, { status: storeErrorStatus(patched.error) });
      }
      const checkId = parsed.input.dealer?.checkId;
      if (checkId) {
        const creator = await currentDealerCheckCreatorId();
        await convertDealerCheckToOrder(checkId, orderId, creator).catch((err) => {
          console.error("[atra-parbaude] dealer convert", err);
        });
      }
      const vin = parsed.input.vinScan.vin;
      dropboxFolderAfter(orderId, vin);
      after(() =>
        runOrderFreeVinScan(orderId, { vin, listingUrl: null }).then(
          (r) => console.info("[manual-orders] free VIN SCAN", { orderId, ...r }),
          (err) => console.error("[manual-orders] free VIN SCAN:", err),
        ),
      );
      return NextResponse.json({ ok: true, orderId, record: { id: orderId } });
    }
    if (
      body &&
      typeof body === "object" &&
      (body as Record<string, unknown>).origin === DEALER_CHECK_MANUAL_ORDER_ORIGIN
    ) {
      const parsed = parseDealerCheckManualOrderBody(body);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }
      const created = await createDealerCheckManualOrder(parsed.input);
      if (!created.ok) {
        return NextResponse.json({ error: created.error }, { status: storeErrorStatus(created.error) });
      }
      if (parsed.input.checkId) {
        const creator = await currentDealerCheckCreatorId();
        await convertDealerCheckToOrder(parsed.input.checkId, created.orderId, creator).catch((err) => {
          console.error("[dealer-check] convert", err);
        });
      }
      dropboxFolderAfter(created.orderId, parsed.input.vin, "dealer");
      return NextResponse.json({ ok: true, orderId: created.orderId, record: { id: created.orderId } });
    }
    if (body && typeof body === "object" && "vin" in (body as Record<string, unknown>)) {
      const input = parseVinScanManualOrderInput(body);
      if (!input) {
        return NextResponse.json({ error: "invalid_vin" }, { status: 400 });
      }
      const created = await createVinScanManualOrder(input);
      if (!created.ok) {
        return NextResponse.json({ error: created.error }, { status: storeErrorStatus(created.error) });
      }
      dropboxFolderAfter(created.orderId, input.vin);
      after(() =>
        runOrderFreeVinScan(created.orderId, { vin: input.vin, listingUrl: null }).then(
          (r) => console.info("[manual-orders] free VIN SCAN", { orderId: created.orderId, ...r }),
          (err) => console.error("[manual-orders] free VIN SCAN:", err),
        ),
      );
      return NextResponse.json({ ok: true, orderId: created.orderId, record: { id: created.orderId } });
    }
    const res = await createManualOrder();
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: storeErrorStatus(res.error) });
    }
    return NextResponse.json({ ok: true, record: res.record });
  } catch (e) {
    console.error("[manual-orders] POST", e);
    const msg = e instanceof Error ? e.message : "unknown";
    return NextResponse.json({ error: "server_error", detail: msg }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const ok = await getAdminSession();
    if (!ok) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const body = (await req.json().catch(() => null)) as {
      id?: unknown;
      created?: unknown;
      amountTotal?: unknown;
    } | null;
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json({ error: "missing_id" }, { status: 400 });
    }

    const patch: { created?: number; amountTotal?: number | null } = {};
    if (body?.created !== undefined) {
      if (typeof body.created !== "number" || !Number.isFinite(body.created)) {
        return NextResponse.json({ error: "invalid_created" }, { status: 400 });
      }
      patch.created = body.created;
    }
    if (body?.amountTotal !== undefined) {
      if (body.amountTotal === null) {
        patch.amountTotal = null;
      } else if (typeof body.amountTotal === "number" && Number.isFinite(body.amountTotal)) {
        patch.amountTotal = body.amountTotal;
      } else {
        return NextResponse.json({ error: "invalid_amount" }, { status: 400 });
      }
    }
    if (patch.created === undefined && patch.amountTotal === undefined) {
      return NextResponse.json({ error: "empty_patch" }, { status: 400 });
    }

    const res = await updateManualOrder(id, patch);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: storeErrorStatus(res.error) });
    }
    return NextResponse.json({ ok: true, record: res.record });
  } catch (e) {
    console.error("[manual-orders] PATCH", e);
    const msg = e instanceof Error ? e.message : "unknown";
    return NextResponse.json({ error: "server_error", detail: msg }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const ok = await getAdminSession();
    if (!ok) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const url = new URL(req.url);
    const id = (url.searchParams.get("id") ?? "").trim();
    if (!id) {
      return NextResponse.json({ error: "missing_id" }, { status: 400 });
    }
    const res = await deleteManualOrder(id);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: storeErrorStatus(res.error) });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[manual-orders] DELETE", e);
    const msg = e instanceof Error ? e.message : "unknown";
    return NextResponse.json({ error: "server_error", detail: msg }, { status: 500 });
  }
}
