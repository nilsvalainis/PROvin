/**
 * Servera PDF drukas «saplacināšana» (02.12.2026, Nils: printeris ilgi domā pēc katras lapas).
 *
 * Chromium/Skia katru `box-shadow` ar izpludinājumu (blur) PDF ieraksta kā rastra mīksto masku (SMask) visa
 * elementa izmērā ar 300 dpi. Lielās kartītes (`pdf-surface-card`) stiepjas pāri lapām, tāpēc katrā lapā bija
 * 1-3 lapas izmēra pelēktoņu maskas + caurspīdības grupas, ko printeris katrai lapai «saplacina».
 * Ēnas ir ļoti blāvas (0 1px 3px, 4-7% melns) un kartītēm jau ir 1px mala, tāpēc drukā tās noņemam.
 * Ēnas bez izpludinājuma (inset josla, gredzens ap punktu) ir vektori - tās paliek.
 * Ekrāna dizains un pārlūka priekšskatījums nemainās: tas notiek tikai servera PDF renderī.
 */

/**
 * Viens avots gan Node testiem, gan pārlūkam (page.evaluate) - parasts JS teksts, lai bundleris to nepārveido.
 * split: slāņi pa augšējā līmeņa komatiem; blur: 3. garums (offsetX offsetY blur spread); strip: tikai blur=0.
 */
const SHADOW_CORE_JS = `
function split(value) {
  var out = [], depth = 0, cur = "";
  for (var i = 0; i < value.length; i++) {
    var ch = value[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function blur(layer) {
  var noColor = layer.replace(/(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\\([^)]*\\)/gi, " ");
  var lengths = noColor.split(/\\s+/).filter(function (t) {
    return /^-?(?:\\d+\\.?\\d*|\\.\\d+)(?:px|pt|em|rem|mm|cm|in)?$/i.test(t);
  }).map(function (t) { return parseFloat(t); });
  return lengths.length >= 3 ? Math.abs(lengths[2]) : 0;
}
function strip(value) {
  var v = String(value == null ? "" : value).trim();
  if (!v || v === "none") return "none";
  var kept = split(v).filter(function (l) { return blur(l) === 0; });
  return kept.length ? kept.join(", ") : "none";
}
`;

const core = new Function(`${SHADOW_CORE_JS}; return { split: split, blur: blur, strip: strip };`)() as {
  split: (v: string) => string[];
  blur: (l: string) => number;
  strip: (v: string) => string;
};

/** Sadala `box-shadow` slāņos pa augšējā līmeņa komatiem (komati iekš `rgba(...)` netiek dalīti). */
export const splitBoxShadowLayers: (value: string) => string[] = core.split;
/** Izpludinājuma rādiuss slānim; 0, ja nav. */
export const boxShadowLayerBlurPx: (layer: string) => number = core.blur;
/** Atstāj tikai ēnas bez izpludinājuma; ja nekas nepaliek - `none`. */
export const stripBlurredBoxShadows: (value: string) => string = core.strip;

/**
 * Pārlūkā izpildāms skripts (page.evaluate): katram elementam ar izpludinātu ēnu uzliek inline
 * `box-shadow` ar `!important` (pārspēj arī esošos `!important` noteikumus). Atgriež mainīto elementu skaitu.
 */
export const REPORT_PDF_FLATTEN_SHADOWS_SCRIPT = `(function () {
${SHADOW_CORE_JS}
  var n = 0, all = document.querySelectorAll("*");
  for (var i = 0; i < all.length; i++) {
    var el = all[i], bs = getComputedStyle(el).boxShadow;
    if (!bs || bs === "none") continue;
    var next = strip(bs);
    if (next !== bs) { el.style.setProperty("box-shadow", next, "important"); n++; }
  }
  return n;
})()`;

/** Foto izšķirtspēja faktiskajā drukas izmērā; logotipi un zīmējumi (PNG/WebP) drīkst būt asāki. */
export const REPORT_PDF_PHOTO_PPI = 200;
export const REPORT_PDF_ART_PPI = 300;
/** A4 bez 12 mm malām (`@page` lib/pdf-running-page.ts) - platums, kādā Chromium drukā izkārto saturu. */
const REPORT_PDF_CONTENT_WIDTH_MM = 186;

