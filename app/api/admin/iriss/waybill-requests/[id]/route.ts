import { NextResponse, after } from "next/server";
import { wakeAivars } from "@/lib/iriss-aivars-wake";
import {
  WAYBILL_RETRY_CHECK_CSDD_TEXT,
  waybillAivarsReply,
  waybillChatPayload,
  waybillDocForViewer,
  waybillDocWithoutOrders,
  waybillRequestDismissable,
  waybillRequestVisibleTo,
  waybillRequestWithoutOrder,
} from "@/lib/iriss-waybill-requests";
import { dismissWaybillRequestForActor } from "@/lib/iriss-waybill-dismissed-store";
import {
  cancelWaybillRequest,
  readWaybillRequestsDoc,
  replaceBusyWaybillRequest,
  retryWaybillRequest,
} from "@/lib/iriss-waybill-requests-store";
import { catalogModelChoice, type CsddModelChoice } from "@/lib/iriss-csdd-catalog";
import { readCsddCatalog, rememberCsddModel } from "@/lib/iriss-csdd-catalog-store";
import { waybillAutoContext } from "@/lib/iriss-waybill-auto-server";
import { canSeeWaybillOrders } from "@/lib/iriss-pavadzimes-list";
import { isWaybillOnlyActor, requireIrissSectionApi, waybillOnlyForbidden, waybillPdfViewer } from "@/lib/staff-auth";
import { withWaybillPdfAccess } from "@/lib/iriss-waybill-pdf";
import { ensureWaybillRequestInDropbox } from "@/lib/iriss-waybill-dropbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { headers: { "Cache-Control": "private, no-store" } };

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const gate = await requireIrissSectionApi("pavadzimes");
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  try {
    const doc = await readWaybillRequestsDoc();
    const request = doc.requests.find((row) => row.id === id);
    // Partneris citu pieprasījumu "neredz" - tāda pati atbilde kā neesošam.
    if (!request || !waybillRequestVisibleTo(request, waybillPdfViewer(gate.actor))) {
      return NextResponse.json({ error: "Pieprasījums nav atrasts." }, { status: 404, ...NO_STORE });
    }
    const events = doc.events.filter((event) => event.requestId === id);
    return NextResponse.json(
      {
        ok: true,
        request: canSeeWaybillOrders(gate.actor) ? request : waybillRequestWithoutOrder(request),
        events,
        reply: withWaybillPdfAccess({ requests: [request], replies: [waybillAivarsReply(request, events)] }, waybillPdfViewer(gate.actor))
          .replies[0],
      },
      NO_STORE,
    );
  } catch (err) {
    console.error("[iriss-waybill] get_failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Neizdevās ielādēt pieprasījumu." }, { status: 500, ...NO_STORE });
  }
}

