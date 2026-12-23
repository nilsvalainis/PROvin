import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { normalizeVin } from "@/lib/order-field-validation";
import { checkRateLimit } from "@/lib/rate-limit";
import { rigaDate } from "@/lib/vin-check-stats";
import { isPreviewVin, vinPreviewEnabled, type VinPreviewEvent } from "@/lib/vin-preview";
import { runVinPreview, type VinPreviewResult } from "@/lib/vin-preview-sources";

export const runtime = "nodejs";
export const maxDuration = 15;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Klients pārbauda dažus auto; vairāk ir datu izsūkšana. */
const IP_BURST = { max: 8, windowMs: 10 * 60 * 1000 };
const IP_DAY = { max: 25, windowMs: DAY_MS };
/** Visiem kopā dienā (tikai jauni VIN, ne kešs). */
const GLOBAL_DAY_MAX = 1_000;

/** Instances kešs pēc VIN. Nepilnu rezultātu nekešo, lai avota kļūda nepaliek uz stundām. */
const cache = new Map<string, { at: number; result: VinPreviewResult }>();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CACHE_MAX = 500;

function fail(error: string, status: number, retryAfterSec?: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store", ...(retryAfterSec ? { "Retry-After": String(retryAfterSec) } : {}) } },
  );
}

/**
 * Priekšskats pirms apmaksas: NDJSON straume `{items}` ... `{items, state}`. Tikai veids, skaits un gadi.
 * POST, lai VIN nenonāk URL žurnālos. Kamēr karogs izslēgts - 404 visiem, izņemot admin sesiju.
 */
export async function POST(req: Request) {
  if (!vinPreviewEnabled() && !(await getAdminSession())) return fail("not_found", 404);
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return fail("forbidden", 403);

  const body = (await req.json().catch(() => null)) as { vin?: unknown } | null;
  const vin = typeof body?.vin === "string" ? normalizeVin(body.vin.slice(0, 40)) : "";
  if (!isPreviewVin(vin)) return fail("invalid_vin", 400);

  const ip = getClientIpFromRequest(req);
  for (const [key, limit] of [
    [`vin-preview-burst:${ip}`, IP_BURST],
    [`vin-preview-day:${ip}`, IP_DAY],
  ] as const) {
    const rl = await checkRateLimit(key, limit.max, limit.windowMs);
    if (!rl.ok) return fail("rate_limited", 429, rl.retryAfterSec);
  }

  const hit = cache.get(vin);
  const cached = hit && Date.now() - hit.at < CACHE_TTL_MS ? hit.result : null;
  if (!cached) {
    const rl = await checkRateLimit(`vin-preview-global:${rigaDate()}`, GLOBAL_DAY_MAX, DAY_MS);
    if (!rl.ok) return fail("daily_cap", 503);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: VinPreviewEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          open = false; // klients aizgāja
        }
      };
      const result = cached ?? (await runVinPreview(vin, { onItems: (items) => send({ items }) }));
      if (!cached && result.state !== "unavailable") {
        if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
        cache.set(vin, { at: Date.now(), result });
      }
      send(result);
      if (open) controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
