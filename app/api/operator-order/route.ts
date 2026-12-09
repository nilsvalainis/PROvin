import { ensureOrderDropboxFolderSafe } from "@/lib/order-dropbox";
import { NextResponse, after } from "next/server";
import { createOperatorOrderWithFields } from "@/lib/create-operator-order";
import { runOrderFreeVinScan } from "@/lib/order-vin-scan-run";
import { resolveOrderVinFromPlate } from "@/lib/order-plate-vin-resolve";
import { getClientIpFromRequest } from "@/lib/client-ip";
import {
  canonicalizeListingUrl,
  clipOrderEmail,
  clipOrderListingUrl,
  clipOrderPhone,
  getOrderContactFieldErrors,
  isPlausibleListingUrl,
  normalizeVin,
  VIN_INCOMPLETE_LENGTH_ERROR_LV,
  vinOrPlateErrorMessage,
} from "@/lib/order-field-validation";
import { publicJsonObject, readPublicJsonBody } from "@/lib/public-api-input";
import { operatorOrderConfigured, verifyOperatorOrderKey } from "@/lib/operator-order-auth";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const NOTES_MAX = 500;
const NAME_MAX = 120;
const CHECKOUT_MAX_PER_WINDOW = 20;
const CHECKOUT_WINDOW_MS = 10 * 60 * 1000;

type OperatorOrderBody = {
  operatorKey?: unknown;
  vin?: unknown;
  listingUrl?: unknown;
  email?: unknown;
  phone?: unknown;
  name?: unknown;
  notes?: unknown;
};

function storeErrorStatus(error: string): number {
  if (error === "store_disabled" || error === "store_not_durable") return 503;
  if (error === "not_found" || error === "invalid_session") return 404;
  return 500;
}

export async function GET() {
  return NextResponse.json(
    { error: "Izmanto POST ar JSON (pasūtījuma lauki un operatorKey)." },
    { status: 405, headers: { Allow: "POST" } },
  );
}

export async function POST(req: Request) {
  if (!operatorOrderConfigured()) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const ip = getClientIpFromRequest(req);
  const rl = await checkRateLimit(`operator-order:${ip}`, CHECKOUT_MAX_PER_WINDOW, CHECKOUT_WINDOW_MS);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Pārāk daudz pieprasījumu. Uzgaidi un mēģini vēlreiz." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  const parsed = await readPublicJsonBody(req);
  if (!parsed.ok) {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const body = publicJsonObject(parsed.value);
  if (!body) {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const raw = body as OperatorOrderBody;

  const headerKey = req.headers.get("x-operator-order-key")?.trim() ?? "";
  const bodyKey = typeof raw.operatorKey === "string" ? raw.operatorKey.trim() : "";
  const operatorKey = headerKey || bodyKey;
  if (!verifyOperatorOrderKey(operatorKey)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const vin = typeof raw.vin === "string" ? normalizeVin(raw.vin) : "";
  const listingUrl =
    typeof raw.listingUrl === "string" ? canonicalizeListingUrl(clipOrderListingUrl(raw.listingUrl)) : "";
  const email = typeof raw.email === "string" ? clipOrderEmail(raw.email) : "";
  const phone = typeof raw.phone === "string" ? clipOrderPhone(raw.phone) : "";
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, NAME_MAX) : "";
  const notesRaw = typeof raw.notes === "string" ? raw.notes.trim() : "";
  const notes = notesRaw.slice(0, NOTES_MAX);

  const errors: string[] = [];
  const vinError = vinOrPlateErrorMessage(vin, {
    vin: "Ievadi derīgu VIN kodu vai numurzīmi.",
    vinLength: VIN_INCOMPLETE_LENGTH_ERROR_LV,
  });
  if (vinError) {
    errors.push(vinError);
  }
  if (listingUrl && !isPlausibleListingUrl(listingUrl)) {
    errors.push("Norādi pilnu sludinājuma saiti (ne tikai vietnes sakni).");
  }
  const contact = getOrderContactFieldErrors(email, phone);
  if (contact.email) errors.push("Ievadi derīgu e-pasta adresi.");
  if (contact.phone) errors.push("Ievadi derīgu tālruņa numuru.");

  if (errors.length > 0) {
    return NextResponse.json({ error: errors[0], errors }, { status: 400 });
  }

  const created = await createOperatorOrderWithFields({
    vin,
    listingUrl: listingUrl || undefined,
    email,
    phone,
    name: name || undefined,
    notes: notes || undefined,
  });

  if (!created.ok) {
    return NextResponse.json({ error: created.error }, { status: storeErrorStatus(created.error) });
  }

  after(() => ensureOrderDropboxFolderSafe(created.orderId, { category: "audits", createdMs: Date.now(), vin }));
  after(async () => {
    try {
      const resolved = await resolveOrderVinFromPlate(created.orderId, {
        stripeVin: vin,
        listingUrl: listingUrl || null,
        runDownstream: true,
      });
      const effectiveVin = resolved.effectiveVin ?? vin;
      if (!resolved.effectiveVin) {
        console.info("[operator-order] plate→vin", { orderId: created.orderId, ...resolved });
        return;
      }
      // Numurzīmei bezmaksas avotus un VIN SCAN jau palaida runDownstream; VIN ievadei - šeit.
      if (resolved.reason === "already_vin") {
        await runOrderFreeVinScan(created.orderId, { vin: effectiveVin, listingUrl: listingUrl || null });
      }
    } catch (err) {
      console.error("[operator-order] plate→vin / VIN SCAN:", err);
    }
  });

  return NextResponse.json({ ok: true, orderId: created.orderId });
}
