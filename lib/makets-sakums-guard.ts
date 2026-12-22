/**
 * Testa lapas drošinātājs: no `/makets-sakums` neaiziet neviens rakstošs pieprasījums (pasūtījums, Stripe,
 * e-pasts, mērījumi). Darbojas pēc «viss aizliegts» principa - atļauti tikai GET.
 *
 * Funkcija tiek ielikta lapā kā teksts (`toString`), lai tā strādātu pirms hidratācijas,
 * tāpēc tā nedrīkst izmantot neko ārpus sava ķermeņa.
 */
export const MAKETS_NOTICE_EVENT = "makets:notice";
export type MaketsNotice = "apmaksa" | "forma" | "numurzime";

type Quote = { phase: string; priceCents: number };
export type MaketsUrgentFallback = { audits: Quote; dealer: Quote };

export function installMaketsGuard(w: Window & typeof globalThis, urgent: MaketsUrgentFallback): void {
  const flagged = w as unknown as { __maketsGuard?: boolean };
  if (flagged.__maketsGuard) return;
  flagged.__maketsGuard = true;

  const realFetch = w.fetch.bind(w);
  const json = (body: unknown, status = 200) =>
    new w.Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const notice = (kind: string) => {
    w.dispatchEvent(new w.CustomEvent("makets:notice", { detail: kind }));
  };

  w.fetch = function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const isRequest = typeof input === "object" && "method" in input;
    const method = String((init && init.method) || (isRequest ? (input as Request).method : "GET")).toUpperCase();
    const url = new w.URL(isRequest ? (input as Request).url : String(input), w.location.href);
    const path = url.pathname;

    if (method !== "GET" && method !== "HEAD") {
      if (path === "/api/checkout/mini-csdd") return Promise.resolve(json({}));
      if (path.indexOf("/api/checkout") === 0) {
        notice("apmaksa");
        // Enkurs apmaksas adreses vietā: poga atbrīvojas, lapa paliek turpat.
        return Promise.resolve(json({ url: "#home-hero" }));
      }
      if (path === "/api/listing-peek") {
        notice("forma");
        return Promise.resolve(json({ ok: true }));
      }
      return Promise.resolve(json({ ok: true }));
    }

    if (path === "/api/vin-dekoders") {
      const q = (url.searchParams.get("q") || "").replace(/[\s-]/g, "");
      // Numurzīme iet uz CSDD līguma kvotu, īsāks teksts - tikai statistika. VIN atšifrējums ir bez maksas.
      if (q.length !== 17) {
        if (q.length <= 8) notice("numurzime");
        return Promise.resolve(json({ error: "quota" }, 503));
      }
    }

    if (path === "/api/urgent") {
      return realFetch(input, init)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((d) => json({ audits: (d && d.audits) || urgent.audits, dealer: (d && d.dealer) || urgent.dealer }));
    }
    return realFetch(input, init);
  };

  if (w.navigator) {
    try {
      Object.defineProperty(w.navigator, "sendBeacon", { configurable: true, value: () => true });
    } catch {
      /* paliek fetch aizsardzība */
    }
  }

  const xhr = w.XMLHttpRequest && w.XMLHttpRequest.prototype;
  if (xhr) {
    const realOpen = xhr.open;
    xhr.open = function (this: XMLHttpRequest, method: string, ...rest: unknown[]) {
      if (String(method).toUpperCase() !== "GET") throw new Error("Testa lapa: pieprasījums bloķēts");
      return (realOpen as (...a: unknown[]) => void).call(this, method, ...rest);
    } as typeof xhr.open;
  }
}

export function maketsGuardSnippet(urgent: MaketsUrgentFallback): string {
  return `(${installMaketsGuard.toString()})(window,${JSON.stringify(urgent)});`;
}
