/**
 * Admin fona darbi (Nils 02.12): darbība turpinās serverī, arī ja admins aizver pasūtījumu vai pārslēdz lapu.
 * Vispārīgs mehānisms - darba veids (`type`) ir parametrs; katram veidam serverī ir savs apstrādātājs.
 *
 * Krātuve: viens CAS dokuments katram pasūtījumam (`{ jobs: [...] }`), tāpēc idempotence, atcelšana
 * un izpildītāja pārejas ir atomiskas (Blob `ifMatch`). Šis fails ir tīrs (bez servera atkarībām) - testējams.
 *
 * Darba dzīves cikls:
 *   queued -> running (atkārtojama daļa, piem. PDF renderis; automātiski atkārto) ->
 *   committing (neatgriezeniska daļa, piem. e-pasts; NEKAD neatkārto automātiski) -> done
 *   jebkurā brīdī -> error; queued/running -> cancelled (atcelšana).
 */

import { compareAndSwap, type ConditionalSnapshot } from "@/lib/conditional-write";

export const BG_JOB_STATUSES = ["queued", "running", "committing", "done", "error", "cancelled"] as const;
export type BgJobStatus = (typeof BG_JOB_STATUSES)[number];

export type BgJobLogEntry = { at: string; status: BgJobStatus; note?: string };

export type BgJob = {
  id: string;
  sessionId: string;
  /** Darba veids, piem. `report_send`. */
  type: string;
  /** Īss nosaukums paziņojumam (auto / VIN). */
  label: string;
  /**
   * Apakšveids vienam veidam (piem. PDF bloks `autodna`, AI lauks `summary`): «viens aktīvs darbs»
   * un dublikāta pārbaude ir katram `type` + `scope` atsevišķi. Nav - viss veids kopā (kā līdz šim).
   */
  scope?: string;
  status: BgJobStatus;
  /** Veida ievade (servera apstrādātājs to validē). */
  input: Record<string, unknown>;
  /** Idempotences atslēga: tas pats pasūtījums + veids + saturs. */
  contentKey: string;
  /** Atkārtojamās daļas mēģinājumi šajā palaišanā. */
  attempts: number;
  maxAttempts: number;
  /** Izpildītāja noma: tikai tas, kam šis id, drīkst mainīt darbu. */
  runId?: string;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  commitStartedAt?: string;
  finishedAt?: string;
  dismissedAt?: string;
  error?: string;
  /** `true` - nav zināms, vai neatgriezeniskā daļa (e-pasts) notika; atkārtot tikai ar apstiprinājumu. */
  uncertain?: boolean;
  result?: Record<string, unknown>;
  log: BgJobLogEntry[];
};

export type BgJobDoc = { jobs: BgJob[] };

/** Pēc tik ilga klusuma aktīvs darbs uzskatāms par pārtrauktu (maršruta maxDuration 300 s + rezerve). */
export const BG_JOB_STALE_MS = 330_000;
/** Tas pats saturs pēc veiksmīgas izpildes vēlreiz tikai ar apstiprinājumu šajā logā. */
export const BG_JOB_DUPLICATE_WINDOW_MS = 30 * 60_000;
/** Cik darbus glabā vienam pasūtījumam (vecākos pabeigtos izmet). */
export const BG_JOB_DOC_MAX = 40;
export const BG_JOB_LOG_MAX = 30;

export const BG_JOB_STATUS_LV: Record<BgJobStatus, string> = {
  queued: "Rindā",
  running: "Gatavo",
  committing: "Sūta",
  done: "Gatavs",
  error: "Kļūda",
  cancelled: "Atcelts",
};

export function isBgJobActive(status: BgJobStatus): boolean {
  return status === "queued" || status === "running" || status === "committing";
}

export function canCancelBgJob(job: Pick<BgJob, "status">): boolean {
  return job.status === "queued" || job.status === "running";
}

