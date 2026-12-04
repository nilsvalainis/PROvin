/*!
 * PROVIN Business poga partnera vietnei. Dizains: docs/makets-business-poga/GALA-poga.md
 *
 * Ievietošana auto sludinājuma lapā:
 *   <div data-provin-business data-partner="ptr_..." data-vin="WAUZZZ..."></div>
 *   <script async src="https://www.provin.lv/embed/provin-business.js"></script>
 *
 * Ja data-vin nav, VIN meklē publiski redzamajā: sludinājuma adresē (piem. /audi-q5-...-wauzzzfy7h2024825-.../)
 * un lapas tekstā aiz vārda «VIN». Ja VIN neatrod, poga netiek rādīta.
 * Neobligāti: data-plate (ja VIN nav), data-title, data-img, data-year, data-km, data-fuel, data-gear,
 * data-tone="light|dark", data-height (px), data-height-mobile (px, ekrānam < 576 px), data-radius (px).
 * Poga ir Shadow DOM, tāpēc partnera CSS to nesabojā. Bez VIN un numurzīmes poga netiek rādīta.
 */
(function () {
  "use strict";
  var script = document.currentScript;
  var ORIGIN = "https://www.provin.lv";
  /** Testiem lokāli; partnera kopija vienmēr ved uz provin.lv. */
  try {
    var src = script && script.src ? new URL(script.src) : null;
    if (src && /^(localhost|127\.0\.0\.1)$/.test(src.hostname)) ORIGIN = src.origin;
  } catch (e) {}

  var CSS =
    ":host{all:initial;display:block}" +
    "a{all:unset;box-sizing:border-box;position:relative;overflow:hidden;display:flex;align-items:center;gap:14px;width:100%;cursor:pointer;" +
    "padding:0 16px 0 18px;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;-webkit-font-smoothing:antialiased;" +
    "color:#0c0d10;background:linear-gradient(160deg,#fff 0%,#eceef2 100%);border:1px solid rgba(0,0,0,.12);" +
    "box-shadow:inset 0 1px 0 #fff,0 10px 24px -16px rgba(0,0,0,.35);transition:transform .15s ease,box-shadow .15s ease}" +
    "a:hover{box-shadow:inset 0 1px 0 #fff,0 14px 28px -16px rgba(0,0,0,.45)}" +
    "a:active{transform:translateY(1px)}" +
    "a:focus-visible{outline:2px solid #2563eb;outline-offset:2px}" +
    "a::after{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 38%,rgba(255,255,255,.75) 48%,transparent 58%)}" +
    "span{position:relative;z-index:1}" +
    ".wm{flex:none;font-weight:800;font-size:24px;letter-spacing:-.035em;line-height:1;white-space:nowrap}" +
    ".wm b{font-weight:800;color:#2563eb}" +
    ".act{flex:1;min-width:0;font-size:13px;font-weight:600;line-height:1.25;text-wrap:balance;padding-left:14px;border-left:1px solid rgba(0,0,0,.14)}" +
    ".end{flex:none;display:flex;align-items:center;gap:8px}" +
    ".p{font-weight:800;font-size:17px;white-space:nowrap}" +
    "svg{display:block;width:20px;height:20px}" +
    "svg path{fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}" +
    "a.dark{color:#fff;background:linear-gradient(160deg,#2b2f38 0%,#1a1d23 100%);border-color:rgba(255,255,255,.14);" +
    "box-shadow:inset 0 1px 0 rgba(255,255,255,.10),0 14px 30px -18px rgba(0,0,0,.65)}" +
    "a.dark::after{background:linear-gradient(105deg,transparent 38%,rgba(255,255,255,.10) 48%,transparent 58%)}" +
    "a.dark .wm b{color:#5c9dff}" +
    "a.dark .act{border-left-color:rgba(255,255,255,.18)}" +
    /* Šaurai vietai: PROVIN un cena augšā, sauklis zem tiem */
    "a.compact{display:grid;grid-template-columns:1fr auto;grid-template-rows:auto auto;row-gap:6px;padding:12px 14px;height:auto!important}" +
    "a.compact .wm{grid-column:1;grid-row:1;font-size:21px}" +
    "a.compact .end{grid-column:2;grid-row:1}" +
    "a.compact .act{grid-column:1/-1;grid-row:2;padding-left:0;border-left:0}";

  var LABEL = "Pilnīgākā auto vēstures pārbaude Eiropā";

  function num(v, min, max, def) {
    var n = parseInt(v, 10);
    return isFinite(n) && n >= min && n <= max ? n : def;
  }

  /** 17 zīmes, bez I/O/Q, ar burtiem un cipariem. */
  function isVin(v) {
    return /^[A-HJ-NPR-Z0-9]{17}$/.test(v) && /[A-Z]/.test(v) && /\d/.test(v);
  }

  /** VIN no publiski redzamā: adreses ceļa un lapas teksta aiz «VIN». */
  function findPublicVin() {
    var parts = decodeURIComponent(location.pathname).toUpperCase().split(/[^A-Z0-9]+/);
    for (var i = 0; i < parts.length; i++) if (isVin(parts[i])) return parts[i];
    var text = (document.body && document.body.innerText) || "";
    var m = text.toUpperCase().match(/VIN[^A-Z0-9]{0,12}([A-HJ-NPR-Z0-9]{17})(?![A-Z0-9])/);
    return m && isVin(m[1]) ? m[1] : "";
  }

  function buildHref(d) {
    var partner = (d.partner || "").trim();
    if (!/^ptr_[a-f0-9]{16}$/.test(partner)) return "";
    var vin = (d.vin || "").replace(/\s+/g, "").toUpperCase();
    if (!isVin(vin) && !d.plate) vin = findPublicVin();
    var plate = (d.plate || "").replace(/[\s-]+/g, "").toUpperCase();
    if (!isVin(vin) && !plate) return "";
    var q = new URLSearchParams();
    if (isVin(vin)) q.set("vin", vin);
    else q.set("plate", plate);
    q.set("url", location.href.split("#")[0]);
    ["title", "img", "year", "km", "fuel", "gear"].forEach(function (k) {
      if (d[k]) q.set(k, String(d[k]).slice(0, 300));
    });
    return ORIGIN + "/b/p/" + partner + "?" + q.toString();
  }

  function mount(host) {
    if (host.__provinBusiness) return;
    var d = host.dataset;
    var href = buildHref(d);
    if (!href) return;
    host.__provinBusiness = true;

    var root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    var style = document.createElement("style");
    style.textContent = CSS;
    var a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    /** PROVIN pusē sludinājuma adrese jāsalīdzina ar pilnu Referer (https -> https). */
    a.referrerPolicy = "no-referrer-when-downgrade";
    a.setAttribute("aria-label", "PROVIN - " + LABEL + ", 69,99 €");
    if (d.tone === "dark") a.className = "dark";
    var hDesk = num(d.height, 40, 120, 60);
    var hMob = num(d.heightMobile, 36, 120, hDesk);
    a.style.borderRadius = num(d.radius, 0, 40, 0) + "px";
    a.innerHTML =
      '<span class="wm">PRO<b>VIN</b></span>' +
      '<span class="act">' + LABEL + "</span>" +
      '<span class="end"><span class="p">69,99 €</span>' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></span>';
    root.appendChild(style);
    root.appendChild(a);

    var wm = a.querySelector(".wm"), act = a.querySelector(".act"), price = a.querySelector(".p");
    function lines() {
      var lh = parseFloat(getComputedStyle(act).lineHeight) || 16;
      return Math.round(act.getBoundingClientRect().height / lh);
    }
    function setK(k) {
      wm.style.fontSize = 24 * k + "px";
      act.style.fontSize = Math.max(11.5, 13 * k) + "px";
      price.style.fontSize = 17 * k + "px";
      a.style.gap = (k < 0.85 ? 10 : 14) + "px";
      a.style.paddingLeft = (k < 0.85 ? 14 : 18) + "px";
      a.style.paddingRight = (k < 0.85 ? 12 : 16) + "px";
      act.style.paddingLeft = (k < 0.85 ? 10 : 14) + "px";
    }
    /** Viena rinda kā partnera pogas: vispirms mazāks šrifts, divrindu izkārtojums tikai ļoti šaurā vietā. */
    function fit() {
      var w = host.getBoundingClientRect().width;
      if (!w) return;
      a.classList.remove("compact");
      a.style.height = (window.innerWidth < 576 ? hMob : hDesk) + "px";
      var k = 1;
      setK(k);
      while ((lines() > 2 || a.scrollWidth > a.clientWidth + 1) && k > 0.66) {
        k -= 0.03;
        setK(k);
      }
      if (lines() > 2 || a.scrollWidth > a.clientWidth + 1) {
        setK(1);
        a.classList.add("compact");
      }
    }
    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    if (window.ResizeObserver) new ResizeObserver(fit).observe(host);
  }

  /** Tas pats Inter 600/800 (mainīgais 100-900) no provin.lv, bez Google Fonts. */
  function ensureFont() {
    if (document.querySelector("style[data-provin-font]")) return;
    var base = ORIGIN + "/fonts/report-inter/";
    var latin =
      "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
    var latinExt =
      "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF";
    var css =
      "@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;" +
      "src:url(" +
      base +
      "inter-latin.woff2) format('woff2');unicode-range:" +
      latin +
      ";}" +
      "@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;" +
      "src:url(" +
      base +
      "inter-latin-ext.woff2) format('woff2');unicode-range:" +
      latinExt +
      ";}";
    var s = document.createElement("style");
    s.setAttribute("data-provin-font", "");
    s.textContent = css;
    document.head.appendChild(s);
  }

  function run() {
    var hosts = document.querySelectorAll("[data-provin-business]");
    if (!hosts.length) return;
    ensureFont();
    for (var i = 0; i < hosts.length; i++) mount(hosts[i]);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
  /** Lapas, kas sludinājumu ielādē vēlāk (SPA). */
  if (window.MutationObserver) {
    var t;
    new MutationObserver(function () {
      clearTimeout(t);
      t = setTimeout(run, 200);
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
})();
