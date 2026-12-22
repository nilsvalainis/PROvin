import { NextResponse, after } from "next/server";
import { wakeAivars } from "@/lib/iriss-aivars-wake";
import { autoWaybillReplaceEnabled, classifyWaybillForAuto, plateTakenByOtherRequest } from "@/lib/iriss-waybill-auto";
import { loadWaybillPlateOccupancy, waybillAutoContext } from "@/lib/iriss-waybill-auto-server";
import type { AutoparksCar } from "@/lib/iriss-autoparks";
import { emptyCsddCatalog, emptyCsddLearned, type CsddCatalog, type CsddLearned } from "@/lib/iriss-csdd-catalog";
import { readCsddCatalog, readCsddLearned } from "@/lib/iriss-csdd-catalog-store";
import { parseCreateWaybillInput, type CreateWaybillInput } from "@/lib/iriss-waybill-create";
import { applyWaybillSelection, withChosenBrandModel, type WaybillSelectionResult } from "@/lib/iriss-waybill-selection";
import {
  emptyWaybillRequestsDoc,
  waybillChatPayload,
  waybillDocForCreator,
  waybillDocForViewer,
  waybillDocWithoutOrders,
  waybillReplaceOffer,
  waybillRequestWithoutOrder,
  WaybillPendingSamePlateError,
  type WaybillRequest,
} from "@/lib/iriss-waybill-requests";
import { csddPlateSyncState, withCsddCheckInfo, type CsddPlateSyncState, type CsddPlatesDoc } from "@/lib/iriss-waybill-csdd-plates";
import { lastIrissCheckAt } from "@/lib/iriss-csdd-job";
import { openCsddAccount, ttrVpnStatus } from "@/lib/iriss-ttr-control";
import { noteWaybillPageSeen, readTtrControlDoc } from "@/lib/iriss-ttr-control-store";
import { createWaybillRequest, readWaybillRequestsDoc } from "@/lib/iriss-waybill-requests-store";
import { readDismissedWaybillIds } from "@/lib/iriss-waybill-dismissed-store";
import { displayDealerPlate, emptyWaybillPlateStates, type WaybillPlateState } from "@/lib/iriss-waybill-plates";
import { csddWithdrawnRequestNos, unionWithdrawnNos, withWaybillRequestStates } from "@/lib/iriss-waybill-live-plates";
import { listWaybillVehicleChips } from "@/lib/iriss-waybill-vehicles";
import { readAutoparksEffectiveCars } from "@/lib/iriss-autoparks-v2-store";
import { waybillTradeCarsWithSource, type WaybillCarsSource, type WaybillTradeCar } from "@/lib/iriss-waybill-trade-cars";
import { canSeeWaybillOrders } from "@/lib/iriss-pavadzimes-list";
import { isWaybillOnlyActor, requireIrissSectionApi, waybillPdfViewer } from "@/lib/staff-auth";
import { withWaybillPdfAccess } from "@/lib/iriss-waybill-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { headers: { "Cache-Control": "private, no-store" } };

/** Lapa atvērta -> worker aptauja ik 2 s. Šī instance atzīmē ne biežāk kā reizi 2 min (admin poll ik 3-5 s, Blob taupība). */
const PAGE_SEEN_NOTE_MS = 2 * 60 * 1000;
let pageSeenNotedAt = 0;

async function loadVehiclesSafe() {
  try {
    return await listWaybillVehicleChips();
  } catch (err) {
    console.error("[iriss-waybill] vehicles_failed", err instanceof Error ? err.message : err);
    return [];
  }
}

/** Telefona formas auto saraksts: tikai drošie lauki (bez cenām), arī lietotājam bez Autoparka tiesībām. */
async function loadTradeCarsSafe(): Promise<{ cars: WaybillTradeCar[]; source: WaybillCarsSource }> {
  try {
    return waybillTradeCarsWithSource(await readAutoparksEffectiveCars());
  } catch (err) {
    console.error("[iriss-waybill] trade_cars_failed", err instanceof Error ? err.message : err);
    return { cars: [], source: "registry" };
  }
}

/** Numuru stāvoklis: indekss + CSDD reģistrs (arī ar roku izrakstītās pavadzīmes). */
type PlateOccupancy = Awaited<ReturnType<typeof loadWaybillPlateOccupancy>>;

async function loadPlateOccupancySafe(): Promise<PlateOccupancy> {
  try {
    return await loadWaybillPlateOccupancy();
  } catch (err) {
    console.error("[iriss-waybill] plates_failed", err instanceof Error ? err.message : err);
    return { plates: emptyWaybillPlateStates(), withdrawnNos: new Set(), csdd: null };
  }
}