export function canRetryBgJob(job: Pick<BgJob, "status" | "uncertain">, confirmUncertain: boolean): boolean {
  if (job.status !== "error") return false;
  return !job.uncertain || confirmUncertain;
}

export function newBgJobId(nowMs: number, rand: () => number = Math.random): string {
  return `j${nowMs.toString(36)}${Math.floor(rand() * 36 ** 6)
    .toString(36)
    .padStart(6, "0")}`;
}

export function isSafeBgJobId(id: string): boolean {
  return /^j[a-z0-9]{6,24}$/.test(id);
}

function withLog(job: BgJob, status: BgJobStatus, at: string, note?: string): BgJob {
  const entry: BgJobLogEntry = note ? { at, status, note: note.slice(0, 300) } : { at, status };
  return { ...job, status, updatedAt: at, log: [...job.log, entry].slice(-BG_JOB_LOG_MAX) };
}

export function normalizeBgJobDoc(raw: unknown): BgJobDoc {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as BgJobDoc).jobs)) return { jobs: [] };
  const jobs = (raw as BgJobDoc).jobs.filter(
    (j): j is BgJob =>
      Boolean(j) &&
      typeof j === "object" &&
      typeof j.id === "string" &&
      typeof j.type === "string" &&
      (BG_JOB_STATUSES as readonly string[]).includes(j.status),
  );
  return { jobs: jobs.map((j) => ({ ...j, log: Array.isArray(j.log) ? j.log : [], input: j.input ?? {} })) };
}

/** Atstāj aktīvos un jaunākos; vecākos pabeigtos izmet. */
export function pruneBgJobDoc(doc: BgJobDoc): BgJobDoc {
  if (doc.jobs.length <= BG_JOB_DOC_MAX) return doc;
  const active = doc.jobs.filter((j) => isBgJobActive(j.status));
  const rest = doc.jobs
    .filter((j) => !isBgJobActive(j.status))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-(BG_JOB_DOC_MAX - active.length));
  const keep = new Set([...active, ...rest].map((j) => j.id));
  return { jobs: doc.jobs.filter((j) => keep.has(j.id)) };
}

export type BgJobCreateDecision =
  | { kind: "create" }
  /** Tas pats veids jau notiek šim pasūtījumam - otrs klikšķis rāda esošo darbu. */
  | { kind: "existing"; job: BgJob }
  /** Tieši tas pats saturs nesen jau izpildīts - vajag apstiprinājumu. */
  | { kind: "duplicate"; job: BgJob };

export function decideBgJobCreate(
  doc: BgJobDoc,
  args: { type: string; contentKey: string; nowMs: number; allowRepeat: boolean; duplicateWindowMs?: number; scope?: string },
): BgJobCreateDecision {
  const scope = args.scope ?? "";
  const sameType = doc.jobs.filter((j) => j.type === args.type && (j.scope ?? "") === scope);
  const active = sameType.find((j) => isBgJobActive(j.status) && !isBgJobStale(j, args.nowMs));
  if (active) return { kind: "existing", job: active };
  if (!args.allowRepeat) {
    const windowMs = args.duplicateWindowMs ?? BG_JOB_DUPLICATE_WINDOW_MS;
    const dup = sameType
      // `repeatFree` - iepriekšējā reizē nekas netika iekasēts (piem. OEM vēl apstrādā) - nav dublikāts.
      .filter((j) => j.contentKey === args.contentKey && j.status === "done" && j.result?.repeatFree !== true)
      .find((j) => args.nowMs - Date.parse(j.finishedAt ?? j.updatedAt) < windowMs);
    if (dup) return { kind: "duplicate", job: dup };
  }
  return { kind: "create" };
}

