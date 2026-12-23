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
