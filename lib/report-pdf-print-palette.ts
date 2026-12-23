/**
 * Atskaišu drukas palete (Nils 23.12.2026: rozā ēna ap tekstu izdrukā, printeris ilgi domā).
 *
 * Kāpēc: zilganpelēku tekstu (#0f172a, #64748b …) printeris jauc no vairākām tintēm, un, ja plates nav precīzi viena uz
 * otras, ap burtiem paliek krāsaina ēna. Tīri melnu un neitrāli pelēku (R=G=B) tekstu drukā ar melno. Savukārt
 * rgba / opacity / izpludinātas ēnas PDF kļūst par caurspīdības grupām un maskām, ko printeris katrai lapai saplacina.
 *
 * Viens solis pāri gatavajam HTML (CSS bloki, `style`, SVG atribūti), nevis labojumi simtiem vietu:
 *  - pamatteksts, virsraksti, skaitļi -> #000; sekundārais teksts -> neitrāli pelēks, ne gaišāks par #595959;
 *  - zilganpelēkas līnijas, ikonas un laukumi -> tikpat gaišs neitrāls pelēks;
 *  - rgba / #rrggbbaa / fill-opacity -> tā pati krāsa, jau sajaukta ar balto fonu; izpludinātas ēnas -> nekas;
 *  - gradients kartītei ar rāmi: `background-origin:border-box` + `no-repeat`. Citādi Chromium to atkārto zem 1 px rāmja un
 *    visu kartīti ieraksta kā rastra flīzi (bitkarte iekš Pattern), nevis kā vienu vektoru gradientu.
 * Krāsas ar nozīmi (avotu punkti, karogi, grafiki, brīdinājuma toņi, logotipi) paliek. Solis ir idempotents.
 *
 * Ko ar automātiku droši nevar (opacity grupai, filter, mask, caurspīdīgs gradients), noķer `lintPdfPrintHtml` CI testā.
 */
import { boxShadowLayerBlurPx, splitBoxShadowLayers, stripBlurredBoxShadows } from "@/lib/report-pdf-print-flatten";

type Rgba = [number, number, number, number];

/** Gaišākais atļautais teksta pelēkais (7:1 pret baltu). */
export const PDF_PRINT_TEXT_SECONDARY = "#595959";
export const PDF_PRINT_TEXT_MID = "#404040";
export const PDF_PRINT_TEXT = "#000000";

/** Gaiši zilie laukumi, kas nes nozīmi (nobraukuma avots, zīmola akcents), nevis pelēks fons. */
const KEEP = new Set(["#e8f1fc", "#e8f0fa", "#eaf1fe", "#e8eef8", "#d7e4f5", "#e7f6fb", "#f0f6fc"]);

const COLOR_RE = /#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^()]*\)/gi;

const hex2 = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");
const toHex = (r: number, g: number, b: number) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
}

/** `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, `rgb(r g b / a)`, `hsl()`; citādi `null`. */
export function parseCssColor(raw: string): Rgba | null {
  const s = raw.trim().toLowerCase();
  const h = s.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/)?.[1];
  if (h) {
    const x = h.length <= 4 ? [...h].map((c) => c + c).join("") : h;
    const v = [0, 2, 4, 6].map((i) => parseInt(x.slice(i, i + 2) || "ff", 16));
    return [v[0]!, v[1]!, v[2]!, v[3]! / 255];
  }
  const m = s.match(/^(rgb|hsl)a?\(([^()]*)\)$/);
  if (!m) return null;
  const parts = m[2]!.split(/[\s,/]+/).filter(Boolean);
  const n = parts.map((p) => (p.endsWith("%") ? parseFloat(p) / 100 : parseFloat(p)));
  if (n.length < 3 || n.some(Number.isNaN)) return null;
  const a = n[3] ?? 1;
  if (m[1] === "hsl") return [...hslToRgb(n[0]!, n[1]!, n[2]!), a];
  const ch = (i: number) => (parts[i]!.endsWith("%") ? n[i]! * 255 : n[i]!);
  return [ch(0), ch(1), ch(2), a];
}

const overWhite = ([r, g, b, a]: Rgba): Rgba => [r * a + 255 * (1 - a), g * a + 255 * (1 - a), b * a + 255 * (1 - a), 1];