export function buildBgJob(args: {
  id: string;
  sessionId: string;
  type: string;
  label: string;
  input: Record<string, unknown>;
  contentKey: string;
  maxAttempts: number;
  nowIso: string;
  scope?: string;
}): BgJob {
  return {
    id: args.id,
    sessionId: args.sessionId,
    type: args.type,
    ...(args.scope ? { scope: args.scope.slice(0, 40) } : {}),
    label: args.label.slice(0, 120),
    status: "queued",
    input: args.input,
    contentKey: args.contentKey,
    attempts: 0,
    maxAttempts: Math.max(1, Math.min(5, args.maxAttempts)),
    createdAt: args.nowIso,
    updatedAt: args.nowIso,
    log: [{ at: args.nowIso, status: "queued" }],
  };
}

export function isBgJobStale(job: Pick<BgJob, "status" | "updatedAt">, nowMs: number): boolean {
  return isBgJobActive(job.status) && nowMs - Date.parse(job.updatedAt) > BG_JOB_STALE_MS;
}

/**
 * Pārtraukts darbs (serveris apstājās): atkārtojamā daļā -> kļūda, ko drīkst mēģināt vēlreiz;
 * neatgriezeniskā daļā -> `committed` pārbaude: notika -> done, nenotika/nezināms -> «neskaidrs».
 */
export function reconcileStaleBgJob(job: BgJob, nowIso: string, committed: boolean | null): BgJob {
  const stopped = { ...job, runId: undefined };
  if (job.status === "committing") {
    if (committed === true) return { ...withLog(stopped, "done", nowIso, "pārbaudīts pēc pārtraukuma"), finishedAt: nowIso, error: undefined };
    return {
      ...withLog(stopped, "error", nowIso, "pārtrūka sūtīšanas laikā"),
      finishedAt: nowIso,
      error: "Serveris pārtrūka sūtīšanas laikā - nav zināms, vai aizgāja. Pārbaudi pasūtījuma žurnālu.",
      uncertain: committed !== false,
    };
  }
  return { ...withLog(stopped, "error", nowIso, "pārtrūka"), finishedAt: nowIso, error: "Serveris pārtrūka - mēģini vēlreiz." };
}

export function applyBgJobAction(
  job: BgJob,
  action: "cancel" | "retry" | "dismiss",
  nowIso: string,
  opts: { confirmUncertain?: boolean } = {},
): { ok: true; job: BgJob } | { ok: false; error: string } {
  if (action === "dismiss") return { ok: true, job: { ...job, dismissedAt: nowIso } };
  if (action === "cancel") {
    if (!canCancelBgJob(job)) return { ok: false, error: job.status === "committing" ? "Jau sūta - atcelt vairs nevar." : "Darbs jau beidzies." };
    return { ok: true, job: { ...withLog(job, "cancelled", nowIso), runId: undefined, finishedAt: nowIso } };
  }
  if (job.status !== "error") return { ok: false, error: "Atkārtot var tikai darbu ar kļūdu." };
  if (!canRetryBgJob(job, opts.confirmUncertain === true)) return { ok: false, error: "uncertain_needs_confirm" };
  return {
    ok: true,
    job: {
      ...withLog(job, "queued", nowIso, "mēģināt vēlreiz"),
      attempts: 0,
      runId: undefined,
      error: undefined,
      uncertain: undefined,
      finishedAt: undefined,
      dismissedAt: undefined,
      commitStartedAt: undefined,
    },
  };
}

/** Publiskais skats klientam (bez ievades - tajā var būt saņēmēja dati un teksts). */
export type BgJobView = Omit<BgJob, "input" | "runId" | "contentKey">;

export function bgJobView(job: BgJob): BgJobView {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { input, runId, contentKey, ...rest } = job;
  if (!rest.result || !("aiTrace" in rest.result)) return rest;
  // Neapstrādātais AI teksts paliek krātuvē - aptaujā to nesūta (apjoms).
  const result = { ...rest.result };
  delete result.aiTrace;
  return { ...rest, result };
}

// ---------------------------------------------------------------------------------------------
// Izpildītājs
// ---------------------------------------------------------------------------------------------