/**
 * Pārlūkā izpildāms skripts (23.12): katru rastra attēlu pārzīmē tā faktiskajā drukas izmērā un bez alfa kanāla.
 *  - foto virs 200 ppi -> 200 ppi JPEG (tikai samazina);
 *  - PNG/WebP ar caurspīdību (logotipi, auto siluets) PDF dod mīksto masku, tāpēc tos uzliek uz tā paša fona, kas zem
 *    tiem redzams: tuvākā priekšteča krāsa vai vertikālais kartītes gradients (siluets joprojām stāv uz kartītes toņa).
 * IZKĀRTOJUMU TAS NEDRĪKST MAINĪT (23.12: 80+ foto atskaitē bildes izgāja no režģa un Chromium visu lapu samazināja, jo
 * attēliem ierakstīja ekrāna platumā izmērītus px). Tāpēc: mēra A4 satura platumā, elementam izmērus NEKAD neraksta
 * (pikseļus izvēlas ar tādu pašu proporciju, un dabisko izmēru saglabā `srcset` blīvums), un beigās salīdzina visu attēlu un
 * dokumenta izmērus - ja kaut viens mainījies, visus attēlus atliek atpakaļ.
 * Ko nevar droši noteikt (slīpi pagriezts attēls, bildes fons, cits gradients), atstāj, kā ir. Atgriež nomainīto skaitu.
 */