function livePlates(
  occupancy: PlateOccupancy,
  requests: Parameters<typeof withWaybillRequestStates>[1],
  nowMs = Date.now(),
): WaybillPlateState[] {
  // Izdots pieprasījums, ko CSDD jau atsaucis (Pārtraukt), bet PDF vēl nav indeksā - arī neaizņem numuru.
  const withdrawn = unionWithdrawnNos(occupancy.withdrawnNos, csddWithdrawnRequestNos(requests, occupancy.csdd));
  // 19.11: pie numura «Stāvoklis no CSDD pirms N min» (apļi saņem šos numurus arī no formas).
  return withCsddCheckInfo(withWaybillRequestStates(occupancy.plates, requests, nowMs, withdrawn), occupancy.csdd);
}

/** "Dzēst" paslēptie (tikai šim lietotājam); kļūda nav fatāla - tad vienkārši nekas nav paslēpts. */
async function loadDismissedSafe(actorId: string): Promise<string[]> {
  try {
    return await readDismissedWaybillIds(actorId);
  } catch (err) {
    console.error("[iriss-waybill] dismissed_failed", err instanceof Error ? err.message : err);
    return [];
  }
}

function busyFromPlates(plates: WaybillPlateState[]): (plate: string) => boolean {
  const busy = new Set(plates.filter((row) => row.busy).map((row) => row.plate as string));
  return (plate) => busy.has(displayDealerPlate(plate));
}

/**
 * «Pārrakstīt» piedāvājumu numuriem: cik svaigs ir CSDD numura nolasījums (vpn_down/stale -> UI brīdinājums).
 * VPN stāvokli lasa tikai tad, ja kāds piedāvājums ir (taupa Blob lasījumus ik 3-10 s atjaunošanā).
 */
async function plateSyncForOffers(
  requests: readonly WaybillRequest[],
  csdd: CsddPlatesDoc | null,
  viewer: { waybillOnly: boolean },
): Promise<{ plate: string; state: CsddPlateSyncState }[]> {
  const plates = [
    ...new Set(
      requests
        .filter((r) => waybillReplaceOffer(r, viewer))
        .map((r) => displayDealerPlate(r.vehicle.plate))
        .filter(Boolean),
    ),
  ];
  if (!plates.length) return [];
  let vpn: "up" | "down" | "unknown" = "unknown";
  try {
    vpn = ttrVpnStatus(await readTtrControlDoc()).vpn;
  } catch (err) {
    console.error("[iriss-waybill] vpn_status_failed", err instanceof Error ? err.message : err);
  }
  return plates.map((plate) => ({ plate, state: csddPlateSyncState(csdd, plate, vpn) }));
}

/** Kļūda -> tukšs: tad lapa konta apturēšanu nerāda, bet worker to tāpat ievēro. */
async function csddAlertsSafe() {
  try {
    return (await readTtrControlDoc()).csddAlerts;
  } catch (err) {
    console.error("[iriss-waybill] csdd_alerts_failed", err instanceof Error ? err.message : err);
    return [];
  }
}

function confirmBusy(body: unknown): boolean {
  return Boolean(body && typeof body === "object" && !Array.isArray(body) && (body as { confirmBusy?: unknown }).confirmBusy === true);
}

/** Pavadzīme, ko lietotājs apstiprināja pārtraukt (redzēja logā). Tukšs - vecs klients. */
function confirmedWaybillNo(body: unknown): string {
  const v = body && typeof body === "object" ? (body as { confirmWaybillNo?: unknown }).confirmWaybillNo : "";
  return typeof v === "string" ? v.trim().toUpperCase().slice(0, 12) : "";
}

function clientRequestIdOf(body: unknown): string {
  const v = body && typeof body === "object" ? (body as { clientRequestId?: unknown }).clientRequestId : "";
  return typeof v === "string" ? v : "";
}

/** Katalogs nav nolasāms -> tukšs: pieprasījums strādā kā bez kataloga, modeli pārbauda worker. */
async function loadCatalogSafe(): Promise<CsddCatalog> {
  try {
    return await readCsddCatalog();
  } catch (err) {
    console.error("[iriss-waybill] csdd_catalog_failed", err instanceof Error ? err.message : err);
    return emptyCsddCatalog();
  }
}