export type BgJobDocStore = {
  read: (sessionId: string) => Promise<ConditionalSnapshot<BgJobDoc>>;
  write: (sessionId: string, doc: BgJobDoc, etag: string | null) => Promise<void>;
};

/** Atomiska viena darba maiņa. `mutate` atgriež `null` - neko nemaina. */
export async function updateBgJob(
  store: BgJobDocStore,
  sessionId: string,
  jobId: string,
  mutate: (job: BgJob) => BgJob | null,
): Promise<BgJob | null> {
  return compareAndSwap<BgJobDoc, BgJob | null>({
    read: async () => {
      const snap = await store.read(sessionId);
      return { value: snap.value ? normalizeBgJobDoc(snap.value) : null, etag: snap.etag };
    },
    write: (next, etag) => store.write(sessionId, next, etag),
    update: (doc) => {
      const jobs = doc?.jobs ?? [];
      const cur = jobs.find((j) => j.id === jobId);
      if (!cur) return { result: null };
      const next = mutate(cur);
      if (!next) return { result: null };
      return { next: { jobs: jobs.map((j) => (j.id === jobId ? next : j)) }, result: next };
    },
    maxAttempts: 8,
  });
}

export async function readBgJobDoc(store: BgJobDocStore, sessionId: string): Promise<BgJobDoc> {
  const snap = await store.read(sessionId);
  return normalizeBgJobDoc(snap.value);
}

export class BgJobPermanentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BgJobPermanentError";
  }
}

export type BgJobHandler = {
  /** Atkārtojamā daļa (drīkst palaist vairākas reizes). Atgriež ievades papildinājumu. */
  prepare?: (job: BgJob) => Promise<Record<string, unknown> | void>;
  /** Neatgriezeniskā daļa - izsauc ne vairāk kā vienreiz palaišanā; kļūda -> error (atkārto tikai cilvēks). */
  commit: (job: BgJob) => Promise<Record<string, unknown>>;
  /** Pēc atcelšanas: pagaidu failu tīrīšana. */
  cleanup?: (job: BgJob) => Promise<void>;
  /**
   * Maksas darbības: neparedzēta kļūda neatgriezeniskajā daļā -> «nav zināms, vai notika» (atkārtot tikai ar
   * apstiprinājumu), jo nevar zināt, vai avots jau iekasēja.
   */
  commitFailureUncertain?: boolean;
};

export type BgJobRunDeps = {
  store: BgJobDocStore;
  handler: BgJobHandler;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  newRunId: () => string;
  /** Pauze starp atkārtojamās daļas mēģinājumiem. */
  retryDelayMs: number;
  /** Jaunu mēģinājumu sāk tikai, ja kopš sākuma pagājis mazāk (atstāj laiku neatgriezeniskajai daļai). */
  prepareBudgetMs: number;
};

function errText(e: unknown): string {
  return (e instanceof Error ? e.message : String(e)).slice(0, 400) || "Nezināma kļūda";
}

/**
 * Palaiž vienu darbu līdz galam (vai līdz kļūdai/atcelšanai). Droši izsaukt vairākkārt:
 * darbu paņem tikai, ja tas ir `queued` (CAS noma `runId`).
 */