export const REPORT_PDF_FLATTEN_IMAGES_SCRIPT = `(async function () {
  var PHOTO = ${REPORT_PDF_PHOTO_PPI} / 96, ART = ${REPORT_PDF_ART_PPI} / 96, cache = new Map(), n = 0;
  function load(src) { return new Promise(function (ok) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { ok(null); }; im.src = src; }); }
  function hasAlpha(im, w, h) {
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data;
    for (var i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
    return false;
  }
  /* Fons zem attēla: {color} vai {box, stops} (tikai linear-gradient 180deg); null - nezināms. */
  function backdrop(el) {
    for (var p = el.parentElement; p; p = p.parentElement) {
      var cs = getComputedStyle(p), bi = cs.backgroundImage, bc = cs.backgroundColor;
      if (bi && bi !== "none") {
        var m = /^linear-gradient\\((?:180deg, )?(rgb\\(.*)\\)$/.exec(bi);
        if (!m || /rgba/.test(bi)) return null;
        var stops = m[1].split(/, (?=rgb)/).map(function (s) { var q = /^(rgb\\([^)]*\\))(?: ([\\d.]+)(%|px))?$/.exec(s); return q ? { c: q[1], v: q[2] ? +q[2] : null, px: q[3] === "px" } : null; });
        if (stops.indexOf(null) >= 0) return null;
        return { box: p.getBoundingClientRect(), stops: stops };
      }
      if (/^rgb\\(/.test(bc)) return { color: bc };
      if (!/^rgba\\(\\d+, \\d+, \\d+, 0\\)$/.test(bc) && bc !== "transparent") return null;
    }
    return { color: "rgb(255, 255, 255)" };
  }
  var els = Array.prototype.slice.call(document.querySelectorAll("img, image"));
  if (!els.length) return 0;
  var root = document.body, oldWidth = root.style.getPropertyValue("width"), oldPrio = root.style.getPropertyPriority("width"), undo = [];
  root.style.setProperty("width", "${REPORT_PDF_CONTENT_WIDTH_MM}mm", "important");
  function boxes() {
    var out = [document.documentElement.scrollWidth, document.documentElement.scrollHeight];
    els.forEach(function (e) { var b = e.getBoundingClientRect(); out.push(b.left, b.top, b.width, b.height); });
    return out;
  }
  try {
  var before = boxes();
  for (var i = 0; i < els.length; i++) {
    var el = els[i], svg = el.tagName.toLowerCase() === "image";
    var src = svg ? (el.getAttribute("href") || el.getAttribute("xlink:href") || "") : (el.getAttribute("src") || "");
    var kind = /^data:image\\/(jpe?g|png|webp|svg\\+xml)/i.exec(src);
    if (!kind) continue;
    /* SVG paliek vektors, izņemot zīmējumus ar opacity (furgona siluets) - tie dotu masku katram spīdumam. */
    var vec = /^svg/i.test(kind[1]);
    if (vec) {
      var body = src.slice(src.indexOf(",") + 1);
      try { body = /;base64,/i.test(src.slice(0, 60)) ? atob(body) : decodeURIComponent(body); } catch (e) { continue; }
      if (!/opacity=/.test(body)) continue;
    }
    var r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (!cache.has(src)) cache.set(src, await load(src));
    var im = cache.get(src);
    if (!im || !im.naturalWidth) continue;
    var nw = im.naturalWidth, nh = im.naturalHeight, fit = svg ? "contain" : getComputedStyle(el).objectFit;
    /* Par 90 grādiem pagriezts SVG attēls (lakas karte): platums un augstums uz lapas ir samainīti. */
    var ctm = svg && el.getScreenCTM(), turned = !!ctm && (Math.abs(ctm.b) > 0.001 || Math.abs(ctm.c) > 0.001);
    var quarter = turned && Math.abs(ctm.a) < 0.001 && Math.abs(ctm.d) < 0.001;
    var sx = (quarter ? r.height : r.width) / nw, sy = (quarter ? r.width : r.height) / nh;
    var scale = fit === "cover" ? Math.max(sx, sy) : fit === "contain" || fit === "scale-down" ? Math.min(sx, sy) : Math.max(sx, sy);
    var jpeg = /^jpe?g$/i.test(kind[1]);
    var k = Math.min(vec ? 8 : 1, scale * (jpeg ? PHOTO : ART)), w = Math.max(1, Math.round(nw * k)), h = Math.max(1, Math.round(nh * k));
    var alpha = vec || !jpeg && hasAlpha(im, Math.min(nw, 200), Math.min(nh, 200)), bg = null;
    if (alpha) {
      if (turned && !quarter) continue;
      bg = backdrop(el);
      /* Pagrieztam der tikai vienkrāsains fons - gradienta virziens attēla koordinātēs būtu cits. */
      if (!bg || (turned && !bg.color)) continue;
    } else if (k > 0.92) continue;
    /* Proporcijai jāpaliek (apaļots augstums daudzos foto sakrātos līdz citam lapas lūzumam): tuvumā meklē precīzāko platumu. */
    for (var e = 0, bestE = 1, w0 = w, more = Math.max(4, Math.min(48, w0 * 0.07)); e <= more && (vec || w0 + e < nw); e++) {
      var hh = (w0 + e) * nh / nw, err = Math.abs(Math.round(hh) - hh) / hh;
      if (Math.round(hh) > 0 && err < bestE - 1e-9) { bestE = err; w = w0 + e; h = Math.round(hh); }
    }
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var x = c.getContext("2d", { alpha: false });
    x.fillStyle = "#fff";
    if (bg && bg.color) x.fillStyle = bg.color;
    else if (bg) {
      var top = r.top + (r.height - nh * scale) / 2, u = w / (nw * scale), y0 = (bg.box.top - top) * u, H = bg.box.height * u;
      var g = x.createLinearGradient(0, y0, 0, y0 + H), last = bg.stops.length - 1;
      bg.stops.forEach(function (s, j) { var o = s.v === null ? j / last : s.px ? s.v / bg.box.height : s.v / 100; g.addColorStop(Math.max(0, Math.min(1, o)), s.c); });
      x.fillStyle = g;
    }
    x.fillRect(0, 0, w, h);
    x.imageSmoothingQuality = "high";
    x.drawImage(im, 0, 0, w, h);
    var out = jpeg ? c.toDataURL("image/jpeg", 0.85) : c.toDataURL("image/png");
    if (!alpha && out.length >= src.length) continue;
    if (svg) {
      undo.push([el, "href", el.getAttribute("href")], [el, "xlink:href", el.getAttribute("xlink:href")]);
      el.setAttribute("href", out); el.removeAttribute("xlink:href");
    } else {
      undo.push([el, "srcset", el.getAttribute("srcset")], [el, "src", src]);
      /* srcset ar blīvumu: attēla dabiskais izmērs CSS acīs paliek nw x nh, lai gan pikseļu ir mazāk. */
      el.removeAttribute("src");
      el.setAttribute("srcset", out + " " + w / nw + "x");
      await el.decode().catch(function () {});
    }
    n++;
  }
  var after = boxes();
  if (after.some(function (v, q) { return Math.abs(v - before[q]) > 1; })) {
    for (var z = undo.length - 1; z >= 0; z--) { if (undo[z][2] === null) undo[z][0].removeAttribute(undo[z][1]); else undo[z][0].setAttribute(undo[z][1], undo[z][2]); }
    await Promise.all(els.map(function (e) { return e.decode ? e.decode().catch(function () {}) : null; }));
    return -n;
  }
  return n;
  } finally {
    if (oldWidth) root.style.setProperty("width", oldWidth, oldPrio); else root.style.removeProperty("width");
  }
})()`;
