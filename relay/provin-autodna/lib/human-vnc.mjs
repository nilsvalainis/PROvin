/**
 * «Cilvēka solis» (29.12.2026): kad AutoDNA lapā ir Cloudflare Turnstile rūtiņa, Nils to ieliek PATS caur noVNC
 * (īsti X notikumi no viņa telefona). Relejs rūtiņu nekad nespiež un neko nepārsūta - tikai atver skatu un gaida.
 *
 * Drošības modelis tas pats kā `relay/provin-listings/lib/novnc.mjs`:
 *   - x11vnc (displejs :94) un websockify klausās TIKAI 127.0.0.1 (porti 5994 / 6094 - nesakrīt ar listings 5999/6089);
 *   - uz āru tikai caur releja HTTP ceļu `/autodna/vnc/<tokens>/...` (Caddy `/autodna/*`), tokens 64 hex, tikai atmiņā;
 *   - tokens vienreizējs un derīgs <= 10 min; pēc termiņa vai `close()` x11vnc + websockify tiek apturēti;
 *   - tokenu nekad nelogo (žurnālā tikai «skats atvērts / aizvērts»).
 */
import { spawn } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import http from "node:http";
import net from "node:net";

export const HUMAN_VNC_TTL_MS = 10 * 60_000;
export const AUTODNA_VNC_RFB_PORT = Number(process.env.AUTODNA_X11VNC_PORT || 5994);
export const AUTODNA_VNC_HTTP_PORT = Number(process.env.AUTODNA_NOVNC_PORT || 6094);

/** Vienīgais domēns, kam drīkst iegult skatu (PROVIN admina lapa). */
export const VNC_EMBED_ORIGIN = process.env.AUTODNA_EMBED_ORIGIN || "https://www.provin.lv";
const VNC_PATH_RE = /^\/(?:autodna\/)?vnc\/([a-f0-9]{64})(\/.*)?$/i;
const HOP_HEADERS = new Set(["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailers", "transfer-encoding", "upgrade", "host"]);

export function createVncToken() {
  return randomBytes(32).toString("hex");
}

export function tokenLooksValid(token) {
  return typeof token === "string" && /^[a-f0-9]{64}$/i.test(token);
}

export function tokensEqual(a, b) {
  if (!tokenLooksValid(a) || !tokenLooksValid(b)) return false;
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

/** `/autodna/vnc/<token>/vnc.html` vai `/vnc/<token>/...` -> {token, rest}. */
export function parseVncRequestPath(pathname) {
  const m = String(pathname || "").match(VNC_PATH_RE);
  if (!m) return null;
  return { token: m[1].toLowerCase(), rest: m[2] && m[2].length > 0 ? m[2] : "/" };
}

/**
 * Skata ceļš (bez hosta) ar noVNC parametriem: `resize=scale` (telefonā viss ekrāns redzams), WS ceļš zem `/autodna`.
 * Hostu pieliek PROVIN no `AUTODNA_RELAY_URL` (tas jau beidzas ar `/autodna`).
 */
export function vncViewerPath(token) {
  if (!tokenLooksValid(token)) return "";
  const ws = `autodna/vnc/${token}/`;
  return `/vnc/${token}/vnc.html?autoconnect=true&reconnect=true&resize=scale&show_dot=true&path=${encodeURIComponent(ws)}`;
}

/**
 * x11vnc `-clip` ģeometrija (WxH+X+Y) ap rūtiņu telefona portretam (~4:5, 560x700): rūtiņas centrs apgabala augšējā
 * trešdaļā (~18% no augšas), apkārt rezerve. `bounds` (pārlūka satura laukums ekrānā) neļauj ieraudzīt Chrome joslu.
 * Nederīgai / ārpus ekrāna kastei - null (tad `fallbackClip`).
 */
export function clipAround(box, { screenW = 1366, screenH = 900, w = 560, h = 700, bounds = null } = {}) {
  const ok = (n) => typeof n === "number" && Number.isFinite(n);
  if (!box || !ok(box.x) || !ok(box.y) || !ok(box.width) || !ok(box.height) || box.width <= 0 || box.height <= 0) return null;
  if (box.x + box.width <= 0 || box.y + box.height <= 0 || box.x >= screenW || box.y >= screenH) return null;
  const cw = Math.min(w, screenW);
  const ch = Math.min(h, screenH);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const minY = bounds && ok(bounds.y) ? Math.max(0, bounds.y) : 0;
  const x = Math.round(Math.max(0, Math.min(screenW - cw, cx - cw / 2)));
  const y = Math.round(Math.max(Math.min(minY, screenH - ch), Math.min(screenH - ch, cy - ch * 0.18)));
  return `${cw}x${ch}+${x}+${y}`;
}

/** Ja rūtiņas vieta nav droši zināma: visa lapas augšdaļa (0..700 px) pilnā platumā. */
export function fallbackClip({ screenW = 1366 } = {}) {
  return `${screenW}x700+0+0`;
}

function portOpen(port, host = "127.0.0.1", timeoutMs = 400) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host }, () => {
      socket.end();
      resolve(true);
    });
    socket.setTimeout(timeoutMs);
    socket.on("error", () => resolve(false));
    socket.on("timeout", () => {
      socket.destroy();
      resolve(false);
    });
  });
}