/** Reģistra nolasījumu (CSDD pieraksts šim VIN) lasa tikai tad, ja bez tā modelis nav drošs. */
async function selectFromCatalog(value: CreateWaybillInput, body: unknown, catalog: CsddCatalog): Promise<WaybillSelectionResult> {
  const learned = await readCsddLearned().catch((err): CsddLearned => {
    console.error("[iriss-waybill] csdd_learned_failed", err instanceof Error ? err.message : err);
    return emptyCsddLearned();
  });
  const first = applyWaybillSelection(value, body, { catalog, learned });
  if (first.ok || first.status !== 422 || !value.vin) return first;
  const cars = await readAutoparksEffectiveCars().catch((): AutoparksCar[] => []);
  const registryText = cars.find((c) => c.vin.trim().toUpperCase() === value.vin)?.registry?.makeModel ?? "";
  return registryText ? applyWaybillSelection(value, body, { catalog, learned, registryText }) : first;
}

export async function GET(req: Request) {
  const gate = await requireIrissSectionApi("pavadzimes");
  if (!gate.ok) return gate.response;
  // Auto sarakstu lasa tikai pēc pieprasījuma (?cars=1), nevis katrā 5 s atjaunošanā.
  const withCars = new URL(req.url).searchParams.get("cars") === "1";
  if (Date.now() - pageSeenNotedAt >= PAGE_SEEN_NOTE_MS) {
    pageSeenNotedAt = Date.now();
    after(() => noteWaybillPageSeen());
  }
  try {
    const [doc, vehicles, occupancy, tradeCars, dismissedIds] = await Promise.all([
      readWaybillRequestsDoc(),
      loadVehiclesSafe(),
      loadPlateOccupancySafe(),
      withCars ? loadTradeCarsSafe() : Promise.resolve(null),
      loadDismissedSafe(gate.actor.kind === "admin" ? "env-admin" : gate.actor.user.id),
    ]);
    // Tas pats stāvoklis, ko rāda apļi (j25): arī tikko izdotā pavadzīme, kuras vēl nav indeksā.
    const plates = livePlates(occupancy, doc.requests);
    const auto = await waybillAutoContext(doc, busyFromPlates(plates));
    const withOrders = canSeeWaybillOrders(gate.actor);
    // Partneris ("tikai Pavadzīmes") redz tikai savus pieprasījumus; numuru stāvoklis (plates) - no visiem.
    const visible = gate.actor.kind === "staff" && isWaybillOnlyActor(gate.actor) ? waybillDocForCreator(doc, gate.actor.user.id) : doc;
    const viewer = waybillPdfViewer(gate.actor);
    const csddPlates = occupancy.csdd?.plates ?? [];
    const stopped = openCsddAccount(await csddAlertsSafe(), csddPlates, "IRISS");
    const plateSync = await plateSyncForOffers(visible.requests, occupancy.csdd, viewer);
    return NextResponse.json(
      {
        ok: true,
        ...withWaybillPdfAccess(
          waybillChatPayload(withOrders ? visible : waybillDocWithoutOrders(visible), Date.now(), auto),
          waybillPdfViewer(gate.actor),
        ),
        autoMode: auto.mode,
        vehicles: withOrders ? vehicles : vehicles.map((v) => ({ ...v, orderId: "" })),
        plates,
        dismissedIds,
        // «Pārrakstīt» (pārtraukt aktīvo un izrakstīt jaunu): Nils, Toms, Ingus - jā; partneris - nē (serveris arī 403).
        canReplace: !viewer.waybillOnly,
        // ĪRISS konts CSDD: apturētam izrakstīt un pārbaudīt nevar.
        csddAccount: { stopped: Boolean(stopped), reason: stopped?.reason ?? "", at: stopped?.at ?? "" },
        csddLastCheckedAt: lastIrissCheckAt(csddPlates),
        plateSync,
        ...(tradeCars ? { tradeCars: tradeCars.cars, tradeCarsSource: tradeCars.source } : {}),
      },
      NO_STORE,
    );
  } catch (err) {
    console.error("[iriss-waybill] list_failed", err instanceof Error ? err.message : err);
    return NextResponse.json(
      {
        error: "Neizdevās ielādēt pavadzīmju rindu.",
        ok: false,
        ...waybillChatPayload(emptyWaybillRequestsDoc()),
        vehicles: [],
        plates: emptyWaybillPlateStates(),
      },
      { status: 500, ...NO_STORE },
    );
  }
}

