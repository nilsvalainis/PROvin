/**
 * E2E viltotie ārējie pakalpojumi (viens process): Stripe API + SMTP uztvērējs + kontroles API.
 * Nekādu īstu atslēgu: tikai izdomātas vērtības. Skat. e2e/README.md.
 *
 * Stripe: POST /v1/checkout/sessions (saglabā pieprasījumu), GET /v1/checkout/sessions/:id
 *   cs_paid_*   -> apmaksāts (summa no cs_paid_<centi>_* vai 9999)
 *   cs_unpaid_* -> sesija atvērta, nav apmaksāta
 *   cs_down_*   -> Stripe atbild 500 (neatbild)
 * SMTP: pieņem jebkuru vēstuli, saglabā pilnu tekstu.
 * Kontrole: GET /__control/sessions, /__control/mails, POST /__control/reset
 */
import http from "node:http";
import net from "node:net";

const HTTP_PORT = Number(process.env.E2E_FAKE_HTTP_PORT || 4510);
const SMTP_PORT = Number(process.env.E2E_FAKE_SMTP_PORT || 4525);

/** @type {Array<{id:string, params:Record<string,string>}>} */
let sessions = [];
/** @type {Array<{from:string,to:string[],raw:string,subject:string}>} */
let mails = [];
let counter = 0;
/** Ar /__control/seed ielikti pabeigti (apmaksāti) Checkout, ko admin redz sarakstā un pasūtījuma skatā. */
/** @type {Map<string, any>} */
let seeded = new Map();

/** Stripe form-encoded `a[b][0][c]=1` -> plakana karte ar atslēgām `a[b][0][c]`. */
function parseForm(body) {
  const out = {};
  for (const [k, v] of new URLSearchParams(body)) out[k] = v;
  return out;
}

function json(res, status, obj) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(obj));
}

function sessionAmount(params) {
  let total = 0;
  for (const [k, v] of Object.entries(params)) {
    if (/^line_items\[\d+\]\[price_data\]\[unit_amount\]$/.test(k)) {
      const qtyKey = k.replace("[price_data][unit_amount]", "[quantity]");
      total += Number(v) * Number(params[qtyKey] ?? 1);
    }
  }
  return total;
}

const httpServer = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (url.pathname === "/__control/sessions") return json(res, 200, sessions);
    if (url.pathname === "/__control/mails") return json(res, 200, mails);
    if (url.pathname === "/__control/reset") {
      sessions = [];
      mails = [];
      seeded = new Map();
      return json(res, 200, { ok: true });
    }
    if (req.method === "POST" && url.pathname === "/__control/seed") {
      const s = JSON.parse(body || "{}");
      seeded.set(s.id, {
        object: "checkout.session",
        status: "complete",
        payment_status: "paid",
        currency: "eur",
        created: Math.floor(Date.now() / 1000),
        ...s,
      });
      return json(res, 200, { ok: true });
    }
    if (url.pathname === "/__control/health") return json(res, 200, { ok: true });

    if (req.method === "POST" && url.pathname === "/v1/checkout/sessions") {
      const params = parseForm(body);
      counter += 1;
      const id = `cs_test_fake_${counter}`;
      sessions.push({ id, params });
      const amount = sessionAmount(params);
      return json(res, 200, {
        id,
        object: "checkout.session",
        url: `http://127.0.0.1:${HTTP_PORT}/pay/${id}`,
        amount_total: amount,
        currency: "eur",
        payment_status: "unpaid",
        status: "open",
      });
    }

    if (req.method === "GET" && url.pathname === "/v1/checkout/sessions") {
      return json(res, 200, { object: "list", url: "/v1/checkout/sessions", has_more: false, data: [...seeded.values()] });
    }

    const m = url.pathname.match(/^\/v1\/checkout\/sessions\/([^/]+)$/);
    if (req.method === "GET" && m) {
      const id = decodeURIComponent(m[1]);
      if (seeded.has(id)) return json(res, 200, seeded.get(id));
      if (id.startsWith("cs_down_")) return json(res, 500, { error: { type: "api_error", message: "fake outage" } });
      if (id.startsWith("cs_paid_")) {
        const cents = Number(id.split("_")[2]) || 9999;
        return json(res, 200, {
          id,
          object: "checkout.session",
          payment_status: "paid",
          status: "complete",
          amount_total: cents,
          currency: "eur",
        });
      }
      if (id.startsWith("cs_unpaid_")) {
        return json(res, 200, { id, object: "checkout.session", payment_status: "unpaid", status: "open", amount_total: 9999 });
      }
      return json(res, 404, { error: { type: "invalid_request_error", code: "resource_missing", message: "No such session" } });
    }

    if (req.method === "GET" && url.pathname.startsWith("/pay/")) {
      res.writeHead(200, { "content-type": "text/html" });
      return res.end(`<!doctype html><title>Fake Stripe</title><h1>Fake Stripe Checkout</h1><p>${url.pathname.slice(5)}</p>`);
    }
    return json(res, 404, { error: { type: "invalid_request_error", message: `fake stripe: ${req.method} ${url.pathname}` } });
  });
});

/** Minimāls SMTP serveris (EHLO, AUTH PLAIN/LOGIN, MAIL, RCPT, DATA, QUIT). */
const smtpServer = net.createServer((socket) => {
  let buf = "";
  let inData = false;
  let authLoginStep = 0;
  let from = "";
  let to = [];
  let data = "";
  const send = (s) => socket.write(`${s}\r\n`);
  send("220 fake.smtp ESMTP");
  socket.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    for (;;) {
      if (inData) {
        const end = buf.indexOf("\r\n.\r\n");
        if (end < 0) return;
        data = buf.slice(0, end);
        buf = buf.slice(end + 5);
        inData = false;
        const subjMatch = data.match(/^Subject:\s*(.*(?:\r\n[ \t].*)*)/im);
        mails.push({ from, to, raw: data, subject: subjMatch ? subjMatch[1].replace(/\r\n[ \t]/g, " ") : "" });
        send("250 OK queued");
        continue;
      }
      const nl = buf.indexOf("\r\n");
      if (nl < 0) return;
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 2);
      if (authLoginStep === 1) { authLoginStep = 2; send("334 UGFzc3dvcmQ6"); continue; }
      if (authLoginStep === 2) { authLoginStep = 0; send("235 OK"); continue; }
      const cmd = line.slice(0, 4).toUpperCase();
      if (cmd === "EHLO" || cmd === "HELO") { socket.write("250-fake.smtp\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n"); }
      else if (/^AUTH PLAIN/i.test(line)) send("235 OK");
      else if (/^AUTH LOGIN/i.test(line)) { authLoginStep = 1; send("334 VXNlcm5hbWU6"); }
      else if (cmd === "MAIL") { from = (line.match(/<([^>]*)>/) ?? [])[1] ?? ""; to = []; send("250 OK"); }
      else if (cmd === "RCPT") { to.push((line.match(/<([^>]*)>/) ?? [])[1] ?? ""); send("250 OK"); }
      else if (cmd === "DATA") { inData = true; send("354 go"); }
      else if (cmd === "RSET") send("250 OK");
      else if (cmd === "NOOP") send("250 OK");
      else if (cmd === "QUIT") { send("221 bye"); socket.end(); return; }
      else send("250 OK");
    }
  });
  socket.on("error", () => {});
});

httpServer.listen(HTTP_PORT, "127.0.0.1", () => console.log(`[e2e-fake] http ${HTTP_PORT}`));
smtpServer.listen(SMTP_PORT, "127.0.0.1", () => console.log(`[e2e-fake] smtp ${SMTP_PORT}`));