/** Tikpat gaišs neitrāls pelēks (0-255). */
function grayLevel(r: number, g: number, b: number): number {
  const lin = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return Math.round(255 * (y <= 0.0031308 ? 12.92 * y : 1.055 * y ** (1 / 2.4) - 0.055));
}

/** Pelēks ar zilganu (vai tikko manāmu) nokrāsu, nevis krāsa ar nozīmi. */
function isInkGray(r: number, g: number, b: number): boolean {
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  if (chroma <= 6) return true;
  if (!(r <= g + 1 && g <= b + 1)) return false;
  return chroma <= (Math.max(r, g, b) >= 0xc0 ? 24 : 40);
}

/**
 * Slīps svītrojums laukuma fonam (`background:` daļa). `repeating-linear-gradient` PDF ir funkciju gradients (ShadingType 1),
 * ko printeris rēķina katram punktam; šis ir viena resna raustīta vektoru līnija.
 */
export function pdfHatchCssImage(color: string): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='900' height='28'><path d='M-30 14H940' transform='skewX(-35)' stroke='${color}' stroke-width='28' stroke-dasharray='1.2 3.7' fill='none'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/%20/g, " ").replace(/%3D/g, "=").replace(/%3A/g, ":").replace(/%2F/g, "/").replace(/'/g, "%27").replace(/\(/g, "%28").replace(/\)/g, "%29")}") 0 0 no-repeat`;
}

/**
 * Svītrojums SVG kontūrā: viena resna raustīta līnija zem clip-path. `<pattern>` Chromium PDF ieraksta kā bitkarti
 * (ar tukšām spraugām - arī ar mīksto masku); šis paliek vektors, un spraugās redzams zīmējums zem tā.
 * `area` - svītrojuma centrs un rādiuss; noklusējums ir auto siluets 180x270.
 */
export function hatchInShapeSvg(
  id: string,
  shape: string,
  color: string,
  on: number,
  off: number,
  area: { cx: number; cy: number; r: number } = { cx: 90, cy: 135, r: 200 },
): string {
  const f = (n: number) => String(Math.round(n * 10) / 10);
  const { cx, cy, r } = area;
  return `<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})"><path d="M${f(cx - r)} ${f(cy)}H${f(cx + r)}" transform="rotate(38 ${f(cx)} ${f(cy)})" fill="none" stroke="${color}" stroke-width="${f(2 * r)}" stroke-dasharray="${on} ${off}"/></g>`;
}

type Role = "text" | "paint";

/** Viena krāsa -> drukas krāsa (bez alfa). Nezināmu pierakstu atstāj. */
export function printColor(raw: string, role: Role, extraAlpha = 1): string {
  const c = parseCssColor(raw);
  if (!c) return raw;
  const [r, g, b] = overWhite([c[0], c[1], c[2], c[3] * extraAlpha]);
  const opaque = c[3] * extraAlpha >= 0.999;
  if (opaque && KEEP.has(toHex(r, g, b))) return raw;
  // Nokrāsu vērtē pirms sajaukšanas: 6% zils laukums grafikā ir zils, nevis pelēks.
  if (!isInkGray(c[0], c[1], c[2])) return opaque ? raw : toHex(r, g, b);
  const v = grayLevel(r, g, b);
  if (role === "text") {
    if (toHex(r, g, b) === PDF_PRINT_TEXT_MID) return raw;
    if (v <= 0x48) return PDF_PRINT_TEXT;
    if (v <= 0x58) return PDF_PRINT_TEXT_MID;
    // Gaišāks par #ccc ir balts / gaišs teksts uz tumša fona.
    if (v <= 0xcc) return PDF_PRINT_TEXT_SECONDARY;
  }
  const gray = v <= 0x30 ? PDF_PRINT_TEXT : toHex(v, v, v);
  // Jau neitrāla krāsa (`#fff`) paliek tajā pašā pierakstā.
  return opaque && gray === toHex(r, g, b) ? raw : gray;
}

const mapColors = (value: string, role: Role) =>
  value.replace(/url\([^)]*\)|"[^"]*"|'[^']*'|#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^()]*\)/gi, (m) => (/^(?:url|["'])/i.test(m) ? m : printColor(m, role)));

type Decl = { prop: string; value: string };

const ICON_SEL = /(^|[\s,>+~])(svg|path|circle|rect|line|polyline)\b|ico|__ic\b|-ic\b|-dot|::marker/i;
const TEXT_SEL = /(^|[\s,>+~])(text|tspan)\b|-text\b|-label\b|-lbl\b|-unit\b/i;