export async function POST(req: Request, ctx: Ctx) {
  const gate = await requireIrissSectionApi("pavadzimes");
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  type Body = { action?: string; replaceWaybillNo?: unknown; csddModel?: unknown; kavId?: unknown };
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Nederīgs pieprasījums." }, { status: 400, ...NO_STORE });
  }
  if (
    body.action !== "retry" &&
    body.action !== "cancel" &&
    body.action !== "dropbox" &&
    body.action !== "dismiss" &&
    body.action !== "choose_model" &&
    body.action !== "choose_address" &&
    body.action !== "replace"
  ) {
    return NextResponse.json({ error: "Nederīga darbība." }, { status: 400, ...NO_STORE });
  }
  const actor = gate.actor;
  const viewer = waybillPdfViewer(actor);
  if (body.action === "replace") {
    // «Pārrakstīt» = «Pārtraukt» aktīvo + tad jauna: partneris (tikai Pavadzīmes) - nekad; Nils/Toms/Ingus - arī cita pieprasījumu.
    if (isWaybillOnlyActor(actor)) return waybillOnlyForbidden();
    const waybillNo = typeof body.replaceWaybillNo === "string" ? body.replaceWaybillNo.trim().toUpperCase() : "";
    try {
      const result = await replaceBusyWaybillRequest({
        id,
        waybillNo,
        actorId: actor.kind === "admin" ? "env-admin" : actor.user.id,
        actorName: actor.kind === "admin" ? actor.name : actor.user.name,
      });
      if (!result.ok) {
        if (result.reason === "not_found") {
          return NextResponse.json({ error: "Pieprasījums nav atrasts." }, { status: 404, ...NO_STORE });
        }
        if (result.reason === "pending") {
          return NextResponse.json(
            { error: "Šim numuram jau ir pieprasījums, kas vēl tiek izrakstīts. Pagaidi vai atcel to.", pending: true, pendingId: result.pendingId },
            { status: 409, ...NO_STORE },
          );
        }
        return NextResponse.json(
          { error: "Numura stāvoklis ir mainījies. Atjauno sarakstu un mēģini vēlreiz." },
          { status: 409, ...NO_STORE },
        );
      }
      // 1. solis - «Pārtraukt» darbs (tā pati plūsma kā pogai «Pārtraukt»; nekad anulēšana). Jaunā pavadzīme
      // šim pieprasījumam rindā nonāk tikai pēc tam, kad «Pārtraukt» izdots (completeWaybillRequest).
      after(() => wakeAivars(result.stop.id));
      const doc = await readWaybillRequestsDoc();
      const auto = await waybillAutoContext(doc);
      const withOrders = canSeeWaybillOrders(actor);
      return NextResponse.json(
        {
          ok: true,
          request: withOrders ? result.request : waybillRequestWithoutOrder(result.request),
          reply: waybillAivarsReply(result.request, doc.events),
          ...withWaybillPdfAccess(
            waybillChatPayload(withOrders ? waybillDocForViewer(doc, viewer) : waybillDocWithoutOrders(waybillDocForViewer(doc, viewer)), Date.now(), auto),
            viewer,
          ),
          autoMode: auto.mode,
        },
        NO_STORE,
      );
    } catch (err) {
      console.error("[iriss-waybill] replace_failed", err instanceof Error ? err.message : err);
      return NextResponse.json({ error: "Neizdevās nosūtīt pieprasījumu." }, { status: 500, ...NO_STORE });
    }
  }
  if (viewer.waybillOnly) {
    // Partneris drīkst atcelt / atkārtot / paslēpt tikai savu pieprasījumu (sarakstā viņš redz tikai savus).
    try {
      const own = (await readWaybillRequestsDoc()).requests.find((row) => row.id === id);
      if (!own || !waybillRequestVisibleTo(own, viewer)) {
        return NextResponse.json({ error: "Pieprasījums nav atrasts." }, { status: 404, ...NO_STORE });
      }
    } catch (err) {
      console.error("[iriss-waybill] owner_check_failed", err instanceof Error ? err.message : err);
      return NextResponse.json({ error: "Neizdevās ielādēt pieprasījumu." }, { status: 500, ...NO_STORE });
    }
  }
  if (body.action === "dropbox") {
    // "Saglabāt Dropbox vēlreiz": tikai admins / darbinieks ar pilnu pavadzīmju piekļuvi (ne kolēģis).
    if (isWaybillOnlyActor(actor)) return waybillOnlyForbidden();
    try {
      const result = await ensureWaybillRequestInDropbox(id);
      if (!result) return NextResponse.json({ error: "Tikai izdotai pavadzīmei." }, { status: 409, ...NO_STORE });
      const doc = await readWaybillRequestsDoc();
      const auto = await waybillAutoContext(doc);
      const withOrders = canSeeWaybillOrders(actor);
      return NextResponse.json(
        {
          ok: result.ok,
          dropboxPath: result.ok ? result.path : "",
          error: result.ok ? "" : result.error,
          ...withWaybillPdfAccess(waybillChatPayload(withOrders ? doc : waybillDocWithoutOrders(doc), Date.now(), auto), viewer),
          autoMode: auto.mode,
        },
        { status: result.ok ? 200 : 502, ...NO_STORE },
      );
    } catch (err) {
      console.error("[iriss-waybill] dropbox_retry_failed", err instanceof Error ? err.message : err);
      return NextResponse.json({ error: "Neizdevās saglabāt Dropbox." }, { status: 500, ...NO_STORE });
    }
  }
  const actorId = actor.kind === "admin" ? "env-admin" : actor.user.id;
  const actorName = actor.kind === "admin" ? actor.name : actor.user.name;
  if (body.action === "dismiss") {
    // "Dzēst" (j22): tikai paslēpj vecu ierakstu šī lietotāja sarakstā. Rindu, PDF, Dropbox un Arhīvu neaiztiek;
        // derīgu izdotu vai darbā esošu pavadzīmi nepaslēpj (un nekad nepārtrauc CSDD).
    try {
      const doc = await readWaybillRequestsDoc();
      const request = doc.requests.find((row) => row.id === id);
      if (!request) return NextResponse.json({ error: "Pieprasījums nav atrasts." }, { status: 404, ...NO_STORE });
      if (!waybillRequestDismissable(request, doc.requests)) {
        return NextResponse.json(
          { error: "Dzēst var tikai vecu ierakstu. Derīga vai darbā esoša pavadzīme paliek sarakstā." },
          { status: 409, ...NO_STORE },
        );
      }
      const dismissedIds = await dismissWaybillRequestForActor(actorId, id);
      return NextResponse.json({ ok: true, dismissedIds }, NO_STORE);
    } catch (err) {
      console.error("[iriss-waybill] dismiss_failed", err instanceof Error ? err.message : err);
      return NextResponse.json({ error: "Neizdevās noņemt ierakstu." }, { status: 500, ...NO_STORE });
    }
  }
  if (body.action === "cancel") {
    // 07.11: jebkurā stāvoklī pirms Izdota (Gaida, automātika, Aivars); izdotas pavadzīmes nekad neaiztiek (409).
    try {
      const result = await cancelWaybillRequest({ id, actorId, actorName });
      if (!result.ok) {
        if (result.reason === "already_cancelled") {
          return NextResponse.json({ error: "Jau atcelts.", alreadyCancelled: true }, { status: 409, ...NO_STORE });
        }
        return result.reason === "not_found"
          ? NextResponse.json({ error: "Pieprasījums nav atrasts." }, { status: 404, ...NO_STORE })
          : NextResponse.json(
              { error: "Atcelt var tikai pieprasījumu, kas vēl nav izdots. Izdotu pavadzīmi pārtrauc ar «Pārtraukt»." },
              { status: 409, ...NO_STORE },
            );
      }
      const doc = await readWaybillRequestsDoc();
      const auto = await waybillAutoContext(doc);
      const withOrders = canSeeWaybillOrders(actor);
      return NextResponse.json(
        {
          ok: true,
          request: withOrders ? result.request : waybillRequestWithoutOrder(result.request),
          reply: waybillAivarsReply(result.request, doc.events),
          ...withWaybillPdfAccess(
            waybillChatPayload(withOrders ? waybillDocForViewer(doc, viewer) : waybillDocWithoutOrders(waybillDocForViewer(doc, viewer)), Date.now(), auto),
            viewer,
          ),
          autoMode: auto.mode,
        },
        NO_STORE,
      );
    } catch (err) {
      console.error("[iriss-waybill] cancel_failed", err instanceof Error ? err.message : err);
      return NextResponse.json({ error: "Neizdevās atcelt pieprasījumu." }, { status: 500, ...NO_STORE });
    }
  }
  try {
    const before = (await readWaybillRequestsDoc()).requests.find((row) => row.id === id);
    if (before?.status === "error" && before.handoffCheckCsdd) {
      return NextResponse.json({ error: WAYBILL_RETRY_CHECK_CSDD_TEXT }, { status: 409, ...NO_STORE });
    }
    // «Izvēlies modeli»: tas pats pieprasījums vēlreiz ar cilvēka izvēlēto CSDD modeli (kandidāts vai jebkurš no kataloga).
    let csddModel: CsddModelChoice | undefined;
    if (body.action === "choose_model") {
      const want = body.csddModel && typeof body.csddModel === "object" ? (body.csddModel as { makeId?: unknown; modelId?: unknown }) : {};
      csddModel =
        before?.modelQuestion?.candidates.find((c) => c.makeId === want.makeId && c.modelId === want.modelId) ??
        catalogModelChoice(await readCsddCatalog(), want) ??
        undefined;
      if (!csddModel) return NextResponse.json({ error: "Šāda modeļa CSDD sarakstā nav. Izvēlies vēlreiz." }, { status: 400, ...NO_STORE });
    }
    // «Kura iela?»: tikai worker atrastie CSDD koka mezgli.
    const addressId = body.action === "choose_address" ? String(body.kavId ?? "") : undefined;
    if (addressId !== undefined && !before?.addressQuestion?.candidates.some((c) => c.id === addressId)) {
      return NextResponse.json({ error: "Šādas ielas piedāvājumā nav. Atjauno lapu un izvēlies vēlreiz." }, { status: 409, ...NO_STORE });
    }
    const request = await retryWaybillRequest({ id, actorId, actorName, csddModel, addressId });
    if (request && csddModel) {
      const choice = csddModel;
      after(() => rememberCsddModel({ text: request.vehicle.brandModel, vin: request.vehicle.vin, choice }));
    }
    if (!request) return NextResponse.json({ error: "Šo pieprasījumu nevar atkārtot." }, { status: 409, ...NO_STORE });
    after(() => wakeAivars(request.id));
    const doc = await readWaybillRequestsDoc();
    const withOrders = canSeeWaybillOrders(actor);
    return NextResponse.json({
      ok: true,
      request: withOrders ? request : waybillRequestWithoutOrder(request),
      reply: waybillAivarsReply(request, doc.events),
      ...withWaybillPdfAccess(
        waybillChatPayload(withOrders ? waybillDocForViewer(doc, viewer) : waybillDocWithoutOrders(waybillDocForViewer(doc, viewer))),
        viewer,
      ),
    }, NO_STORE);
  } catch (err) {
    console.error("[iriss-waybill] retry_failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Neizdevās atkārtot pieprasījumu." }, { status: 500, ...NO_STORE });
  }
}
