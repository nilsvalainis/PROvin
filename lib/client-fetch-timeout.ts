/**
 * Kopīgs klienta fetch ar AbortController termiņu (mobilais internets, Safari).
 */

export const CLIENT_FETCH_DEFAULT_TIMEOUT_MS = 20_000;

/** IRISS loģistika, Aivars chat, admin AI fallback (ilgāks, bet nav bezgalīgs). */
export const CLIENT_FETCH_LONG_TIMEOUT_MS = 60_000;

export type ClientFetchFailureKind = "timeout" | "network" | "abort";

export type ClientFetchOk = { ok: true; response: Response };

export type ClientFetchFailed = {
  ok: false;
  kind: ClientFetchFailureKind;
  /** HTTP kļūdai, ja fetch paspēja atbildēt. */
  status?: number;
  response?: Response;
};

export type ClientFetchResult = ClientFetchOk | ClientFetchFailed;

export type ClientFetchInit = Omit<RequestInit, "signal"> & {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  /** Lietotāja atcelšana (apvienota ar timeout signal). */
  linkSignal?: AbortSignal | null;
};

function classifyThrown(e: unknown, timedOut: boolean): ClientFetchFailed {
  if (timedOut) return { ok: false, kind: "timeout" };
  if (e instanceof DOMException && e.name === "AbortError") return { ok: false, kind: "abort" };
  const name = e && typeof e === "object" && "name" in e && typeof e.name === "string" ? e.name : "";
  if (name === "AbortError" || name === "TimeoutError") return { ok: false, kind: "timeout" };
  return { ok: false, kind: "network" };
}

/**
 * Fetch ar termiņu. HTTP 4xx/5xx joprojām atgriež `response` (kind nav atsevišķi - lieto `response.ok`).
 * Tīkla / timeout kļūdas: `ok: false`.
 */
export async function clientFetchWithTimeout(
  input: RequestInfo | URL,
  init?: ClientFetchInit,
): Promise<ClientFetchResult> {
  const timeoutMs = init?.timeoutMs ?? CLIENT_FETCH_DEFAULT_TIMEOUT_MS;
  const fetchImpl = init?.fetchImpl ?? fetch;
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;

  const { timeoutMs: _t, fetchImpl: _f, linkSignal, ...rest } = init ?? {};
  void _t;
  void _f;

  if (linkSignal?.aborted) {
    return { ok: false, kind: "abort" };
  }
  if (linkSignal) {
    linkSignal.addEventListener("abort", () => ctrl.abort(), { once: true });
  }

  const work = (async (): Promise<ClientFetchResult> => {
    try {
      const response = await fetchImpl(input, { ...rest, signal: ctrl.signal });
      return { ok: true, response };
    } catch (e) {
      return classifyThrown(e, timedOut);
    }
  })();

  const timeout = new Promise<ClientFetchFailed>((resolve) => {
    timer = setTimeout(() => {
      timedOut = true;
      try {
        ctrl.abort();
      } catch {
        /* ignore */
      }
      resolve({ ok: false, kind: "timeout" });
    }, timeoutMs);
  });

  try {
    return await Promise.race([work, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    try {
      ctrl.abort();
    } catch {
      /* ignore */
    }
  }
}

/** HTTP + tīkls vienā vietā (admin / checkout). */
export function clientFetchTransportFailed(result: ClientFetchResult): result is ClientFetchFailed {
  if (!result.ok) return true;
  return !result.response.ok;
}

export function clientFetchFailureStatus(result: ClientFetchFailed): number | undefined {
  return result.status ?? result.response?.status;
}