const NO_VARS: ReadonlySet<string> = new Set();
/** CSS mainīgie, ko kaut kur lieto kā teksta krāsu (`color:var(--t6-muted)`), arī paši jāpārkrāso kā teksts. */
const textVarNames = (css: string): Set<string> => new Set([...css.matchAll(/(?:^|[;{\s"])color\s*:\s*var\(\s*(--[\w-]+)/gi)].map((m) => m[1]!));

/** Viena CSS kārtula (vai `style` atribūts): deklarācijas ar kontekstu, vai elements ir teksts vai ikona. */
function printDecls(decls: Decl[], selector: string, textVars: ReadonlySet<string> = NO_VARS): Decl[] {
  const icon = ICON_SEL.test(selector) && !TEXT_SEL.test(selector);
  const textFill = TEXT_SEL.test(selector) || decls.some((d) => /^font(?:-size|-weight)?$/.test(d.prop));
  const out: Decl[] = [];
  for (const d of decls) {
    const p = d.prop.toLowerCase();
    if (p === "color") out.push({ ...d, value: mapColors(d.value, icon ? "paint" : "text") });
    else if (p === "fill") out.push({ ...d, value: mapColors(d.value, textFill && !icon ? "text" : "paint") });
    else if (p === "box-shadow" || (p.startsWith("--") && /shadow/.test(p))) {
      const imp = /!important/i.test(d.value) ? "!important" : "";
      const bare = d.value.replace(/!important/gi, "").trim();
      out.push({ ...d, value: /var\(/.test(bare) ? d.value : mapColors(stripBlurredBoxShadows(bare), "paint") + imp });
    } else if (textVars.has(d.prop)) out.push({ ...d, value: mapColors(d.value, "text") });
    else {
      out.push({ ...d, value: mapColors(d.value, "paint") });
      if (/^background(?:-image)?$/.test(p) && /gradient\(/i.test(d.value)) {
        const imp = /!important/i.test(d.value) ? "!important" : "";
        out.push({ prop: "background-origin", value: `border-box${imp}` }, { prop: "background-repeat", value: `no-repeat${imp}` });
      }
    }
  }
  return out;
}

const splitDecl = (raw: string): Decl | null => {
  const i = raw.indexOf(":");
  const prop = raw.slice(0, i).trim();
  return i > 0 && /^[-\w]+$/.test(prop) ? { prop, value: raw.slice(i + 1).trim() } : null;
};

/** Sadala pa `;` ārpus iekavām un pēdiņām (data: URI, `content:";"`). */
function splitDecls(body: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let at = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!;
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === ";" && depth === 0) {
      out.push(body.slice(at, i));
      at = i + 1;
    }
  }
  out.push(body.slice(at));
  return out;
}

export type PdfCssRule = { selector: string; /** Ārējie `@media` u.c. */ context: string; decls: Decl[] };

/** Vienkāršs CSS staigātājs mūsu pašu ģenerētajam CSS: katrai kārtulai izsauc `fn`, atgriež jauno CSS bez komentāriem. */
function walkCss(css: string, fn: (rule: PdfCssRule) => Decl[]): string {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, "");
  type Frame = { selector: string; items: (string | Decl)[] };
  const root: Frame = { selector: "", items: [] };
  const stack = [root];
  let buf = "";
  let quote = "";
  let depth = 0;
  const flush = () => {
    const top = stack[stack.length - 1]!;
    if (buf.trim()) top.items.push(splitDecl(buf) ?? `${buf.trim()};`);
    buf = "";
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quote) {
      buf += ch;
      if (ch === "\\") buf += src[++i] ?? "";
      else if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && ch === "{") {
      stack.push({ selector: buf.trim().replace(/\s+/g, " "), items: [] });
      buf = "";
    } else if (depth === 0 && ch === "}") {
      flush();
      const f = stack.length > 1 ? stack.pop()! : root;
      const context = stack.map((x) => x.selector).filter(Boolean).join(" ");
      const decls = f.items.filter((x): x is Decl => typeof x !== "string");
      const next = decls.length ? fn({ selector: f.selector, context, decls }).map((d) => `${d.prop}:${d.value};`).join("") : "";
      const inner = next + f.items.filter((x): x is string => typeof x === "string").join("\n");
      stack[stack.length - 1]!.items.push(`${f.selector}{${inner}}`);
    } else if (depth === 0 && ch === ";") flush();
    else buf += ch;
  }
  flush();
  return root.items.map((x) => (typeof x === "string" ? x : `${x.prop}:${x.value};`)).join("\n");
}

/** «Izvilkums» ūdenszīme stāv VIRS teksta - necaurspīdīga tā aizsegtu saturu, tāpēc vienīgais izņēmums. */
const WATERMARK_SEL = /izvilkums-wm/;

export const applyPrintPaletteToCss = (css: string, textVars: ReadonlySet<string> = textVarNames(css)): string =>
  walkCss(css, (r) => (WATERMARK_SEL.test(r.selector) ? r.decls : printDecls(r.decls, r.selector, textVars)));

const TAG_RE = /<(\/?)([a-z][\w-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/gi;
const attrOf = (attrs: string, name: string) => attrs.match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, "i"))?.[1];
const setAttr = (attrs: string, name: string, v: string | null) =>
  attrs.replace(new RegExp(`(\\s${name}\\s*=\\s*)"[^"]*"`, "i"), (_m, pre: string) => (v === null ? "" : `${pre}"${v}"`));

/** Zīmola logotipus nepārkrāso (arī tumši zilos). */
const LOGO_RE = /logo|brand|wordmark|flag/i;

function printAttrs(tag: string, attrs: string): string {
  let a = attrs;
  const text = /^(?:text|tspan)$/i.test(tag);
  const cls = attrOf(a, "class") ?? "";
  // Grupas opacity drīkst ielikt krāsā tikai tad, ja krāsa stāv uz pašas grupas (režģa līnijas).
  const group = /^(?:svg|image|use)$/i.test(tag);
  const style = attrOf(a, "style");
  if (style) {
    const decls = splitDecls(style).map(splitDecl).filter((d): d is Decl => !!d);
    if (decls.length) a = setAttr(a, "style", printDecls(decls, text ? "text" : `.${cls}`).map((d) => `${d.prop}:${d.value}`).join(";"));
  }
  const num = (n: string) => {
    const v = parseFloat(attrOf(a, n) ?? "");
    return Number.isFinite(v) ? v : 1;
  };
  const all = group ? 1 : num("opacity");
  let merged = !/^g$/i.test(tag) || parseCssColor(attrOf(a, "stroke") ?? attrOf(a, "fill") ?? "") !== null;
  for (const [name, op] of [["fill", "fill-opacity"], ["stroke", "stroke-opacity"], ["stop-color", "stop-opacity"], ["color", ""]] as const) {
    const v = attrOf(a, name);
    const alpha = (op ? num(op) : 1) * (op === "stop-opacity" ? 1 : all);
    if (v && v !== "none") {
      if (parseCssColor(v)) {
        a = setAttr(a, name, printColor(v, text && name === "fill" ? "text" : "paint", alpha));
        if (op) a = setAttr(a, op, null);
      } else if (alpha !== 1) merged = false;
    }
  }
  if (all !== 1 && merged) a = setAttr(a, "opacity", null);
  return a;
}

const DONE_MARK = '<meta name="provin-print-palette" content="1"/>';

/** Gatavais atskaites HTML -> drukai drošas krāsas. `<script>` saturu un logotipu SVG neaiztiek. */
export function applyPdfPrintPalette(html: string): string {
  // Otrreiz nepārkrāso: jau sajaukts gaiši zils laukums (6% zils) citādi kļūtu pelēks.
  if (html.includes(DONE_MARK)) return html;
  let logoDepth = 0;
  const textVars = textVarNames(html);
  return html
    .split(/(<style\b[^>]*>[\s\S]*?<\/style>|<script\b[^>]*>[\s\S]*?<\/script>)/gi)
    .map((part) => {
      if (/^<script/i.test(part)) return part;
      const style = part.match(/^(<style\b[^>]*>)([\s\S]*)(<\/style>)$/i);
      if (style) return /data-provin-inter/.test(style[1]!) ? part : `${style[1]}${applyPrintPaletteToCss(style[2]!, textVars)}${style[3]}`;
      return part.replace(TAG_RE, (all, close: string, tag: string, attrs: string, self: string) => {
        const isSvg = tag.toLowerCase() === "svg";
        if (close) {
          if (isSvg && logoDepth) logoDepth--;
          return all;
        }
        if (isSvg && !self && (logoDepth || LOGO_RE.test(attrOf(attrs, "class") ?? "") || LOGO_RE.test(attrOf(attrs, "aria-label") ?? ""))) logoDepth++;
        if (logoDepth || !attrs.trim()) return all;
        const next = printAttrs(tag, attrs);
        return next === attrs ? all : `<${tag}${next}${self ? "/" : ""}>`;
      });
    })
    .join("")
    .replace(/<\/head>/i, `${DONE_MARK}</head>`);
}

export type PdfPrintFinding = { rule: "alpha" | "opacity" | "effect" | "shadow" | "gradient" | "ink-text" | "light-text"; text: string };

const SCREEN_ONLY = /no-print|izvilkums-wm|@media[^{]*\bscreen\b|pdf-print-chrome|pdf-print-ink-banner|:hover/i;

/** Drukas sargs: kas gatavajā HTML joprojām radītu caurspīdību, rastra slāni vai krāsainu teksta tinti. */
export function lintPdfPrintHtml(html: string): PdfPrintFinding[] {
  const out: PdfPrintFinding[] = [];
  const textVars = textVarNames(html);
  const check = (decls: Decl[], where: string, isText = false) => {
    const textRule = isText || TEXT_SEL.test(where) || decls.some((d) => /^font(?:-size|-weight)?$/.test(d.prop));
    for (const { prop, value } of decls) {
      const p = prop.toLowerCase();
      const v = value.replace(/!important/gi, "").replace(/url\([^)]*\)/gi, "").trim();
      const text = `${where} { ${p}:${v.slice(0, 120)} }`;
      if (/opacity$/.test(p) && parseFloat(v) !== 1) out.push({ rule: "opacity", text });
      if (/^(?:-webkit-)?(?:filter|backdrop-filter|mix-blend-mode|background-blend-mode|mask(?:-image)?)$/.test(p) && !/^(?:none|normal)$/.test(v)) out.push({ rule: "effect", text });
      if (/shadow/.test(p) && !/var\(/.test(v) && splitBoxShadowLayers(v).some((l) => boxShadowLayerBlurPx(l) > 0)) out.push({ rule: "shadow", text });
      if (/repeating-(?:linear|radial)|gradient\([^;]*\btransparent\b/.test(v)) out.push({ rule: "gradient", text });
      for (const c of v.match(COLOR_RE) ?? []) {
        const rgba = parseCssColor(c);
        if (!rgba) continue;
        if (rgba[3] < 0.999) out.push({ rule: "alpha", text });
        const isTextColor = textVars.has(prop) ? true : p === "color" ? !ICON_SEL.test(where) || TEXT_SEL.test(where) : p === "fill" && textRule && !ICON_SEL.test(where.replace(TEXT_SEL, ""));
        if (!isTextColor || !isInkGray(rgba[0], rgba[1], rgba[2])) continue;
        const [r, g, b] = rgba;
        if (r !== g || g !== b) out.push({ rule: "ink-text", text });
        else if (r > 0x59 && r <= 0xcc) out.push({ rule: "light-text", text });
      }
    }
  };
  for (const m of html.matchAll(/<style\b(?![^>]*data-provin-inter)[^>]*>([\s\S]*?)<\/style>/gi))
    walkCss(m[1]!, (r) => {
      if (!SCREEN_ONLY.test(`${r.context} ${r.selector}`)) check(r.decls, r.selector);
      return r.decls;
    });
  const body = html.replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, "");
  for (const m of body.matchAll(TAG_RE)) {
    if (m[1]) continue;
    const [tag, attrs] = [m[2]!, m[3]!];
    const where = `<${tag} class="${attrOf(attrs, "class") ?? ""}">`;
    const isText = /^(?:text|tspan)$/i.test(tag);
    const style = attrOf(attrs, "style");
    if (style) check(splitDecls(style).map(splitDecl).filter((d): d is Decl => !!d), where, isText);
    check(
      ["fill", "stroke", "stop-color", "opacity", "fill-opacity", "stroke-opacity", "stop-opacity", "filter", "mask"].flatMap((n) => {
        const v = attrOf(attrs, n);
        return v === undefined ? [] : [{ prop: n, value: v.startsWith("url(") && (n === "mask" || n === "filter") ? "url" : v }];
      }),
      where,
      isText,
    );
  }
  return out;
}
