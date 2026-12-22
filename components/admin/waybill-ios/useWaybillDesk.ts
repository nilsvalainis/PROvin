"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  isStaleWaybillRequest,
  waybillAivarsReply,
  waybillReplaceRequestBody,
  type WaybillAivarsReply,
  type WaybillRequest,
  type WaybillRequestEvent,
} from "@/lib/iriss-waybill-requests";
import { displayDealerPlate, emptyWaybillPlateStates, type WaybillPlateCurrent, type WaybillPlateState } from "@/lib/iriss-waybill-plates";
import { publishWaybillPlates } from "@/lib/iriss-waybill-live-plates";
import type { WaybillTradeCar } from "@/lib/iriss-waybill-trade-cars";
import { WAYBILL_CHECK_COOLDOWN_MS, checkCooldownLeft } from "@/lib/iriss-waybill-ios";

const REQ_URL = "/api/admin/iriss/waybill-requests";
/** POST -> 202 { job }, GET -> { job, lastCheckedAt } (docs/iriss-pavadzimes-izvele-api.md). Ja ceļa nav (404/405), UI to pasaka. */
export const WAYBILL_CSDD_URL = "/api/admin/iriss/waybill-csdd";
const CHECK_KEY = "wbios-check-at";

export type CsddChoice = { makeId: string; make?: string; modelId: string; model?: string };
export type OptOption = { id: string; name: string };

export type SubmitBody = {
  plate: string;
  brandModel: string;
  vin: string;
  validHours: number;
  comment_untrusted: string;
  routeFromAddress: string;
  tradeAct: boolean;
  representative: string;
  csddModel?: { makeId: string; modelId: string };
  address?: { kavId: string; street?: string; houseName: string; houseNo: string };
  csddOfficeId?: string;
  csddRepresentativeId?: string;
};

export type SubmitResult =
  | { kind: "ok"; request: WaybillRequest | null }
  | { kind: "busy"; plate: string; current?: WaybillPlateCurrent }
  | { kind: "needsModel"; error: string; make: OptOption | null; candidates: Array<{ makeId: string; make: string; modelId: string; model: string }> }
  | { kind: "error"; error: string }
  | { kind: "skipped" };

type Chat = { requests: WaybillRequest[]; events: WaybillRequestEvent[]; replies: WaybillAivarsReply[]; plates: WaybillPlateState[] };
const emptyChat = (): Chat => ({ requests: [], events: [], replies: [], plates: [] });

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => Boolean(v) && typeof v === "object" && !Array.isArray(v);

function parseChat(j: Json): Chat | null {
  if (!Array.isArray(j.requests) || !Array.isArray(j.plates)) return null;
  const requests = j.requests as WaybillRequest[];
  const events = Array.isArray(j.events) ? (j.events as WaybillRequestEvent[]) : [];
  const replies = Array.isArray(j.replies) && j.replies.length ? (j.replies as WaybillAivarsReply[]) : requests.map((r) => waybillAivarsReply(r, events));
  const plates = (j.plates as WaybillPlateState[]).length ? (j.plates as WaybillPlateState[]) : emptyWaybillPlateStates();
  return { requests, events, replies, plates };
}

function newKey(): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "") : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  return `wbk_${rnd}`.slice(0, 40);
}

function readCheckAt(): number {
  try {
    return Number(window.localStorage.getItem(CHECK_KEY)) || 0;
  } catch {
    return 0;
  }
}

export type DutyProblem = {
  key: string;
  code: string;
  requestId: string;
  since: string;
  severe: boolean;
  text: { title: string; what: string; waybill: string; steps: string[]; dont: string[] };
  ackBy: string;
  ackAt: string;
};
const DUTY_URL = "/api/admin/iriss/waybill-requests/duty";

function parseDuty(j: unknown): DutyProblem[] {
  if (!isObj(j) || !Array.isArray(j.problems)) return [];
  return (j.problems as Json[]).flatMap((p) => {
    const tx = isObj(p.text) ? p.text : null;
    if (typeof p.key !== "string" || !tx || typeof tx.title !== "string") return [];
    const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
    return [
      {
        key: p.key,
        code: typeof p.code === "string" ? p.code : "",
        requestId: typeof p.requestId === "string" ? p.requestId : "",
        since: typeof p.since === "string" ? p.since : "",
        severe: p.severe === true,
        text: { title: tx.title, what: typeof tx.what === "string" ? tx.what : "", waybill: typeof tx.waybill === "string" ? tx.waybill : "", steps: list(tx.steps), dont: list(tx.dont) },
        ackBy: typeof p.ackBy === "string" ? p.ackBy : "",
        ackAt: typeof p.ackAt === "string" ? p.ackAt : "",
      },
    ];
  });
}

