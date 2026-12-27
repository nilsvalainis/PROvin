"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { IrissWaybillSavePdfButton } from "@/components/admin/IrissWaybillSavePdfButton";
import { waybillRepresentativeChoices } from "@/lib/iriss-waybill-create";
import { waybillGaugesFromPlates, type WaybillGauge } from "@/lib/iriss-waybill-gauges";
import {
  buildTodo,
  canTryLoginOnce,
  csddCheckedAfter,
  defaultIosPlate,
  MANUAL_ONLY_PLATE,
  clampHours,
  jobSteps,
  longLeft,
  waitText,
  plateBlockedByUnknown,
  plateRings,
  requestOutcome,
  untilText,
  type PlateRing,
  type TodoItem,
} from "@/lib/iriss-waybill-ios";
import { waybillMobileRequestRows, type WaybillMobileCar, type WaybillMobileRequestRow } from "@/lib/iriss-waybill-mobile-form";
import { waybillPdfDownloadHref, waybillDropboxFileName } from "@/lib/iriss-waybill-pdf";
import { displayDealerPlate, IRISS_DEALER_PLATES, loadingWaybillPlateStates } from "@/lib/iriss-waybill-plates";
import { waybillReplaceButtonText, waybillRequestCancellable, WAYBILL_PLATE_STATUS_STALE_TEXT, type WaybillRequest } from "@/lib/iriss-waybill-requests";
import { waybillStopConfirmText } from "@/lib/iriss-waybill-stop";
import type { IrissPavadzimeListRow } from "@/lib/iriss-pavadzimes-types";
import { fetchCatalogBase, pushRecent, type CatalogBase, type ModelChoice, type Opt } from "./catalog";
import { buildIosPayload, formHasAuto, formShowsRoute, formTradeAct, newIosForm, type IosForm } from "./formState";
import { AddrView, BrandView, CarsView, ChooseModelView, carSub, ModelsView, OfficesView, RepsView, type ModelPick } from "./pickers";
import { PapersBody, useWaybillPapers } from "./WaybillIosPapers";
import { WaybillIosHome } from "./WaybillIosHome";
import { WaybillIosManual } from "./WaybillIosManual";
import { useWaybillDesk, type SubmitBody } from "./useWaybillDesk";
import { AlertBox, Btn, cx, Gh, Grp, Nav, Ring, Row, SheetLayer, Toast, styles as s } from "./ui";

type V =
  | { v: "form" }
  | { v: "cars" }
  | { v: "models"; reqId?: string }
  | { v: "brand"; make: Opt; reqId?: string }
  | { v: "addr" }
  | { v: "reps" }
  | { v: "deps" }
  | { v: "detail"; plate: string }
  | { v: "job"; id: string }
  | { v: "choose"; make: Opt | null; candidates: ModelChoice[] }
  | { v: "manual" }
  | { v: "papers" };

type AlertState =
  | { k: "busy"; plate: string; no: string; text: string }
  | { k: "stop"; id: string; no: string; plate: string }
  | { k: "dismiss"; id: string }
  | { k: "cancel"; id: string; text: string }
  | { k: "replace"; id: string; no: string; stale: boolean }
  | { k: "try1" };

export type DeskProps = {
  rows: IrissPavadzimeListRow[];
  isAdmin: boolean;
  /** «Atkārtot» no arhīva / ?extend=: atver jauno pavadzīmi ar šo auto un numuru. */
  draft: { nonce: number; brandModel: string; vin: string; plate: string } | null;
  onDraftConsumed: () => void;
  archiveCount: number;
  syncing: boolean;
  sarunaUnread: number;
  onSaruna: () => void;
  onCalendar: () => void;
  onArchive: () => void;
  onOpenPdf: (href: string, title: string, fileName?: string) => void;
  /** Pēc veiksmīgas darbības pārlādē arhīva sarakstu. */
  onRowsChanged: () => void;
  pdfOpen: boolean;
  extra?: ReactNode;
};

const pdfHrefForRow = (id: string) => `/api/admin/iriss-pavadzimes/${encodeURIComponent(id)}/pdf`;

function formFromRequest(r: WaybillRequest, cars: ReturnType<typeof useWaybillDesk>["tradeCars"]): IosForm {
  const plate = displayDealerPlate(r.vehicle.plate) || IRISS_DEALER_PLATES[0];
  const hours = r.validHours ?? 48;
  const known = cars?.find((c) => (r.vehicle.vin && c.vin === r.vehicle.vin) || c.brandModel === r.vehicle.brandModel);
  // Izvēlētā adrese paliek formā, lai atkārtojot tā nemanot nekļūst par noklusējumu (Tukums).
  const route = r.address
    ? { addr: { ...r.address, text: r.routeFrom }, officeId: r.office?.id ?? null, officeName: r.office?.name ?? "" }
    : {};
  const f = { ...newIosForm(plate, { hours }), ...route };
  if (r.tradeAct && known) {
    return { ...f, car: { id: known.id, brandModel: known.brandModel, vin: known.vin, accepted: known.accepted, owner: known.owner }, rep: r.representative };
  }
  if (known && !r.csddModel) return { ...f, car: { id: known.id, brandModel: known.brandModel, vin: known.vin, accepted: known.accepted, owner: known.owner } };
  return { ...f, src: "other", model: { text: r.vehicle.brandModel, makeId: r.csddModel?.makeId, modelId: r.csddModel?.modelId } };
}