export async function POST(req: Request) {
  const gate = await requireIrissSectionApi("pavadzimes");
  if (!gate.ok) return gate.response;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Nederīgs pieprasījums." }, { status: 400, ...NO_STORE });
  }
  const catalog = await loadCatalogSafe();
  const parsed = parseCreateWaybillInput(withChosenBrandModel(body, catalog));
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400, ...NO_STORE });
  }
  // Modelis, adrese un nodaļa jāzina, pirms pieprasījums vispār ir izveidots (un tātad pirms vecās pavadzīmes «Pārtraukt»).
  const selected = await selectFromCatalog(parsed.value, body, catalog);
  if (!selected.ok) {
    const { status, ...answer } = selected;
    return NextResponse.json(answer, { status, ...NO_STORE });
  }
  const payload = selected.value;
  try {
    const [base, docBefore] = await Promise.all([loadPlateOccupancySafe(), readWaybillRequestsDoc()]);
    const plates = livePlates(base, docBefore.requests);
    const plate = displayDealerPlate(payload.plate);
    const occupancy = plates.find((row) => row.plate === plate);
    const confirmedNo = confirmedWaybillNo(body);
    // Apstiprināts cits numurs, nekā tagad aizņem (piem. Nils tikmēr izrakstīja ar roku) - jautā vēlreiz ar aktuālo.
    const confirmedOther = Boolean(confirmedNo && occupancy?.current?.number && occupancy.current.number.toUpperCase() !== confirmedNo);
    if (occupancy?.busy && (!confirmBusy(body) || confirmedOther)) {
      return NextResponse.json(
        {
          error: "Numurs ir aizņemts.",
          busy: true,
          plate: occupancy.plate,
          current: occupancy.current,
        },
        { status: 409, ...NO_STORE },
      );
    }
    const actor = gate.actor;
    const createdBy = actor.kind === "admin" ? "env-admin" : actor.user.id;
    const createdByName = actor.kind === "admin" ? actor.name : actor.user.name;
    const request = await createWaybillRequest({
      createdBy,
      createdByName,
      payload,
      plateBusyAtCreate: Boolean(occupancy?.busy),
      // "Vai tiešām pārtraukt iepriekšējo un izveidot jaunu?" -> Jā: pārtraukt drīkst TIKAI šo (tobrīd redzamo) pavadzīmi.
      replaceWaybillNo: occupancy?.busy ? (occupancy.current?.number ?? "") : "",
      // 07.11: dubults klikšķis / atkārtots POST ar to pašu atslēgu atgriež to pašu pieprasījumu.
      clientRequestId: clientRequestIdOf(body),
    });
    const doc = await readWaybillRequestsDoc();
    const classified = classifyWaybillForAuto(request, {
      plateBusyNow: Boolean(occupancy?.busy),
      plateInOtherRequest: plateTakenByOtherRequest(doc.requests, request, Date.now(), Boolean(occupancy?.busy)),
      replaceEnabled: autoWaybillReplaceEnabled(),
    });
    const auto = await waybillAutoContext(doc, busyFromPlates(plates));
    // Standarta darbu ņem automātika tikai īstajā režīmā; testa režīmā vai nestandarta - uzreiz pamodina Aivaru.
    if (!(auto.mode === "live" && classified.standard)) after(() => wakeAivars(request.id));
    const withOrders = canSeeWaybillOrders(actor);
    const visibleDoc = waybillDocForViewer(doc, waybillPdfViewer(actor));
    return NextResponse.json(
      {
        ok: true,
        request: withOrders ? request : waybillRequestWithoutOrder(request),
        ...withWaybillPdfAccess(
          waybillChatPayload(withOrders ? visibleDoc : waybillDocWithoutOrders(visibleDoc), Date.now(), auto),
          waybillPdfViewer(actor),
        ),
        autoMode: auto.mode,
        plates: livePlates(base, doc.requests),
      },
      NO_STORE,
    );
  } catch (err) {
    if (err instanceof WaybillPendingSamePlateError) {
      const car = err.pending.vehicle.brandModel.trim();
      return NextResponse.json(
        {
          error: `Šim numuram jau ir pieprasījums, kas vēl tiek izrakstīts${car ? ` (${car})` : ""}. Pagaidi, kamēr tas pabeigts, vai atcel to un mēģini vēlreiz.`,
          pending: true,
          pendingId: err.pending.id,
        },
        { status: 409, ...NO_STORE },
      );
    }
    console.error("[iriss-waybill] create_failed", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "Neizdevās nosūtīt pavadzīmes pieprasījumu." },
      { status: 500, ...NO_STORE },
    );
  }
}