export type ActionResult = { ok: boolean; error?: string };

/** Gaida CSDD darba rezultātu (worker). Īss savienojuma pārrāvums gaidīšanu nepārtrauc. */
async function waitCsddJob(id: string, maxMs: number): Promise<ActionResult> {
  for (const until = Date.now() + maxMs; Date.now() < until; ) {
    await new Promise((r) => window.setTimeout(r, 2500));
    const j = (await fetch(WAYBILL_CSDD_URL, { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)) as { job?: { id?: string; status?: string; error?: string } | null } | null;
    if (!j) continue;
    if (!id || j.job?.id !== id) return { ok: false, error: "CSDD darba rezultāts nav zināms. Pārbaudi vēlreiz." };
    if (j.job.status === "done") return { ok: true };
    if (j.job.status === "failed") return { ok: false, error: j.job.error || "Neizdevās." };
  }
  return { ok: false, error: "Serveris nav ziņojis rezultātu." };
}

/**
 * Pavadzīmju lapas dati un darbības (viena vieta): rinda ar dzīvo atjaunošanu, numuru stāvoklis, auto saraksts, iesniegšana.
 * Dubultklikšķis: iesniegšana ar ref slēdzeni + vienu atslēgu (clientRequestId), tāpēc otrs pieprasījums neiet.
 */
export function useWaybillDesk() {
  const [chat, setChat] = useState<Chat>(emptyChat);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [tradeCars, setTradeCars] = useState<WaybillTradeCar[] | null>(null);
  const [tradeCarsFromAutoparks, setTradeCarsFromAutoparks] = useState(false);
  const [canReplace, setCanReplace] = useState(false);
  const [plateSync, setPlateSync] = useState<{ plate: string; state: string }[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [suspended, setSuspended] = useState(false);
  const [duty, setDuty] = useState<DutyProblem[]>([]);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkAt, setCheckAt] = useState(0);
  /** null - vecs serveris bez šī lauka. */
  const [serverCheckedAt, setServerCheckedAt] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const carsLoaded = useRef(false);
  const platesLoaded = useRef(false);
  const submitting = useRef(false);
  const submitKey = useRef<string | null>(null);
  const checkingRef = useRef(false);

  useEffect(() => {
    setCheckAt(readCheckAt());
    setOffline(typeof navigator !== "undefined" && navigator.onLine === false);
  }, []);

  /** Dežūras problēmas. 404, kļūda vai izslēgta dežūra: sadaļa neko nerāda. */
  const loadDuty = useCallback(async () => {
    try {
      const res = await fetch(DUTY_URL, { credentials: "include", cache: "no-store" });
      setDuty(res.ok ? parseDuty(await res.json().catch(() => null)) : []);
    } catch {
      /* paliek iepriekšējais; bezsaistē rāda to, kas bija */
    }
  }, []);

  const load = useCallback(async (withCars = false) => {
    void loadDuty();
    try {
      const res = await fetch(withCars ? `${REQ_URL}?cars=1` : REQ_URL, { credentials: "include", cache: "no-store" });
      const j = (await res.json().catch(() => null)) as unknown;
      const parsed = res.ok && isObj(j) ? parseChat(j) : null;
      if (!parsed || !isObj(j)) {
        setLoadError(isObj(j) && typeof j.error === "string" ? j.error : "Neizdevās ielādēt rindu.");
        setState((s) => (s === "ready" ? "ready" : "error"));
        return;
      }
      setLoadError(null);
      setOffline(false);
      platesLoaded.current = true;
      setChat(parsed);
      setState("ready");
      setCanReplace(j.canReplace === true);
      if (Array.isArray(j.plateSync)) setPlateSync(j.plateSync as { plate: string; state: string }[]);
      if (Array.isArray(j.dismissedIds)) setDismissedIds((j.dismissedIds as unknown[]).filter((x): x is string => typeof x === "string"));
      setServerCheckedAt(typeof j.csddLastCheckedAt === "string" ? j.csddLastCheckedAt : null);
      const acc = isObj(j.csddAccount) ? j.csddAccount : null;
      setSuspended(j.csddSuspended === true || acc?.stopped === true);
      if (withCars && Array.isArray(j.tradeCars)) {
        carsLoaded.current = true;
        setTradeCars(j.tradeCars as WaybillTradeCar[]);
        setTradeCarsFromAutoparks(j.tradeCarsSource === "autoparks");
      }
    } catch {
      setLoadError("Neizdevās ielādēt rindu.");
      setState((s) => (s === "ready" ? "ready" : "error"));
    }
  }, [loadDuty]);

  const working = chat.requests.some((r) => (r.status === "queued" || r.status === "in_progress") && !isStaleWaybillRequest(r));

  useEffect(() => {
    void load(true);
  }, [load]);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") void load();
    };
    const t = window.setInterval(tick, working ? 3000 : 10_000);
    const on = () => {
      setOffline(false);
      tick();
    };
    const off = () => setOffline(true);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [working, load]);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), working ? 2000 : 15_000);
    return () => window.clearInterval(t);
  }, [working]);

  useEffect(() => {
    if (platesLoaded.current) publishWaybillPlates(chat.plates);
  }, [chat.plates]);

  const ensureCars = useCallback(() => {
    if (!carsLoaded.current) void load(true);
  }, [load]);

  const applyChat = useCallback((j: unknown) => {
    if (!isObj(j)) return;
    const p = parseChat(j);
    if (p) setChat(p);
  }, []);

  const submit = useCallback(
    async (body: SubmitBody, opts: { confirmBusy?: boolean; confirmWaybillNo?: string } = {}): Promise<SubmitResult> => {
      if (submitting.current) return { kind: "skipped" };
      submitting.current = true;
      submitKey.current ??= newKey();
      setBusy(true);
      try {
        const res = await fetch(REQ_URL, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, confirmBusy: opts.confirmBusy === true, confirmWaybillNo: opts.confirmWaybillNo ?? "", clientRequestId: submitKey.current }),
        });
        const j = (await res.json().catch(() => null)) as unknown;
        if (!isObj(j)) return { kind: "error", error: "Neizdevās nolasīt atbildi." };
        if (res.status === 409 && j.busy === true) {
          return { kind: "busy", plate: typeof j.plate === "string" ? j.plate : body.plate, current: isObj(j.current) ? (j.current as WaybillPlateCurrent) : undefined };
        }
        if (res.status === 422 && j.needsModel === true) {
          return {
            kind: "needsModel",
            error: typeof j.error === "string" ? j.error : "",
            make: isObj(j.make) ? (j.make as unknown as OptOption) : null,
            candidates: Array.isArray(j.candidates) ? (j.candidates as never) : [],
          };
        }
        if (!res.ok) return { kind: "error", error: typeof j.error === "string" ? j.error : "Neizdevās nosūtīt." };
        applyChat(j);
        // Izdevās: nākamā iesniegšana ir jauns pieprasījums. Kļūdā atslēga paliek (atkārtojums nebūs dublikāts).
        submitKey.current = null;
        return { kind: "ok", request: isObj(j.request) ? (j.request as unknown as WaybillRequest) : null };
      } catch {
        return { kind: "error", error: "Neizdevās nosūtīt. Pārbaudi savienojumu." };
      } finally {
        setBusy(false);
        submitting.current = false;
      }
    },
    [applyChat],
  );

  const post = useCallback(
    async (id: string, body: unknown, fail: string): Promise<ActionResult> => {
      try {
        const res = await fetch(`${REQ_URL}/${encodeURIComponent(id)}`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const j = (await res.json().catch(() => null)) as unknown;
        if (isObj(j) && Array.isArray(j.dismissedIds)) setDismissedIds((j.dismissedIds as unknown[]).filter((x): x is string => typeof x === "string"));
        else applyChat(j);
        if (!res.ok) return { ok: false, error: isObj(j) && typeof j.error === "string" ? j.error : fail };
        void load();
        return { ok: true };
      } catch {
        return { ok: false, error: fail };
      }
    },
    [applyChat, load],
  );

  /** «Es risinu»: neviens cits vairs netiek modināts. 404 - problēma jau atrisināta, saraksts pārlādējas. */
  const ackDuty = useCallback(
    async (key: string): Promise<ActionResult> => {
      try {
        const res = await fetch(DUTY_URL, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "ack", key }) });
        if (res.status === 404) {
          await loadDuty();
          return { ok: true };
        }
        const j = (await res.json().catch(() => null)) as unknown;
        if (!res.ok) return { ok: false, error: isObj(j) && typeof j.error === "string" ? j.error : "Neizdevās." };
        setDuty(parseDuty(j));
        return { ok: true };
      } catch {
        return { ok: false, error: "Neizdevās. Pārbaudi savienojumu." };
      }
    },
    [loadDuty],
  );

  const cancel = useCallback((id: string) => post(id, { action: "cancel" }, "Neizdevās atcelt."), [post]);
  const retry = useCallback((id: string) => post(id, { action: "retry" }, "Neizdevās atkārtot."), [post]);
  const dismiss = useCallback((id: string) => post(id, { action: "dismiss" }, "Neizdevās noņemt ierakstu."), [post]);
  const replace = useCallback((id: string, no: string) => post(id, waybillReplaceRequestBody(no), "Neizdevās nosūtīt."), [post]);
  const retryDropbox = useCallback((id: string) => post(id, { action: "dropbox" }, "Neizdevās saglabāt Dropbox."), [post]);
  const chooseModel = useCallback((id: string, c: { makeId: string; modelId: string }) => post(id, { action: "choose_model", csddModel: { makeId: c.makeId, modelId: c.modelId } }, "Neizdevās nosūtīt izvēli."), [post]);

  const chooseAddress = useCallback((id: string, kavId: string) => post(id, { action: "choose_address", kavId }, "Neizdevās nosūtīt izvēli."), [post]);

  const csddAction = useCallback(
    async (action: "check" | "try_login"): Promise<ActionResult & { unavailable?: boolean }> => {
      try {
        const res = await fetch(WAYBILL_CSDD_URL, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        if (res.status === 404 || res.status === 405 || res.status === 501) return { ok: false, unavailable: true, error: "Šī darbība serverī vēl nav pieejama." };
        const j = (await res.json().catch(() => null)) as unknown;
        if (!res.ok) return { ok: false, error: isObj(j) && typeof j.error === "string" ? j.error : "Neizdevās." };
        // 202 ir tikai «nosūtīts serverim»: «pārbaudīts» drīkst teikt, kad serveris ziņojis rezultātu.
        const id = isObj(j) && isObj(j.job) && typeof j.job.id === "string" ? j.job.id : "";
        return await waitCsddJob(id, action === "check" ? 6 * 60_000 : 11 * 60_000);
      } catch {
        return { ok: false, error: "Neizdevās. Pārbaudi savienojumu." };
      }
    },
    [],
  );

  /** «Pārbaudīt CSDD»: 2 min bloķēta pēc nospiešanas (arī pēc pārlādes). Divi klikšķi = viens pieprasījums. */
  const check = useCallback(async (): Promise<ActionResult> => {
    if (checkingRef.current || checkCooldownLeft(readCheckAt(), Date.now()) > 0) return { ok: false };
    checkingRef.current = true;
    setChecking(true);
    const at = Date.now();
    try {
      const r = await csddAction("check");
      if (!r.unavailable) {
        try {
          window.localStorage.setItem(CHECK_KEY, String(at));
        } catch {
          /* bez atmiņas atpūta tikai šajā cilnē */
        }
        setCheckAt(at);
      }
      await load();
      return r;
    } finally {
      checkingRef.current = false;
      setChecking(false);
    }
  }, [csddAction, load]);

  const tryLogin = useCallback(async (): Promise<ActionResult> => {
    if (checkingRef.current) return { ok: false };
    checkingRef.current = true;
    setChecking(true);
    try {
      const r = await csddAction("try_login");
      await load();
      return r;
    } finally {
      checkingRef.current = false;
      setChecking(false);
    }
  }, [csddAction, load]);

  const cooldownLeft = checkCooldownLeft(checkAt, Math.max(nowMs, Date.now()));
  // Atpūta beidzas precīzi laikā: poga atbrīvojas uzreiz, nevis nākamajā 15 s ciklā.
  useEffect(() => {
    const left = checkCooldownLeft(checkAt, Date.now());
    if (left <= 0) return;
    const t = window.setTimeout(() => setNowMs(Date.now()), left + 50);
    return () => window.clearTimeout(t);
  }, [checkAt]);
  const lastCheckedIso = useMemo(() => {
    // B192-7 automātika nelasa, tāpēc vecākais no visiem numuriem vienmēr rādītu senu pārbaudi.
    if (serverCheckedAt !== null) return serverCheckedAt;
    let best = 0;
    for (const p of chat.plates) {
      const t = Date.parse(p.csddCheckedAt ?? "");
      if (Number.isFinite(t) && (best === 0 || t < best)) best = t;
    }
    return best ? new Date(best).toISOString() : "";
  }, [chat.plates, serverCheckedAt]);

  return {
    ...chat,
    state,
    loadError,
    offline,
    tradeCars,
    tradeCarsFromAutoparks,
    canReplace,
    plateSync,
    dismissedIds,
    suspended,
    duty,
    ackDuty,
    busy,
    checking,
    cooldownLeft,
    cooldownTotal: WAYBILL_CHECK_COOLDOWN_MS,
    nowMs,
    lastCheckedIso,
    working,
    load,
    ensureCars,
    submit,
    cancel,
    retry,
    dismiss,
    replace,
    retryDropbox,
    chooseModel,
    chooseAddress,
    check,
    tryLogin,
    displayPlate: displayDealerPlate,
  };
}

export type WaybillDesk = ReturnType<typeof useWaybillDesk>;