/** Īstie procesi (x11vnc + websockify, tikai localhost). Testos aizstāj ar viltus `procs`. */
export function systemVncProcs({ display = process.env.DISPLAY || ":94", rfbPort = AUTODNA_VNC_RFB_PORT, httpPort = AUTODNA_VNC_HTTP_PORT, web = process.env.AUTODNA_NOVNC_WEB || "/usr/share/novnc" } = {}) {
  let children = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const run = (bin, args) => {
    const child = spawn(bin, args, { stdio: "ignore" });
    child.on("error", () => undefined);
    children.push(child);
    return child;
  };
  return {
    async start({ clip = null } = {}) {
      if (await portOpen(httpPort)) return { ok: false, error: "vnc_port_busy" };
      run("x11vnc", ["-display", display, "-localhost", "-rfbport", String(rfbPort), "-nopw", "-forever", "-shared", "-quiet", ...(clip ? ["-clip", clip] : [])]);
      run("websockify", [`--web=${web}`, `127.0.0.1:${httpPort}`, `127.0.0.1:${rfbPort}`]);
      for (let i = 0; i < 30; i += 1) {
        if ((await portOpen(httpPort)) && (await portOpen(rfbPort))) return { ok: true };
        await sleep(200);
      }
      this.stop();
      return { ok: false, error: "vnc_start_failed" };
    },
    stop() {
      for (const c of children) {
        try {
          if (!c.killed) c.kill("SIGTERM");
        } catch {
          /* jau beidzies */
        }
      }
      children = [];
    },
    httpPort,
  };
}

/**
 * Viena īslaicīga skata pārvaldnieks. `open()` -> {token, viewerPath, expiresAt}; `valid(token)` - tikai kamēr nav
 * beidzies termiņš; `close()` aptur procesus un aizmirst tokenu. Termiņā aizveras pats (taimeris).
 */