export function WaybillIosDesk(props: DeskProps) {
  const desk = useWaybillDesk();
  const { papers, setPapers } = useWaybillPapers();
  const [stack, setStack] = useState<V[]>([]);
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [alertBusy, setAlertBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [form, setForm] = useState<IosForm>(() => newIosForm(IRISS_DEALER_PLATES[0]));
  const [formError, setFormError] = useState("");
  const [base, setBase] = useState<CatalogBase | null>(null);
  const [checkNote, setCheckNote] = useState("");
  const pending = useRef<{ body: SubmitBody; opts: { confirmBusy?: boolean; confirmWaybillNo?: string } } | null>(null);
  const toastT = useRef<number | undefined>(undefined);
  const watched = useRef<{ id: string; seen: string } | null>(null);
  const top = stack[stack.length - 1];
  const nowMs = desk.nowMs;
  const isLoading = desk.state === "loading";

  const say = useCallback((t: string) => {
    setToast(t);
    window.clearTimeout(toastT.current);
    toastT.current = window.setTimeout(() => setToast(""), 3200);
  }, []);

  const ensureBase = useCallback(() => {
    if (!base) void fetchCatalogBase().then((b) => b && setBase(b));
  }, [base]);

  const gauges: WaybillGauge[] = useMemo(
    () => waybillGaugesFromPlates(isLoading ? loadingWaybillPlateStates() : desk.plates, props.rows, new Date(nowMs)),
    [desk.plates, props.rows, nowMs, isLoading],
  );
  const rings = useMemo(() => plateRings(gauges, nowMs), [gauges, nowMs]);
  // Konta problēmu rāda viens dežūras ieraksts (ar savu «Mēģināt vienu reizi»).
  const dutyKonts = desk.duty.some((d) => d.code.startsWith("konts_"));
  const openJobId = top?.v === "job" ? top.id : null;
  const todo = useMemo(
    () =>
      buildTodo({ rings, requests: desk.requests, plates: desk.plates, papers, suspended: desk.suspended && !dutyKonts, isAdmin: props.isAdmin, nowMs, hiddenIds: desk.dismissedIds, openJobId }),
    [rings, desk.requests, desk.plates, papers, desk.suspended, dutyKonts, props.isAdmin, nowMs, desk.dismissedIds, openJobId],
  );
  const requestRows = useMemo(
    () =>
      waybillMobileRequestRows(desk.requests, desk.replies, 4, { nowMs, dismissed: desk.dismissedIds, plates: desk.plates, canReplace: desk.canReplace, plateSync: desk.plateSync }),
    [desk.requests, desk.replies, desk.dismissedIds, desk.plates, desk.canReplace, desk.plateSync, nowMs],
  );

  const push = (v: V) => setStack((st) => [...st, v]);
  const pop = () => setStack((st) => st.slice(0, -1));
  const closeAll = () => setStack([]);
  const toForm = () => setStack((st) => {
    const i = st.map((x) => x.v).lastIndexOf("form");
    return i >= 0 ? st.slice(0, i + 1) : st;
  });
  const openForm = (f: IosForm) => {
    setForm(f);
    setFormError("");
    ensureBase();
    desk.ensureCars();
    setStack([{ v: "form" }]);
  };
  const defaultHours = base?.defaults.validHours ?? 48;
  const newFor = (plate?: string, car?: WaybillMobileCar | null) => {
    return newIosForm(plate ?? defaultIosPlate(rings, (p) => plateBlocked(p) !== null), { car, hours: defaultHours });
  };
  const plateBlocked = (plate: string) => plateBlockedByUnknown(plate, desk.requests, desk.plates, nowMs);

  // «Atkārtot» no arhīva vai ?extend=: forma ar to pašu auto un numuru.
  useEffect(() => {
    const d = props.draft;
    if (!d) return;
    const known = desk.tradeCars?.find((c) => d.vin && c.vin === d.vin);
    const plate = displayDealerPlate(d.plate) || undefined;
    const car: WaybillMobileCar | null = d.brandModel ? { id: known?.id ?? "", brandModel: d.brandModel, vin: d.vin, accepted: known?.accepted === true, owner: known?.owner } : null;
    openForm(newFor(plate, car));
    props.onDraftConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.draft]);

  // Kad nospiests fons / Escape un nav jautājuma: darba lapu paslēpj (darbs turpinās), pārējās aizver.
  const onSheetClose = useCallback(() => {
    if (alert) return setAlert(null);
    setStack((st) => (st.length > 1 && st[st.length - 1].v !== "job" ? st.slice(0, -1) : []));
  }, [alert]);

  // Fonā pabeigts darbs: īss paziņojums, ja darba lapa nav atvērta.
  useEffect(() => {
    const w = watched.current;
    if (!w) return;
    const r = desk.requests.find((x) => x.id === w.id);
    if (!r) return;
    const key = `${r.status}:${r.waybillNo}`;
    if (key === w.seen) return;
    w.seen = key;
    if (top?.v === "job" && top.id === w.id) return;
    if (r.status === "issued") {
      say(r.kind === "stop" ? `Pavadzīme ${r.stopWaybillNo || ""} ir pārtraukta`.replace("  ", " ") : `Pavadzīme ${r.waybillNo} ir gatava`);
      props.onRowsChanged();
      watched.current = null;
    } else if (r.status === "error") watched.current = null;
  }, [desk.requests, top, say, props]);

  const watch = (id: string) => {
    const r = desk.requests.find((x) => x.id === id);
    watched.current = { id, seen: r ? `${r.status}:${r.waybillNo}` : "" };
  };

  /* ---- iesniegšana ---- */
  async function issue(body: SubmitBody, opts: { confirmBusy?: boolean; confirmWaybillNo?: string } = {}) {
    pending.current = { body, opts };
    setFormError("");
    const res = await desk.submit(body, opts);
    if (res.kind === "skipped") return;
    if (res.kind === "ok") {
      pending.current = null;
      const id = res.request?.id ?? desk.requests.find((r) => displayDealerPlate(r.vehicle.plate) === body.plate && r.status !== "cancelled")?.id;
      setAlert(null);
      if (id) {
        watch(id);
        setStack([{ v: "job", id }]);
      } else setStack([]);
      void desk.load();
      return;
    }
    setAlert(null);
    if (res.kind === "busy") {
      const cur = res.current;
      setAlert({ k: "busy", plate: res.plate, no: cur?.number ?? "", text: busyText(res.plate, cur?.number, cur?.brandModel, cur?.validUntil) });
      return;
    }
    if (res.kind === "needsModel") {
      push({ v: "choose", make: res.make, candidates: res.candidates });
      return;
    }
    setFormError(res.error);
  }

  function busyText(plate: string, no?: string, car?: string, until?: string): string {
    const left = until ? `vēl ${longLeft(until, nowMs)}` : "";
    const bits = [car, left].filter(Boolean).join(", ");
    return `${plate} jau ir derīga pavadzīme${no ? ` ${no}` : ""}${bits ? ` (${bits})` : ""}. Pārtraukt to un izrakstīt jaunu?`;
  }

  function go() {
    if (desk.busy) return;
    const built = buildIosPayload(form, { csddOfficeId: base?.defaults.csddOfficeId ?? "24" });
    if (!built.ok) return setFormError(built.error);
    setFormError("");
    const ring = rings.find((r) => r.plate === form.plate);
    if (ring?.state === "busy") {
      pending.current = { body: built.body, opts: {} };
      setAlert({ k: "busy", plate: form.plate, no: ring.gauge.number, text: busyText(form.plate, ring.gauge.number, ring.gauge.brandModel, ring.gauge.validUntil) });
      return;
    }
    void issue(built.body);
  }

  /* ---- sākuma darbības ---- */
  function onRing(plate: string) {
    const ring = rings.find((r) => r.plate === plate);
    if (!ring) return;
    if (ring.state === "busy") return setStack([{ v: "detail", plate }]);
    if (ring.state === "issuing") {
      const r = desk.requests.find((x) => displayDealerPlate(x.vehicle.plate) === plate && (x.status === "queued" || x.status === "in_progress"));
      if (r) return setStack([{ v: "job", id: r.id }]);
    }
    if (desk.suspended) return say("CSDD konts ir apturēts. Izrakstīt pašlaik nevar.");
    openForm(newFor(plate));
  }

  async function runCheck(thenOpen?: string) {
    setCheckNote("");
    const r = await desk.check();
    if (r.ok) {
      const t = new Date();
      setCheckNote(`Pārbaudīts plkst. ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}.`);
    } else if (r.error) say(r.error);
    if (thenOpen) setStack([{ v: "job", id: thenOpen }]);
  }

  function onTodo(t: TodoItem) {
    if (t.kind === "suspended") return setAlert({ k: "try1" });
    if (t.kind === "unknown") return setStack([{ v: "job", id: t.requestId }]);
    if (t.kind === "choose" || t.kind === "failed") return setStack([{ v: "job", id: t.requestId }]);
    if (t.kind === "stopped") return openForm(newFor(t.plate));
    if (t.kind === "expiring") {
      const g = gauges.find((x) => x.plate === t.plate);
      return openForm(newFor(t.plate, carFromGauge(g)));
    }
    if (t.kind === "paper") return setStack([{ v: "papers" }]);
  }

  function carFromGauge(g?: WaybillGauge): WaybillMobileCar | null {
    if (!g?.brandModel) return null;
    const row = props.rows.find((r) => r.id === g.id);
    const vin = row?.vin ?? "";
    const known = desk.tradeCars?.find((c) => (vin && c.vin === vin) || c.brandModel === g.brandModel);
    return { id: known?.id ?? "", brandModel: g.brandModel, vin, accepted: known?.accepted === true, owner: known?.owner };
  }

  async function doStop(id: string, plate: string) {
    setAlertBusy(true);
    try {
      const res = await fetch(`/api/admin/iriss-pavadzimes/${encodeURIComponent(id)}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop" }),
      });
      const j = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      setAlert(null);
      if (!res.ok || !j?.ok) return say(typeof j?.error === "string" ? j.error : "Neizdevās pārtraukt.");
      await desk.load();
      const stopReq = [...desk.requests].reverse().find((r) => r.kind === "stop" && displayDealerPlate(r.vehicle.plate) === plate);
      void desk.load().then(() => undefined);
      if (stopReq) {
        watch(stopReq.id);
        setStack([{ v: "job", id: stopReq.id }]);
      } else say("Pārtraukšana nosūtīta");
    } catch {
      setAlert(null);
      say("Neizdevās pārtraukt.");
    } finally {
      setAlertBusy(false);
    }
  }

  async function act(fn: () => Promise<{ ok: boolean; error?: string }>, okText?: string) {
    setAlertBusy(true);
    const r = await fn();
    setAlertBusy(false);
    setAlert(null);
    if (!r.ok) say(r.error || "Neizdevās.");
    else if (okText) say(okText);
  }

  function onAlertYes() {
    if (!alert || alertBusy) return;
    if (alert.k === "busy") {
      const p = pending.current;
      setAlert(null);
      if (p) void issue(p.body, { confirmBusy: true, confirmWaybillNo: alert.no });
      return;
    }
    if (alert.k === "stop") return void doStop(alert.id, alert.plate);
    if (alert.k === "dismiss") return void act(() => desk.dismiss(alert.id), "Noņemts no saraksta");
    if (alert.k === "cancel") return void act(() => desk.cancel(alert.id));
    if (alert.k === "replace") return void act(() => desk.replace(alert.id, alert.no));
    if (alert.k === "try1") return void act(() => desk.tryLogin());
  }

  const alertView = (() => {
    if (!alert) return null;
    const common = { onYes: onAlertYes, onNo: () => setAlert(null), busy: alertBusy };
    switch (alert.k) {
      case "busy":
        return <AlertBox title="Numurzīme ir aizņemta" text={alert.text} yes="Pārtraukt un izrakstīt" {...common} />;
      case "stop":
        return <AlertBox title={waybillStopConfirmText(alert.no, alert.plate)} text={`Ar ${alert.plate} nedrīkstēs braukt, kamēr nebūs izrakstīta jauna pavadzīme.`} yes="Pārtraukt pavadzīmi" {...common} />;
      case "dismiss":
        return <AlertBox title="Noņemt no saraksta?" text="Ieraksts pazudīs tikai no šī saraksta. Pavadzīme, PDF un Arhīvs paliek nemainīti." yes="Noņemt" {...common} />;
      case "cancel":
        return <AlertBox title="Atcelt pieprasījumu?" text={alert.text} yes="Atcelt pieprasījumu" {...common} />;
      case "replace":
        return (
          <AlertBox
            title="Pārtraukt un izrakstīt jaunu?"
            text={`Vispirms CSDD «Pārtraukt» tikai ${alert.no}, pēc tam jaunā.${alert.stale ? ` ${WAYBILL_PLATE_STATUS_STALE_TEXT}.` : ""}`}
            yes="Pārtraukt un izrakstīt"
            {...common}
          />
        );
      case "try1":
        return <AlertBox title="Mēģināt pieslēgties CSDD?" text="Sistēma mēģinās tikai vienu reizi. Ja neizdosies, CSDD var bloķēt kontu." yes="Mēģināt vienu reizi" {...common} />;
    }
  })();

  // Fokuss uz lapas virsrakstu, kad mainās skats.
  const viewKey = stack.map((x) => x.v + ("id" in x ? x.id : "")).join(">");
  useEffect(() => {
    if (!viewKey) return;
    const h = document.querySelector<HTMLElement>("[data-wbios-layer] [data-sheet-title]");
    try {
      h?.focus({ preventScroll: true });
    } catch {
      /* fokuss nav kritisks */
    }
  }, [viewKey]);

  const sheetBody = (() => {
    if (!top) return null;
    const repNames = waybillRepresentativeChoices({ owner: form.car?.owner, plate: form.plate });
    switch (top.v) {
      case "form":
        return (
          <FormView
            form={form}
            setForm={(p) => setForm((f) => ({ ...f, ...p }))}
            rings={rings}
            base={base}
            cars={desk.tradeCars}
            error={formError}
            busy={desk.busy}
            suspended={desk.suspended}
            blocked={plateBlocked(form.plate)}
            onClose={closeAll}
            onGo={go}
            onPush={(v) => push(v)}
            checking={desk.checking}
            cooldownLeft={desk.cooldownLeft}
            onCheck={() => void runCheck()}
          />
        );
      case "cars":
        return (
          <CarsView
            cars={desk.tradeCars}
            isB192={form.plate === "B192-7"}
            fromAutoparks={desk.tradeCarsFromAutoparks}
            onBack={pop}
            onOther={() => {
              setForm((f) => ({ ...f, src: "other", car: null }));
              toForm();
            }}
            onPick={(car) => {
              setForm((f) => ({ ...f, car, rep: "", repId: "" }));
              toForm();
            }}
          />
        );
      case "models":
        return (
          <ModelsView
            base={base}
            onBack={pop}
            onBrand={(make) => push({ v: "brand", make, reqId: top.reqId })}
            onPick={(m) => pickModel(m, top.reqId)}
          />
        );
      case "brand":
        return <BrandView make={top.make} onBack={pop} onPick={(m) => pickModel(m, top.reqId)} />;
      case "addr":
        return (
          <AddrView
            base={base}
            current={form.addr}
            onBack={pop}
            onPick={(a) => {
              setForm((f) => ({ ...f, addr: a.text === "" ? null : a }));
              toForm();
            }}
          />
        );
      case "reps":
        return (
          <RepsView
            names={repNames}
            catalogReps={base?.representatives ?? []}
            rep={form.rep}
            repId={form.repId}
            tradeAct={formTradeAct(form)}
            onBack={pop}
            onPick={(rep, repId) => {
              setForm((f) => ({ ...f, rep, repId }));
              toForm();
            }}
          />
        );
      case "deps":
        return (
          <OfficesView
            offices={base?.offices ?? []}
            officeId={form.officeId ?? base?.defaults.csddOfficeId ?? null}
            onBack={pop}
            onPick={(o) => {
              setForm((f) => ({ ...f, officeId: o ? o.id : "", officeName: o ? o.name : "" }));
              toForm();
            }}
          />
        );
      case "choose":
        return (
          <ChooseModelView
            make={top.make}
            candidates={top.candidates}
            busy={desk.busy}
            onBack={pop}
            onPick={(c) => {
              const p = pending.current;
              if (!p) return pop();
              const next: IosForm = { ...form, model: { text: `${c.make} ${c.model}`, makeId: c.makeId, modelId: c.modelId } };
              setForm(next);
              void issue({ ...p.body, csddModel: { makeId: c.makeId, modelId: c.modelId } }, p.opts);
            }}
            onBrowse={() => (top.make ? push({ v: "brand", make: top.make }) : push({ v: "models" }))}
          />
        );
      case "detail":
        return <DetailView ring={rings.find((r) => r.plate === top.plate)} nowMs={nowMs} rows={props.rows} requests={desk.requests} suspended={desk.suspended} onClose={closeAll} onPdf={props.onOpenPdf} onAskStop={(g) => setAlert({ k: "stop", id: g.id, no: g.number, plate: g.plate })} onFresh={(g) => openForm(newFor(g.plate, carFromGauge(g)))} />;
      case "job": {
        const r = desk.requests.find((x) => x.id === top.id);
        return (
          <JobView
            r={r}
            desk={desk}
            nowMs={nowMs}
            loaded={desk.state === "ready"}
            onClose={closeAll}
            onPdf={props.onOpenPdf}
            onAsk={setAlert}
            onCheck={() => void runCheck()}
            onRetryForm={() => r && openForm(formFromRequest(r, desk.tradeCars))}
            onChooseModel={async (c) => {
              if (!r) return;
              const res = await desk.chooseModel(r.id, c);
              if (!res.ok) say(res.error || "Neizdevās.");
            }}
            onChooseAddress={async (kavId) => {
              if (!r) return;
              const res = await desk.chooseAddress(r.id, kavId);
              if (!res.ok) say(res.error || "Neizdevās.");
            }}
            onBrowseModels={() => r && push({ v: "models", reqId: r.id })}
            onBrowseMake={(make) => r && push({ v: "brand", make, reqId: r.id })}
          />
        );
      }
      case "manual":
        return <WaybillIosManual rings={rings} onClose={closeAll} onDone={(msg) => { closeAll(); say(msg); void desk.load(); props.onRowsChanged(); }} />;
      case "papers":
        return (
          <>
            <Nav title="OCTA un apliecības" left="Aizvērt" onLeft={closeAll} />
            <div className={`${s.scroll} ${s.scrollPad}`}>
              <PapersBody papers={papers} onSaved={setPapers} />
            </div>
          </>
        );
    }
  })();

  function pickModel(m: ModelPick, reqId?: string) {
    if (reqId) {
      if (m.makeId && m.modelId) {
        void desk.chooseModel(reqId, { makeId: m.makeId, modelId: m.modelId }).then((r) => (r.ok ? setStack([{ v: "job", id: reqId }]) : say(r.error || "Neizdevās.")));
      }
      return;
    }
    pushRecent("models", m.text);
    setForm((f) => ({ ...f, model: m }));
    // Pēc 422 «jāizvēlas modelis»: izvēle un uzreiz izraksta.
    if (top?.v === "models" || top?.v === "brand") {
      const p = pending.current;
      const hasChoose = stack.some((x) => x.v === "choose");
      if (hasChoose && p && m.makeId && m.modelId) {
        void issue({ ...p.body, brandModel: m.text, csddModel: { makeId: m.makeId, modelId: m.modelId } }, p.opts);
        return;
      }
    }
    setStack((st) => {
      const i = st.map((x) => x.v).lastIndexOf("form");
      return i >= 0 ? st.slice(0, i + 1) : st;
    });
  }

  return (
    <>
      <WaybillIosHome
        state={desk.state}
        loadError={desk.loadError}
        offline={desk.offline}
        rings={rings}
        todo={todo}
        suspended={desk.suspended}
        isAdmin={props.isAdmin}
        checking={desk.checking}
        cooldownLeft={desk.cooldownLeft}
        lastCheckedIso={desk.lastCheckedIso}
        checkNote={checkNote}
        requestRows={requestRows}
        archiveCount={props.archiveCount}
        syncing={props.syncing}
        sarunaUnread={props.sarunaUnread}
        onSaruna={props.onSaruna}
        onRing={onRing}
        onNew={() => openForm(newFor())}
        onCheck={() => void runCheck()}
        onManual={() => setStack([{ v: "manual" }])}
        onTodo={onTodo}
        onRequest={(id) => setStack([{ v: "job", id }])}
        onCalendar={props.onCalendar}
        onArchive={props.onArchive}
        onPapers={() => setStack([{ v: "papers" }])}
        onRetryLoad={() => void desk.load(true)}
        duty={desk.duty}
        canTryOnce={canTryLoginOnce({ isAdmin: props.isAdmin, suspended: true })}
        onAck={(key) => void desk.ackDuty(key).then((r) => !r.ok && say(r.error || "Neizdevās."))}
        cancellable={(id) => {
          const r = desk.requests.find((x) => x.id === id);
          return Boolean(r) && waybillRequestCancellable(r!);
        }}
        onDutyCancel={(id) => setAlert({ k: "cancel", id, text: "Pieprasījums tiks atcelts. Pavadzīme netiks izrakstīta." })}
        onTryOnce={() => setAlert({ k: "try1" })}
        extra={props.extra}
      />
      {top ? (
        <SheetLayer full={isFullView(top.v)} onClose={onSheetClose} locked={Boolean(alert) || props.pdfOpen}>
          {sheetBody}
          {alertView}
        </SheetLayer>
      ) : null}
      {toast ? <Toast text={toast} /> : null}
    </>
  );
}

const isFullView = (v: V["v"]) => v === "cars" || v === "models" || v === "brand" || v === "addr";

/* ================= forma ================= */

function FormView({
  form,
  setForm,
  rings,
  base,
  cars,
  error,
  busy,
  suspended,
  blocked,
  onClose,
  onGo,
  onPush,
  checking,
  cooldownLeft,
  onCheck,
}: {
  form: IosForm;
  setForm: (p: Partial<IosForm>) => void;
  rings: PlateRing[];
  base: CatalogBase | null;
  cars: ReturnType<typeof useWaybillDesk>["tradeCars"];
  error: string;
  busy: boolean;
  suspended: boolean;
  blocked: WaybillRequest | null;
  onClose: () => void;
  onGo: () => void;
  onPush: (v: V) => void;
  checking: boolean;
  cooldownLeft: number;
  onCheck: () => void;
}) {
  const nowish = Date.now();
  const topCars = (cars ?? []).filter((c) => (form.plate === "B192-7" ? c.owner === "DZA" : true)).slice(0, 3);
  const route = formShowsRoute(form);
  const act = formTradeAct(form);
  const hasAuto = formHasAuto(form);
  const ok = hasAuto && !suspended && !blocked;
  const label = suspended ? "CSDD konts ir apturēts" : blocked ? "Vispirms pārbaudi CSDD" : hasAuto ? "Izrakstīt" : "Izvēlies auto";
  const recentModels = typeof window !== "undefined" ? readRecentModels() : [];
  const repShown = act ? form.rep || waybillRepresentativeChoices({ owner: form.car?.owner, plate: form.plate })[0] || "" : form.rep || (base?.representatives.find((r) => r.id === form.repId)?.name ?? "Numura firmas");
  const officeName = form.officeId === "" ? "Nav iekļauta" : (form.officeName || base?.offices.find((o) => o.id === (form.officeId ?? base.defaults.csddOfficeId))?.name || "Tukums");
  return (
    <>
      <Nav title="Jauna pavadzīme" left="Atcelt" onLeft={onClose} />
      <div className={s.scroll}>
        <Gh>Numurzīme</Gh>
        <div className={cx(s.seg, s.segLo)} role="group" aria-label="Numurzīme">
          {rings.map((r) => (
            <button key={r.plate} type="button" id={`p${r.plate}`} className={form.plate === r.plate ? s.on : ""} aria-pressed={form.plate === r.plate} onClick={() => setForm({ plate: r.plate, ...(r.plate === "B192-7" && form.car?.owner !== "DZA" ? { car: null } : {}) })}>
              {r.plate}
              <small>{r.state === "busy" ? `vēl ${r.center}` : r.state === "issuing" ? "izraksta" : r.plate === MANUAL_ONLY_PLATE ? "ar roku" : "brīva"}</small>
            </button>
          ))}
        </div>

        <Gh>Auto</Gh>
        <div className={s.seg} role="group" aria-label="Auto">
          <button type="button" id="sl" className={form.src === "list" ? s.on : ""} aria-pressed={form.src === "list"} onClick={() => setForm({ src: "list" })}>
            No saraksta
          </button>
          <button type="button" id="so" className={form.src === "other" ? s.on : ""} aria-pressed={form.src === "other"} onClick={() => setForm({ src: "other" })}>
            Cits auto
          </button>
        </div>

        {form.src === "list" ? (
          <>
            {form.car ? (
              <Grp>
                <Row id="cc" tt={form.car.brandModel || form.car.vin} sb={form.car.vin || undefined} end="Mainīt" onClick={() => setForm({ car: null, rep: "", repId: "" })} />
              </Grp>
            ) : (
              <Grp>
                {topCars.map((c) => (
                  <Row key={c.id || c.vin} tt={c.brandModel} sb={carSub(c)} onClick={() => setForm({ car: { id: c.id, brandModel: c.brandModel, vin: c.vin, accepted: c.accepted, owner: c.owner }, rep: "", repId: "" })} />
                ))}
                {cars === null ? <Row tt="Ielādē auto sarakstu..." /> : null}
                <Row tt={cars && cars.length ? `Meklēt visos ${cars.length} auto` : "Meklēt auto"} act chv onClick={() => onPush({ v: "cars" })} />
              </Grp>
            )}
            {act ? <Grp><Row tt="Pārstāvis" val={repShown} chv onClick={() => onPush({ v: "reps" })} /></Grp> : null}
          </>
        ) : (
          <>
            {form.model ? (
              <Grp>
                <Row id="cc" tt={form.model.text} end="Mainīt" onClick={() => setForm({ model: null })} />
              </Grp>
            ) : (
              <Grp>
                {recentModels.slice(0, 3).map((m) => (
                  <Row key={m} tt={m} onClick={() => setForm({ model: { text: m } })} />
                ))}
                <Row tt="Meklēt marku un modeli" act chv onClick={() => onPush({ v: "models" })} />
              </Grp>
            )}
          </>
        )}
        {route && (form.src === "other" || (form.car && !act)) ? (
          <Grp>
            <Row tt="Sākuma adrese" val={form.addr?.text ?? "Rīgas iela 75, Tukums"} chv onClick={() => onPush({ v: "addr" })} />
            <Row tt="CSDD nodaļa" val={officeName} chv onClick={() => onPush({ v: "deps" })} />
            {base?.representatives.length && form.plate !== "B192-7" ? <Row tt="Pārstāvis" val={repShown} chv onClick={() => onPush({ v: "reps" })} /> : null}
          </Grp>
        ) : null}

        <Gh>Derīgums</Gh>
        <Grp>
          <div className={s.vseg}>
            <div className={s.seg} role="group" aria-label="Derīgums">
              {[1, 12, 24, 48].map((n) => (
                <button key={n} type="button" id={`h${n}`} className={form.hours === n ? s.on : ""} aria-pressed={form.hours === n} onClick={() => setForm({ hours: n })}>
                  {n} h
                </button>
              ))}
            </div>
          </div>
          <div className={s.srow}>
            <input type="range" id="hr" min={1} max={48} step={1} value={form.hours} aria-label="Derīgums stundās" onChange={(e) => setForm({ hours: clampHours(+e.target.value) })} />
            <output id="ho">{form.hours} h</output>
          </div>
          <div className={s.until}>
            <span id="hu">Derīga līdz {untilText(nowish + form.hours * 3_600_000)}</span>
          </div>
        </Grp>

        <Grp>
          <label className={`${s.row} ${s.fr}`}>
            <span>Piezīme</span>
            <input className={s.fld} value={form.note} maxLength={200} placeholder="nav obligāta" onChange={(e) => setForm({ note: e.target.value })} autoComplete="off" />
          </label>
        </Grp>
        {blocked ? (
          <Grp>
            <Row tt="Pārbaudīt CSDD" sb={cooldownLeft > 0 ? `Atkal varēs pēc ${waitText(cooldownLeft)}` : undefined} act chv disabled={checking || cooldownLeft > 0} onClick={onCheck} />
          </Grp>
        ) : null}
      </div>
      <div className={s.footer}>
        {error ? (
          <p className={s.fn} role="alert" style={{ margin: "0 0 8px", padding: 0 }}>
            {error}
          </p>
        ) : null}
        <Btn id="go" onClick={onGo} disabled={!ok || busy}>
          {busy ? "Sūta..." : label}
        </Btn>
      </div>
    </>
  );
}

function readRecentModels(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem("wbios-recent-v1") ?? "null") as { models?: string[] } | null;
    return Array.isArray(raw?.models) ? raw.models.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/* ================= numurzīmes detaļas ================= */

function DetailView({
  ring,
  nowMs,
  rows,
  requests,
  suspended,
  onClose,
  onPdf,
  onAskStop,
  onFresh,
}: {
  ring?: PlateRing;
  nowMs: number;
  rows: IrissPavadzimeListRow[];
  requests: WaybillRequest[];
  suspended: boolean;
  onClose: () => void;
  onPdf: (href: string, title: string, fileName?: string) => void;
  onAskStop: (g: WaybillGauge) => void;
  onFresh: (g: WaybillGauge) => void;
}) {
  if (!ring) return <Nav title="Numurzīme" left="Aizvērt" onLeft={onClose} />;
  const g = ring.gauge;
  const row = rows.find((r) => r.id === g.id);
  const req = requests.find((r) => r.status === "issued" && r.waybillNo && r.waybillNo.toUpperCase() === g.number.toUpperCase());
  const pdfHref = row?.manual ? "" : g.id ? pdfHrefForRow(g.id) : req ? (req.pdfUrl || waybillPdfDownloadHref(req.id)) : "";
  const title = `${g.number || "Pavadzīme"} · ${g.brandModel}`.trim();
  return (
    <>
      <Nav title={ring.plate} left="Aizvērt" onLeft={onClose} />
      <div className={`${s.scroll} ${s.scrollPad}`}>
        <Ring ring={ring} big />
        <Grp>
          <Row tt="Pavadzīme" val={g.number || "-"} />
          <Row tt="Auto" val={g.brandModel || "-"} />
          {row?.vin ? <Row tt="VIN" val={row.vin} /> : null}
          <Row tt="Derīga līdz" val={untilText(Date.parse(g.validUntil))} />
          <Row tt="Atlicis" val={longLeft(g.validUntil, nowMs)} />
        </Grp>
        <Grp>
          {pdfHref ? <Row tt="Atvērt PDF" act chv onClick={() => onPdf(pdfHref, title, waybillDropboxFileName({ waybillNo: g.number, brandModel: g.brandModel, plate: g.plate }) || undefined)} /> : <Row tt="PDF vēl nav indeksā" />}
          {suspended ? null : (
            <>
              <Row tt="Izrakstīt jaunu šai numurzīmei" act chv onClick={() => onFresh(g)} />
              <Row tt="Pārtraukt pavadzīmi" act chv disabled={!g.id || !g.number} onClick={() => onAskStop(g)} />
            </>
          )}
        </Grp>
        {suspended ? <p className={s.fn}>CSDD konts ir apturēts, tāpēc pārtraukt un izrakstīt pašlaik nevar.</p> : null}
      </div>
    </>
  );
}

/* ================= darbs / pieprasījums ================= */

function JobView({
  r,
  desk,
  nowMs,
  loaded,
  onClose,
  onPdf,
  onAsk,
  onCheck,
  onRetryForm,
  onChooseModel,
  onChooseAddress,
  onBrowseModels,
  onBrowseMake,
}: {
  r?: WaybillRequest;
  desk: ReturnType<typeof useWaybillDesk>;
  nowMs: number;
  loaded: boolean;
  onClose: () => void;
  onPdf: (href: string, title: string, fileName?: string) => void;
  onAsk: (a: AlertState) => void;
  onCheck: () => void;
  onRetryForm: () => void;
  onChooseModel: (c: ModelChoice) => void;
  onChooseAddress: (kavId: string) => void;
  onBrowseModels: () => void;
  onBrowseMake: (m: Opt) => void;
}) {
  if (!r) {
    return (
      <>
        <Nav title="Pavadzīme" left="Aizvērt" onLeft={onClose} />
        <div className={s.scroll}>
          <p className={s.pdfNote}>{loaded ? "Pieprasījums nav atrasts." : "Ielādē..."}</p>
        </div>
      </>
    );
  }
  const outcome = requestOutcome(r);
  const plate = displayDealerPlate(r.vehicle.plate) || r.vehicle.plate;
  const car = r.vehicle.brandModel || r.noteUntrusted || "Auto";
  const row: WaybillMobileRequestRow | undefined = waybillMobileRequestRows([r], desk.replies, 1, { which: "all", nowMs, plates: desk.plates, canReplace: desk.canReplace, plateSync: desk.plateSync })[0];
  const reply = desk.replies.find((x) => x.requestId === r.id);
  const checked = csddCheckedAfter(r, desk.plates);
  const stop = r.kind === "stop";
  const waitCool = desk.cooldownLeft > 0;
  let body: ReactNode;
  let title = stop ? "Pārtrauc" : "Izraksta";

  if (outcome === "running") {
    const { steps, step } = jobSteps(r);
    const queued = r.status === "queued";
    body = (
      <>
        <Ring big plate text={plate} share={(step + 0.5) / steps.length} tone="idle" />
        <p className={s.msg} style={{ padding: "0 8px 12px", fontSize: 15 }}>
          {car}
          {stop ? "" : r.validHours ? `, ${r.validHours} h` : ""}
        </p>
        <Grp className={s.steps}>
          {steps.map((label, i) => {
            const state = queued ? (i === 0 ? "now" : "wait") : i < step ? "done" : i === step ? "now" : "wait";
            return (
              <div key={label} className={cx(s.row, state === "now" && s.now, state === "wait" && s.wait)} aria-current={state === "now" ? "step" : undefined}>
                <span className={s.ic}>
                  {state === "done" ? <span className={s.ck} /> : state === "now" ? <Spinner /> : <span className={s.dotw} />}
                </span>
                <span className={s.main}>
                  <span className={s.tt}>{queued && i === 0 ? "Gaida rindā" : label}</span>
                </span>
              </div>
            );
          })}
        </Grp>
        <p className={s.fn} aria-live="polite">
          {(row?.line || (stop ? "Parasti tas aizņem ap 20 sekundēm." : "Parasti tas aizņem ap 40 sekundēm.")).replace(/[.\s]*$/, ".")} Lapu vari aizvērt, darbs turpināsies.
        </p>
      </>
    );
  } else if (outcome === "issued") {
    title = stop ? "Pārtraukta" : "Gatavs";
    const no = stop ? r.stopWaybillNo || r.waybillNo : r.waybillNo;
    const pdf = reply?.pdfUrl || r.pdfUrl;
    const save = row?.savePdfHref;
    body = (
      <>
        <Ring big plate text={plate} share={stop ? 0 : 1} tone={stop ? "idle" : "ok"} />
        <div className={s.msg}>
          <h2>{stop ? `Pavadzīme ${no} ir pārtraukta` : `Pavadzīme ${no} ir gatava`}</h2>
          <p>
            {stop ? `${plate} tagad ir brīva.` : (
              <>
                {plate}, {car}
                {r.validUntil ? <><br />Derīga līdz {untilText(Date.parse(r.validUntil))}</> : null}
              </>
            )}
          </p>
        </div>
        {!stop && pdf ? (
          <>
            <Btn onClick={() => onPdf(pdf, `${no} · ${car}`, row?.pdfFileName)}>Atvērt PDF</Btn>
            {save ? (
              <IrissWaybillSavePdfButton href={save} fileName={row?.pdfFileName ?? "pavadzime.pdf"} label="Kopīgot" className={cx(s.btn, s.sec)} />
            ) : null}
          </>
        ) : null}
        {row?.dropboxError ? <p className={s.fn} style={{ marginTop: 12 }}>Dropbox nav saglabāts: {row.dropboxError}</p> : null}
      </>
    );
  } else if (outcome === "unknown") {
    title = "Nav zināms";
    body = (
      <>
        <div className={s.msg}>
          <h2>Nav zināms, vai pavadzīme ir izrakstīta</h2>
          <p>CSDD neatbildēja pēc saglabāšanas. Vispirms pārbaudi CSDD, lai {plate} netiktu izrakstītas divas pavadzīmes.</p>
        </div>
        {r.errorReason ? (
          <div className={s.quote}>
            <small>Ko ziņoja sistēma</small>
            {r.errorReason}
          </div>
        ) : null}
        {checked ? (
          <>
            <p className={s.fn} style={{ marginTop: 0 }}>
              CSDD ir pārbaudīts pēc šī pieprasījuma. Ja pavadzīme {plate} neparādījās kā izrakstīta, vari izrakstīt vēlreiz.
            </p>
            <Btn onClick={onRetryForm}>Izrakstīt vēlreiz</Btn>
          </>
        ) : (
          <Btn onClick={onCheck} disabled={desk.checking || waitCool}>
            {desk.checking ? "Pārbauda CSDD..." : "Pārbaudīt CSDD"}
          </Btn>
        )}
      </>
    );
  } else if (outcome === "choose" && r.addressQuestion) {
    title = "Izvēlies ielu";
    const list = r.addressQuestion.candidates;
    body = (
      <>
        <div className={s.msg}>
          <h2>Kura iela ir īstā?</h2>
          <p>
            {list.length
              ? `CSDD sarakstā nav tieši «${r.address?.street ?? ""}». Kad izvēlēsies, pavadzīmi izrakstīs uzreiz.`
              : `CSDD sarakstā nav ielas «${r.address?.street ?? ""}». Pārbaudi pilno nosaukumu un izraksti no jauna.`}
          </p>
        </div>
        {list.length ? (
          <Grp>
            {list.map((c) => (
              <Row key={c.id} tt={c.name} chv onClick={() => onChooseAddress(c.id)} />
            ))}
          </Grp>
        ) : (
          <Btn onClick={onRetryForm}>Izrakstīt vēlreiz</Btn>
        )}
      </>
    );
  } else if (outcome === "choose") {
    title = "Izvēlies modeli";
    const q = r.modelQuestion!;
    body = (
      <>
        <div className={s.msg}>
          <h2>Kurš modelis ir īstais?</h2>
          <p>{q.candidates.length ? `CSDD sarakstā ir ${q.candidates.length} līdzīgi modeļi. Kad izvēlēsies, pavadzīmi izrakstīs uzreiz.` : "Izvēlies modeli no CSDD saraksta."}</p>
        </div>
        {q.candidates.length ? (
          <Grp>
            {q.candidates.map((c) => (
              <Row key={`${c.makeId}:${c.modelId}`} tt={`${c.make} ${c.model}`} chv onClick={() => onChooseModel(c as ModelChoice)} />
            ))}
          </Grp>
        ) : null}
        <Grp>
          <Row tt={q.make ? `Visi ${q.make.name} modeļi` : "Meklēt marku un modeli"} act chv onClick={() => (q.make ? onBrowseMake(q.make) : onBrowseModels())} />
        </Grp>
      </>
    );
  } else if (outcome === "cancelled") {
    title = "Atcelts";
    body = (
      <div className={s.msg}>
        <h2>Pieprasījums atcelts</h2>
        <p>{plate}, {car}</p>
      </div>
    );
  } else {
    const stopped = outcome === "stopped";
    title = "Nav izrakstīta";
    const text = stopped
      ? `Iepriekšējā pavadzīme jau ir pārtraukta, tāpēc ar ${plate} pašlaik nedrīkst braukt.`
      : stop
        ? "Pavadzīme CSDD nav pārtraukta."
        : `Nekas nav mainīts. ${plate} joprojām ir tāda, kāda bija.`;
    body = (
      <>
        <div className={s.msg}>
          <h2>{stop ? "CSDD nepārtrauca pavadzīmi" : "CSDD neizrakstīja pavadzīmi"}</h2>
          <p>{text}</p>
        </div>
        {r.errorReason ? (
          <div className={s.quote}>
            <small>CSDD atbilde</small>
            {r.errorReason.replace(/^STEIDZAMI:\s*/, "").replace(/\s*Spied\s+«Atkārtot»\.?\s*$/i, "")}
          </div>
        ) : null}
        {!stop ? <Btn onClick={onRetryForm}>Labot un mēģināt vēlreiz</Btn> : null}
      </>
    );
  }

  const canRetry = Boolean(row?.canRetry) && outcome !== "unknown" && outcome !== "issued" && outcome !== "choose" && !(r.status === "error" && r.waitStopId);
  const replaceNo = row?.replaceWaybillNo && desk.canReplace ? row.replaceWaybillNo : "";
  const actions: ReactNode[] = [];
  if (row?.canCancel) actions.push(<Row key="c" tt="Atcelt pieprasījumu" act chv onClick={() => onAsk({ k: "cancel", id: r.id, text: row.cancelText })} />);
  if (canRetry) actions.push(<Row key="r" tt="Atkārtot tieši tā" act chv onClick={() => void desk.retry(r.id)} />);
  if (replaceNo) actions.push(<Row key="p" tt={waybillReplaceButtonText(replaceNo).replace("Pārrakstīt", "Pārtraukt un izrakstīt jaunu")} act chv onClick={() => onAsk({ k: "replace", id: r.id, no: replaceNo, stale: Boolean(row?.plateStatusStale) })} />);
  if (outcome === "issued" && row?.dropboxError && desk.canReplace) actions.push(<Row key="d" tt="Saglabāt Dropbox vēlreiz" act chv onClick={() => void desk.retryDropbox(r.id)} />);
  if (row?.canDismiss && outcome !== "running" && !(outcome === "unknown" && !checked)) actions.push(<Row key="x" tt="Noņemt no saraksta" act chv onClick={() => onAsk({ k: "dismiss", id: r.id })} />);

  return (
    <>
      <Nav title={title} left="Aizvērt" onLeft={onClose} />
      <div className={`${s.scroll} ${s.scrollPad}`}>
        {body}
        {actions.length ? <div style={{ marginTop: 16 }}><Grp>{actions}</Grp></div> : null}
        <p className={s.fn} style={{ marginTop: actions.length ? 0 : 8 }}>
          {[r.waybillNo, plate, row?.sub?.split(" · ").pop()].filter(Boolean).join(" · ")}
        </p>
      </div>
    </>
  );
}

function Spinner() {
  return (
    <svg className={s.spin} width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden>
      <circle cx="11" cy="11" r="8.5" stroke="var(--ios-track)" strokeWidth="2.5" />
      <path d="M11 2.5a8.5 8.5 0 0 1 8.5 8.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
