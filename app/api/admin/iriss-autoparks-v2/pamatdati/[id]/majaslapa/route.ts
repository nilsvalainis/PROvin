import { emptyV2Web, normalizeV2Web, type V2Web } from "@/lib/iriss-autoparks-v2";
import { autoparksV2Json, requireAutoparksV2Api } from "@/lib/iriss-autoparks-v2-access";
import { readAutoparksV2Car, updateCarV2 } from "@/lib/iriss-autoparks-v2-store";
import { siteBodyTypeLv, siteErrorLv, siteView } from "@/lib/iriss-site";
import { siteSyncConfigured, syncCarToSite, unlinkCarFromSite, type SiteSyncChoice } from "@/lib/iriss-site-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Bildes sūta pa dažām; viena slikta savienojuma reize nedrīkst pārtraukt ierakstīšanu. */
export const maxDuration = 300;

type Ctx = { params: Promise<{ id: string }> };

async function view(id: string) {
  const found = await readAutoparksV2Car(id);
  return found ? siteView(found.car, found.v2, siteSyncConfigured()) : null;
}

async function jsonBody(req: Request): Promise<Record<string, unknown> | null> {
  const body = (await req.json().catch(() => null)) as unknown;
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

export async function GET(_req: Request, ctx: Ctx) {
  const gate = await requireAutoparksV2Api("pamatdati");
  if (!gate.ok) return gate.response;
  const v = await view((await ctx.params).id);
  return v ? autoparksV2Json({ ok: true, view: v }) : autoparksV2Json({ error: "not_found" }, 404);
}

const KEYS = ["show", "bodyType", "colorLabel", "actionPriceEur", "vatIncluded", "warranty", "tradeIn", "descriptionLv", "photoIds"] as const;

/** Saglabā cilnes laukus Autoparkā (uz mājaslapu vēl nesūta). */
export async function PATCH(req: Request, ctx: Ctx) {
  const gate = await requireAutoparksV2Api("pamatdati");
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  const body = await jsonBody(req);
  if (!body) return autoparksV2Json({ error: "invalid_json" }, 400);
  if (!(await readAutoparksV2Car(id))) return autoparksV2Json({ error: "not_found" }, 404);
  if (typeof body.bodyType === "string" && body.bodyType && !siteBodyTypeLv(body.bodyType)) return autoparksV2Json({ error: "invalid_body_type" }, 400);
  await updateCarV2(
    id,
    (c) => {
      const prev = c.web ?? emptyV2Web();
      const picked = Object.fromEntries(KEYS.filter((k) => k in body).map((k) => [k, body[k]]));
      const next: V2Web = { ...normalizeV2Web({ ...prev, ...picked })!, sync: prev.sync };
      const show = (k: (typeof KEYS)[number], w: V2Web) =>
        k === "photoIds" ? (w.photoIds ? `${w.photoIds.length} bildes` : "") : k === "bodyType" ? siteBodyTypeLv(w.bodyType) : typeof w[k] === "boolean" ? (w[k] ? "Jā" : "Nē") : w[k];
      const changed = KEYS.filter((k) => JSON.stringify(prev[k]) !== JSON.stringify(next[k]));
      if (changed.length) c.web = next;
      return {
        result: null,
        write: changed.length > 0,
        history: changed.map((k) => ({ field: `web.${k}`, from: show(k, prev), to: show(k, next) })),
      };
    },
    { id: gate.actorId, name: gate.actorName },
  );
  return autoparksV2Json({ ok: true, view: await view(id) });
}

/** Sūta uz mājaslapu. `{ choice: "new" | { siteId, confirm }, skip, unlink }`. */
export async function POST(req: Request, ctx: Ctx) {
  const gate = await requireAutoparksV2Api("pamatdati");
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  const body = (await jsonBody(req)) ?? {};
  if (!(await readAutoparksV2Car(id))) return autoparksV2Json({ error: "not_found" }, 404);
  if (body.unlink === true) {
    const r = await unlinkCarFromSite(id);
    return autoparksV2Json({ ok: true, result: r.ok ? { state: "hidden" } : { state: "error", error: r.error, text: siteErrorLv(r.error) }, view: await view(id) });
  }
  const c = body.choice as { siteId?: unknown; confirm?: unknown } | "new" | undefined;
  const choice: SiteSyncChoice =
    c === "new" ? "new" : c && typeof c === "object" && Number.isInteger(c.siteId) && Number(c.siteId) > 0 ? { siteId: Number(c.siteId), confirm: c.confirm === true } : null;
  const skip = Array.isArray(body.skip) ? body.skip.filter((x): x is string => typeof x === "string").slice(0, 40) : [];
  const result = await syncCarToSite(id, { choice, skip });
  return autoparksV2Json({ ok: true, result: result.state === "error" ? { ...result, text: siteErrorLv(result.error) } : result, view: await view(id) });
}