export function createHumanVnc({ procs = systemVncProcs(), ttlMs = HUMAN_VNC_TTL_MS, clip: useClip = process.env.AUTODNA_VNC_CLIP !== "0", now = () => Date.now(), log = () => undefined, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  let cur = null; // {token, expiresAt, vin, ref, timer}

  function close(reason = "aizvērts") {
    if (!cur) return;
    if (cur.timer) clearTimer(cur.timer);
    cur = null;
    procs.stop();
    log(`cilvēka skats aizvērts (${reason})`);
  }

  function active() {
    if (cur && now() >= cur.expiresAt) close("termiņš");
    return cur;
  }

  async function open({ vin = "", ref = "", box = null, bounds = null } = {}) {
    close("jauns skats");
    // Telefonā viss 1366x900 ekrāns būtu sīks - rāda 4:5 apgabalu ap rūtiņu (vai lapas augšdaļu, ja vieta nav droša).
    const started = await procs.start({ clip: useClip ? (clipAround(box, { bounds }) ?? fallbackClip()) : null });
    if (!started.ok) return { ok: false, error: started.error || "vnc_start_failed" };
    const token = createVncToken();
    const ttl = Math.min(Math.max(30_000, ttlMs), HUMAN_VNC_TTL_MS);
    const expiresAt = now() + ttl;
    const timer = setTimer(() => close("termiņš"), ttl);
    timer?.unref?.();
    cur = { token, expiresAt, vin, ref, timer };
    log(`cilvēka skats atvērts uz ${Math.round(ttl / 60_000)} min`);
    return { ok: true, token, viewerPath: vncViewerPath(token), expiresAt: new Date(expiresAt).toISOString() };
  }

  /** Vai pieprasījuma tokens ir aktīvais un nav beidzies. */
  function valid(token) {
    const c = active();
    return Boolean(c && tokensEqual(token, c.token));
  }

  /** PROVIN adminam (Bearer): ko rādīt. Tokens tikai šajā atbildē, nekad žurnālā. */
  function view() {
    const c = active();
    if (!c) return { active: false };
    return { active: true, viewerPath: vncViewerPath(c.token), expiresAt: new Date(c.expiresAt).toISOString(), vin: c.vin, ref: c.ref };
  }

  return { open, close, valid, view, httpPort: procs.httpPort ?? AUTODNA_VNC_HTTP_PORT };
}

function upstreamPath(rest, search) {
  let p = rest && rest.length > 0 ? rest : "/";
  if (p === "/websockify") p = "/";
  return `${p}${search || ""}`;
}

function copyHeaders(src, skip = HOP_HEADERS) {
  const out = {};
  for (const [key, value] of Object.entries(src)) {
    if (value == null || skip.has(key.toLowerCase())) continue;
    out[key] = value;
  }
  return out;
}

export function proxyVncHttp(req, res, rest, search, port = AUTODNA_VNC_HTTP_PORT) {
  const p = http.request(
    { host: "127.0.0.1", port, path: upstreamPath(rest, search), method: req.method, headers: { ...copyHeaders(req.headers), host: `127.0.0.1:${port}` } },
    (up) => {
      const headers = copyHeaders(up.headers, new Set(["connection", "keep-alive", "transfer-encoding"]));
      headers["cache-control"] = "no-store";
      headers["referrer-policy"] = "no-referrer";
      // Iegulšana tikai admina lapā (iframe uz https://www.provin.lv), nekur citur.
      for (const k of Object.keys(headers)) if (/^(x-frame-options|content-security-policy)$/i.test(k)) delete headers[k];
      headers["content-security-policy"] = `frame-ancestors ${VNC_EMBED_ORIGIN}`;
      res.writeHead(up.statusCode ?? 502, headers);
      up.pipe(res);
    },
  );
  p.on("error", () => {
    if (!res.headersSent) {
      res.writeHead(503, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: "vnc_unavailable" }));
    } else {
      res.destroy();
    }
  });
  req.pipe(p);
}

export function proxyVncUpgrade(req, socket, head, rest, search, port = AUTODNA_VNC_HTTP_PORT) {
  const up = net.connect(port, "127.0.0.1", () => {
    const hdrs = [`${req.method} ${upstreamPath(rest, search)} HTTP/1.1`, `Host: 127.0.0.1:${port}`];
    for (const [key, value] of Object.entries(req.headers)) {
      if (value == null || key.toLowerCase() === "host") continue;
      hdrs.push(`${key}: ${Array.isArray(value) ? value.join(", ") : value}`);
    }
    up.write(`${hdrs.join("\r\n")}\r\n\r\n`);
    if (head && head.length) up.write(head);
    up.pipe(socket);
    socket.pipe(up);
  });
  up.on("error", () => {
    try {
      socket.write("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n");
    } catch {
      /* ignore */
    }
    socket.destroy();
  });
  socket.on("error", () => up.destroy());
}
