/**
 * NODE_OPTIONS=--require: e2e servera procesā
 *  - api.stripe.com (https) -> vietējais viltotais Stripe;
 *  - jebkurš cits ārējais hosts (http, https, fetch) -> bloķēts un ierakstīts logā.
 * Atļauts tikai 127.0.0.1 / localhost / ::1.
 */
const http = require("node:http");
const https = require("node:https");
const fs = require("node:fs");

const FAKE_PORT = Number(process.env.E2E_FAKE_HTTP_PORT || 4510);
const LOG = process.env.E2E_BLOCKED_LOG || "";
const LOCAL = new Set(["127.0.0.1", "localhost", "::1", "[::1]", "0.0.0.0"]);

function hostOf(args) {
  const [a, b] = args;
  if (typeof a === "string") { try { return new URL(a).hostname; } catch { return ""; } }
  if (a instanceof URL) return a.hostname;
  const o = a || {};
  return String(o.hostname || o.host || (b && (b.hostname || b.host)) || "localhost").replace(/:\d+$/, "");
}
function blocked(host) {
  if (LOG) { try { fs.appendFileSync(LOG, host + "\n"); } catch {} }
  const e = new Error(`[e2e] blocked external request: ${host}`);
  e.code = "E2E_BLOCKED";
  return e;
}

const origHttpRequest = http.request.bind(http);
https.request = function (...args) {
  const host = hostOf(args);
  if (host === "api.stripe.com") {
    const o = typeof args[0] === "object" && !(args[0] instanceof URL) ? { ...args[0] } : {};
    o.hostname = "127.0.0.1"; o.host = "127.0.0.1"; o.port = FAKE_PORT; o.protocol = "http:"; delete o.agent; delete o.ciphers;
    const req = origHttpRequest(o, ...args.slice(1).filter((x) => typeof x === "function"));
    // Stripe SDK https savienojumam gaida 'secureConnect'; vietējais viltotais serveris ir http ('connect').
    const origOnce = req.once.bind(req);
    req.once = (ev, fn) =>
      ev === "socket"
        ? origOnce("socket", (sock) => {
            const so = sock.once.bind(sock);
            sock.once = (e, f) => so(e === "secureConnect" ? "connect" : e, f);
            try {
              fn(sock);
            } finally {
              sock.once = so;
            }
          })
        : origOnce(ev, fn);
    return req;
  }
  if (LOCAL.has(host)) return origHttpRequest(...args);
  throw blocked(host);
};
https.get = function (...args) { const r = https.request(...args); r.end(); return r; };
http.request = function (...args) {
  const host = hostOf(args);
  if (LOCAL.has(host)) return origHttpRequest(...args);
  throw blocked(host);
};
http.get = function (...args) { const r = http.request(...args); r.end(); return r; };

const origFetch = globalThis.fetch;
if (origFetch) {
  globalThis.fetch = function (input, init) {
    let host = "";
    try { host = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url).hostname; } catch {}
    if (host && !LOCAL.has(host)) return Promise.reject(blocked(host));
    return origFetch(input, init);
  };
}