export async function runBgJob(sessionId: string, jobId: string, deps: BgJobRunDeps): Promise<BgJob | null> {
  const { store, handler } = deps;
  const runId = deps.newRunId();
  const started = deps.now();
  const iso = () => new Date(deps.now()).toISOString();
  const mine = (j: BgJob) => j.runId === runId && isBgJobActive(j.status);

  let job = await updateBgJob(store, sessionId, jobId, (j) =>
    j.status === "queued" ? { ...withLog(j, "running", iso()), runId, startedAt: iso(), attempts: 0 } : null,
  );
  if (!job) return null;

  // 1) Atkārtojamā daļa ar automātisku atkārtošanu.
  if (handler.prepare) {
    let prepared = false;
    while (!prepared) {
      const attemptNo = job.attempts + 1;
      try {
        const patch = (await handler.prepare(job)) ?? {};
        const next = await updateBgJob(store, sessionId, jobId, (j) =>
          mine(j) ? { ...j, attempts: attemptNo, input: { ...j.input, ...patch }, updatedAt: iso() } : null,
        );
        if (!next) {
          // Atcelts (vai pārņemts) renderēšanas laikā - izveidoto failu notīra.
          await handler.cleanup?.({ ...job, input: { ...job.input, ...patch } }).catch(() => undefined);
          return null;
        }
        job = next;
        prepared = true;
      } catch (e) {
        const permanent = e instanceof BgJobPermanentError;
        const canRetry = !permanent && attemptNo < job.maxAttempts && deps.now() - started < deps.prepareBudgetMs;
        const msg = errText(e);
        const next = await updateBgJob(store, sessionId, jobId, (j) => {
          if (!mine(j)) return null;
          const counted = { ...j, attempts: attemptNo };
          if (canRetry) return withLog(counted, "running", iso(), `${attemptNo}. mēģinājums: ${msg}`);
          return { ...withLog(counted, "error", iso(), msg), runId: undefined, finishedAt: iso(), error: msg };
        });
        if (!next || !canRetry) return next;
        job = next;
        await deps.sleep(deps.retryDelayMs);
      }
    }
  }

  // 2) Neatgriezeniskā daļa: pāreja uz `committing` ir atomiska - pēc tās atcelt vairs nevar.
  const committing = await updateBgJob(store, sessionId, jobId, (j) =>
    mine(j) && j.status === "running" ? { ...withLog(j, "committing", iso()), commitStartedAt: iso() } : null,
  );
  if (!committing) {
    await handler.cleanup?.(job).catch(() => undefined);
    return null;
  }
  try {
    const result = await handler.commit(committing);
    return await updateBgJob(store, sessionId, jobId, (j) =>
      j.runId === runId ? { ...withLog(j, "done", iso()), runId: undefined, finishedAt: iso(), result, error: undefined } : null,
    );
  } catch (e) {
    const msg = errText(e);
    const uncertain = handler.commitFailureUncertain === true && !(e instanceof BgJobPermanentError);
    return await updateBgJob(store, sessionId, jobId, (j) =>
      j.runId === runId
        ? { ...withLog(j, "error", iso(), msg), runId: undefined, finishedAt: iso(), error: msg, ...(uncertain ? { uncertain: true } : {}) }
        : null,
    );
  }
}

/** Atomiska izveide ar idempotences pārbaudi (divi vienlaicīgi klikšķi -> viens darbs). */
export async function createBgJobInStore(
  store: BgJobDocStore,
  sessionId: string,
  args: {
    id: string;
    type: string;
    label: string;
    input: Record<string, unknown>;
    contentKey: string;
    maxAttempts: number;
    allowRepeat: boolean;
    nowMs: number;
    duplicateWindowMs?: number;
    scope?: string;
  },
): Promise<{ kind: "created"; job: BgJob } | { kind: "existing" | "duplicate"; job: BgJob }> {
  return compareAndSwap<BgJobDoc, { kind: "created"; job: BgJob } | { kind: "existing" | "duplicate"; job: BgJob }>({
    read: async () => {
      const snap = await store.read(sessionId);
      return { value: snap.value ? normalizeBgJobDoc(snap.value) : null, etag: snap.etag };
    },
    write: (next, etag) => store.write(sessionId, next, etag),
    update: (doc) => {
      const cur = doc ?? { jobs: [] };
      const d = decideBgJobCreate(cur, args);
      if (d.kind !== "create") return { result: d };
      const job = buildBgJob({ ...args, sessionId, nowIso: new Date(args.nowMs).toISOString() });
      return { next: pruneBgJobDoc({ jobs: [...cur.jobs, job] }), result: { kind: "created" as const, job } };
    },
    maxAttempts: 8,
  });
}
