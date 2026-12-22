// CSDD markas un modeļa atrašana no brīvā teksta («V60 2.0 D4 Summum» -> VOLVO V60). Bez IO; viens un tas pats kods serverim
// (lib/iriss-csdd-catalog.ts, pirms pieprasījuma) un CSDD formai (waybill-adapter.cjs, saņem caur h.models). Testi: lib/iriss-csdd-models.test.ts.
// Rezultāts: "sure" (drīkst izrakstīt), "choose" (cilvēks izvēlas no 2-3 kandidātiem), "none" (sarakstā nav nekā līdzīga).
// Drošs ir TIKAI: precīzs nosaukums, cilvēka vai iepriekšējas pavadzīmes apstiprināts, vai saīsināts, ja nomesti tikai zināmi
// dzinēja un komplektācijas vārdi un sarakstā nav cita modeļa ar kādu no šiem vārdiem. Viss pārējais ir jautājums cilvēkam.

/** @typedef {{ id: string, name: string }} CsddOption */
/** @typedef {{ makeId: string, make: string, modelId: string, model: string }} CsddModelChoice */
/** @typedef {{ status: "sure" | "choose" | "none", choice: CsddModelChoice | null, candidates: CsddModelChoice[], make: CsddOption | null, how: string }} CsddModelMatch */

/** Salīdzināšanai: bez diakritikas, atstarpēm un defisēm ("T-ROC" = "T ROC", "ŠKODA" = "SKODA"). */
export function compactName(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/** Vienas markas nosaukumi. Pirmais, kas CSDD sarakstā ir tieši viens, uzvar (tur ir gan «MERCEDES BENZ», gan «MERCEDES»). */
const MAKE_ALIASES = [
  [["MERCEDESBENZ"], ["MERCEDES", "MB"]],
  [["VW", "VOLKSWAGEN"]],
];

function makeNameTiers(raw) {
  const c = compactName(raw);
  return MAKE_ALIASES.find((tiers) => tiers.flat().includes(c)) || [[c]];
}

/** Komplektācija, dzinēja veids, piedziņa un kārba: nomest drīkst, ja sarakstā nav modeļa ar šo vārdu. */
export const TRIM_WORDS = new Set(
  [
    "EDITION", "SPORT", "SPORTLINE", "LINE", "RLINE", "MSPORT", "SLINE", "AMG", "AMGLINE", "4MATIC", "XDRIVE", "SDRIVE",
    "QUATTRO", "4MOTION", "AWD", "4WD", "2WD", "4X4", "FWD", "RWD", "AUTOMATIC", "AUTOMATIK", "AUTO", "AUT", "AT", "MT", "DSG",
    "STEPTRONIC", "TIPTRONIC", "STRONIC", "GEARTRONIC", "MOMENTUM", "INSCRIPTION", "SUMMUM", "KINETIC", "RDESIGN",
    "COMFORTLINE", "HIGHLINE", "TRENDLINE", "ELEGANCE", "AVANTGARDE", "LUXURY", "BUSINESS", "PREMIUM", "EXCLUSIVE", "EXECUTIVE",
    "TDI", "TSI", "D4D", "TFSI", "FSI", "CDI", "CRDI", "HDI", "DCI", "TDCI", "JTD", "BLUETEC", "BLUEMOTION", "BLUEHDI",
    "HYBRID", "PHEV", "PLUGIN", "ETRON", "DIESEL", "BENZIN", "PETROL", "GTD", "TURBO", "BITURBO", "FACELIFT", "LCI",
    "FULL", "FULLOPTION", "PANORAMA", "NAVI", "LED", "PLUS", "PRO", "STYLE", "DESIGN", "LIFE", "ACTIVE", "BASE",
  ].map(compactName),
);

/** Mercedes klases burti («E 350» -> «E350»). */
const MB_CLASS = "A|B|C|E|S|G|V|X|CL|CLA|CLK|CLS|GL|GLA|GLB|GLC|GLE|GLK|GLS|ML|SL|SLC|SLK|R";
const MB_CLASS_RE = new RegExp(`^(${MB_CLASS})$`);
const MB_GLUED_RE = new RegExp(`^((?:${MB_CLASS})\\d{2,3})([A-Z]{2,}|4MATIC)$`);
const BMW_SERIES_RE = /^\d(ER|SERIES|SERIE|SERIJA)$/;

const isMercedes = (mk) => MAKE_ALIASES[0].flat().includes(mk);

/** Nekad nav modeļa nosaukuma daļa: tilpums, gads, jauda, Volvo dzinēja kods. */
function isEngineOrYear(token, mk) {
  const t = compactName(token);
  if (/^\d[.,]\d+L?$/i.test(token) || /^(19|20)\d{2}$/.test(t) || /^\d{2,4}(KW|PS|ZS|HP|BHP|CV)$/.test(t)) return true;
  return mk === "VOLVO" && /^[DTB]\d$/.test(t);
}

function isTrim(token, mk) {
  const t = compactName(token);
  return !t || TRIM_WORDS.has(t) || isEngineOrYear(token, mk) || (isMercedes(mk) && t === "T") || (mk === "BMW" && /^[XS]DRIVE\d{2}[A-Z]?$/.test(t));
}

const words = (s) => String(s || "").toUpperCase().trim().split(/\s+/).filter(Boolean);

/** Modeļa teksta vārdi CSDD pierakstā: «E 350CDI» -> E350 CDI; «3ER 325D» -> 325D; «E-KLASSE E350» -> E350. */
function modelWords(rest, mk) {
  let t = words(rest);
  if (isMercedes(mk)) {
    const out = [];
    for (let i = 0; i < t.length; i++) {
      const joined = MB_CLASS_RE.test(compactName(t[i])) && /^\d{2,3}[A-Z]*$/.test(t[i + 1] || "") ? compactName(t[i]) + t[++i] : t[i];
      const glued = MB_GLUED_RE.exec(joined);
      out.push(...(glued ? [glued[1], glued[2]] : [joined]));
    }
    t = out;
    if (t.length > 1 && /^[A-Z]{1,3}(KLASSE|CLASS|KLASE)$/.test(compactName(t[0]))) t = t.slice(1);
  }
  if (mk === "BMW" && t.length > 1) {
    if (BMW_SERIES_RE.test(compactName(t[0]))) t = t.slice(1);
    else if (/^\d$/.test(t[0]) && /^(ER|SERIES|SERIE|SERIJA)$/.test(compactName(t[1])) && t.length > 2) t = t.slice(2);
  }
  return t;
}

/**
 * Marka: garākais teksta sākums, kas CSDD sarakstā ir tieši viens nosaukums.
 * @param {CsddOption[]} makes
 * @returns {{ make: CsddOption | null, rest: string, ambiguous: string }}
 */
export function matchCsddMake(makes, text) {
  let tokens = words(text);
  if (tokens[0] === "TESTS") tokens = tokens.slice(1);
  // «3ER 325D» bez markas: sērijas apzīmējums ir tikai BMW.
  if (tokens.length && /^\d-?(ER|SERIES)$/.test(tokens[0])) tokens = ["BMW", ...tokens];
  for (let k = tokens.length - 1; k >= 1; k--) {
    const raw = tokens.slice(0, k).join(" ");
    for (const names of makeNameTiers(raw)) {
      const hits = uniqueById(makes.filter((o) => o.id && names.includes(compactName(o.name))));
      if (hits.length === 1) return { make: hits[0], rest: tokens.slice(k).join(" "), ambiguous: "" };
      if (hits.length > 1) return { make: null, rest: "", ambiguous: raw };
    }
  }
  return { make: null, rest: "", ambiguous: "" };
}

function uniqueById(opts) {
  return [...new Map(opts.map((o) => [o.id, o])).values()];
}

/** Vai visi `needle` burti šādā secībā ir `hay` («IX40» -> «IXXDRIVE40»). */
function isSubsequence(needle, hay) {
  let i = 0;
  for (const ch of hay) if (ch === needle[i]) i += 1;
  return i === needle.length;
}

/** Ja uzrakstīts tikai saimes nosaukums («BMW iX»), rāda visu saimi, nevis trīs nejaušus. */
const FAMILY_LIMIT = 8;

/** Līdzīgākie modeļi cilvēka izvēlei. Nekad netiek izmantots automātiskai izrakstīšanai. */
function similarModels(opts, tokens, mk, limit = 3) {
  const first = compactName(tokens[0]);
  // Sērija vai klase, ja paša koda sarakstā nav: «325D» -> «3ER», «E350» -> «E-KLASSE».
  const series = mk === "BMW" && /^\d{3}/.test(first) ? ["ER", "SERIES", "SERIE", "SERIJA"].map((x) => first[0] + x) : [];
  const cls = isMercedes(mk) ? /^([A-Z]{1,3})\d/.exec(first)?.[1] : "";
  const families = [...series, ...(cls ? [`${cls}KLASSE`, `${cls}CLASS`, `${cls}KLASE`] : [])];
  const typed = [...new Set([compactName(tokens.join("")), compactName(tokens.slice(0, 2).join("")), first])].filter((q) => q.length >= 2);
  // «iX» ir IX XDRIVE40 un IX M60, nevis IX3.
  const family = opts.filter((o) => compactName(words(o.name)[0]) === first && words(o.name).length > 1);
  if (tokens.length === 1 && family.length && !opts.some((o) => compactName(o.name) === first)) {
    return [...family].sort((a, b) => a.name.localeCompare(b.name)).slice(0, FAMILY_LIMIT);
  }
  const score = (name) => {
    const b = compactName(name);
    let best = families.includes(b) ? 60 : 0;
    for (const q of typed) {
      if (b[0] !== q[0]) continue;
      const digits = q.replace(/\D/g, "");
      let s = 0;
      if (b === q) s = 100;
      else if (b.startsWith(q)) s = 80;
      else if (q.startsWith(b) && b.length >= 2) s = 70 + b.length;
      else if (isSubsequence(q, b)) s = digits && digits === b.replace(/\D/g, "") ? 78 : 65;
      else if (digits.length >= 2 && digits === b.replace(/\D/g, "")) s = 50;
      best = Math.max(best, s ? s - Math.abs(b.length - q.length) / 10 : 0);
    }
    return best;
  };
  return opts
    .map((o) => ({ o, s: score(o.name) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.o.name.localeCompare(b.o.name))
    .slice(0, limit)
    .map((x) => x.o);
}

/**
 * «E350 CDI T 4MATIC AVANTGARDE» -> E350 4MATIC: vienīgais modelis, kura VISI vārdi ir uzrakstīti (tādā secībā) un kas ietver visus
 * uzrakstītos vārdus, kuri šai saimei sarakstā vispār ir. Ja kāds uzrakstīts vārds paliek pāri un sarakstā ar to ir cits šīs saimes
 * modelis, vai pāri paliek nepazīstams vārds - null (jautā). Modelis ar neuzrakstītu vārdu (BLUETEC) nekad nav izvēle.
 */
function coveringModel(opts, tokens, mk) {
  const typed = tokens.map(compactName).filter(Boolean);
  if (typed.length < 2) return null;
  const list = opts.map((o) => ({ o, w: modelWords(o.name, mk).map(compactName).filter(Boolean) })).filter((x) => x.w[0] === typed[0]);
  const inOrder = (w) => {
    let i = 0;
    for (const t of typed) if (t === w[i]) i += 1;
    return i === w.length;
  };
  const subsets = list.filter((x) => inOrder(x.w));
  const most = Math.max(0, ...subsets.map((x) => x.w.length));
  const best = subsets.filter((x) => x.w.length === most);
  if (most < 2 || best.length !== 1) return null;
  const rest = tokens.filter((t) => !best[0].w.includes(compactName(t)));
  if (!rest.every((t) => isTrim(t, mk))) return null;
  const left = new Set(rest.map(compactName));
  return list.some((x) => x.w.some((w) => left.has(w))) ? null : best[0].o;
}

/**
 * Modelis vienas markas sarakstā.
 * @param {CsddOption[]} models
 * @returns {{ status: "sure" | "choose" | "none", model: CsddOption | null, candidates: CsddOption[], how: string }}
 */
export function matchCsddModel(models, makeName, rest) {
  const mk = compactName(makeName);
  // Sarakstos ir arī ieraksti «-».
  const opts = uniqueById(models.filter((o) => o.id && compactName(o.name)));
  const none = { status: /** @type {const} */ ("none"), model: null, candidates: [], how: "" };
  const choose = (/** @type {CsddOption[]} */ list, how) => ({ status: /** @type {const} */ ("choose"), model: null, candidates: uniqueById(list).slice(0, how === "similar" ? FAMILY_LIMIT : 3), how });
  const sure = (model, how) => ({ status: /** @type {const} */ ("sure"), model, candidates: [], how });
  const named = (c) => opts.filter((o) => compactName(o.name) === c);

  const full = compactName(rest);
  if (!full) return none;
  const exact = named(full);
  if (exact.length === 1) return sure(exact[0], "exact");
  if (exact.length > 1) return choose(exact, "duplicate");

  const all = modelWords(rest, mk);
  // Tilpums vai gads parasti nav nosaukumā, bet dažreiz ir («3.0 CS», «ALPINA B3 3.0»): tad to nenomet.
  const inName = all.some((t, i) => isEngineOrYear(t, mk) && named(compactName(all.slice(0, i + 1).join(""))).length + named(compactName(all.slice(0, i + 2).join(""))).length > 0);
  const tokens = inName ? all : all.filter((t) => !isEngineOrYear(t, mk));
  const covered = coveringModel(opts, all, mk);
  if (covered) return sure(covered, "trimmed");
  for (let k = tokens.length; k >= 1; k--) {
    const hits = named(compactName(tokens.slice(0, k).join("")));
    if (!hits.length) continue;
    if (hits.length > 1) return choose(hits, "duplicate");
    const dropped = tokens.slice(k);
    // Arī nomestais dzinēja kods: «V60 T6 Twin Engine» sarakstā ir atsevišķi no «V60».
    const droppedSet = new Set([...dropped, ...all.filter((t) => !tokens.includes(t))].map(compactName));
    const base = words(hits[0].name);
    const typed = new Set(all.map(compactName));
    const rivals = opts.filter((o) => {
      if (o.id === hits[0].id) return false;
      const w = words(o.name);
      if (base.every((b, i) => w[i] === b) && w.slice(base.length).some((x) => droppedSet.has(compactName(x)))) return true;
      // «E350 CDI T 4MATIC», ja sarakstā ir gan E350 CDI, gan E350 4MATIC: abi pilnībā uzrakstīti.
      const m = modelWords(o.name, mk).map(compactName).filter(Boolean);
      return m[0] === compactName(all[0]) && m.every((x) => typed.has(x)) && m.some((x) => droppedSet.has(x));
    });
    if (dropped.every((t) => isTrim(t, mk)) && !rivals.length) return sure(hits[0], dropped.length ? "trimmed" : "exact");
    return choose([...rivals.slice(0, 2), hits[0], ...similarModels(opts, tokens, mk)], "partial");
  }
  const similar = tokens.length ? similarModels(opts, tokens, mk) : [];
  return similar.length ? choose(similar, "similar") : none;
}

/** Iemācītās tabulas atslēga. */
export function learnedKey(text) {
  return compactName(text);
}

const toChoice = (make, model) => ({ makeId: make.id, make: make.name, modelId: model.id, model: model.name });

/** Ieraksts no tabulas, ja tāds modelis CSDD sarakstā tiešām ir (id ir noteicošais, nosaukumam jāsakrīt). */
function stillListed(entry, makes, modelsOf) {
  const make = makes.find((m) => m.id === entry.makeId && compactName(m.name) === compactName(entry.make));
  const model = make && modelsOf(make.id).find((m) => m.id === entry.modelId && compactName(m.name) === compactName(entry.model));
  return make && model ? toChoice(make, model) : null;
}

/**
 * Marka un modelis kopā, pret CSDD katalogu. Secība: šis pats auto (VIN) -> precīzs nosaukums -> iemācīts teksts -> saīsināts.
 * registryText: tā paša VIN pieraksts CSDD reģistra nolasījumā (derīgs tikai kā precīzs nosaukums).
 * @param {{ text: string, vin?: string, makes: CsddOption[], modelsOf: (makeId: string) => CsddOption[], learned?: { texts?: Record<string, CsddModelChoice[]>, vins?: Record<string, CsddModelChoice> }, registryText?: string }} args
 * @returns {CsddModelMatch}
 */
export function matchCsddVehicle({ text, vin = "", makes, modelsOf, learned = {}, registryText = "" }) {
  const direct = matchText(text, makes, modelsOf);
  const byVin = vin && learned.vins?.[vin] ? stillListed(learned.vins[vin], makes, modelsOf) : null;
  // Šim auto agrāk cits modelis nekā tagad precīzi uzrakstīts: viens no tiem ir nepareizs.
  if (byVin && direct.status === "sure" && direct.how === "exact" && direct.choice?.modelId !== byVin.modelId) {
    return { status: "choose", choice: null, candidates: [/** @type {CsddModelChoice} */ (direct.choice), byVin], make: direct.make, how: "vin_conflict" };
  }
  if (byVin) return { status: "sure", choice: byVin, candidates: [], make: { id: byVin.makeId, name: byVin.make }, how: "vin" };
  if (direct.status === "sure" && direct.how === "exact") return direct;
  if (registryText) {
    const reg = matchText(registryText, makes, modelsOf);
    if (reg.status === "sure" && reg.how === "exact") return { ...reg, how: "registry" };
  }
  const known = (learned.texts?.[learnedKey(text)] || []).map((e) => stillListed(e, makes, modelsOf)).filter((e) => e !== null);
  if (known.length === 1) return { status: "sure", choice: known[0], candidates: [], make: { id: known[0].makeId, name: known[0].make }, how: "learned" };
  // Tas pats teksts agrāk izrādījās dažādi auto («E 350 CDI T 4Matic» -> E350 un E350 4MATIC): vienmēr jautā.
  if (known.length > 1) return { status: "choose", choice: null, candidates: known.slice(0, 3), make: { id: known[0].makeId, name: known[0].make }, how: "learned" };
  return direct;
}

/** @returns {CsddModelMatch} */
function matchText(text, makes, modelsOf) {
  const { make, rest, ambiguous } = matchCsddMake(makes, text);
  if (!make) return { status: "none", choice: null, candidates: [], make: null, how: ambiguous ? "make_ambiguous" : "make" };
  const m = matchCsddModel(modelsOf(make.id), make.name, rest);
  return {
    status: m.status,
    choice: m.model ? toChoice(make, m.model) : null,
    candidates: m.candidates.map((c) => toChoice(make, c)),
    make,
    how: m.how,
  };
}

const ID_RE = /^\d{1,12}$/;
/** CSDD nosaukumos ir arī «UP!», «1844#», «ME_PA»; aizliegts tikai tas, kas varētu būt HTML vai vadības zīmes. */
const NAME_RE = /^[^<>"`\\\p{Cc}]{1,80}$/u;

/** Izvēlētais modelis no portāla vai CSDD formas. null, ja kaut kas trūkst vai nav derīgs. @returns {CsddModelChoice | null} */
export function parseCsddModelChoice(raw) {
  if (!raw || typeof raw !== "object") return null;
  const v = (k) => String(raw[k] ?? "").replace(/\s+/g, " ").trim();
  const out = { makeId: v("makeId"), make: v("make"), modelId: v("modelId"), model: v("model") };
  return ID_RE.test(out.makeId) && ID_RE.test(out.modelId) && NAME_RE.test(out.make) && NAME_RE.test(out.model) ? out : null;
}

/**
 * Worker jautājums cilvēkam: marka nav skaidra (make null) vai modelis jāizvēlas (kandidāti, drīkst būt tukši).
 * @returns {{ kind: "model", make: CsddOption | null, candidates: CsddModelChoice[] } | null}
 */
export function parseModelQuestion(raw) {
  if (!raw || typeof raw !== "object" || raw.kind !== "model") return null;
  const id = String(raw.make?.id ?? "").trim();
  const name = String(raw.make?.name ?? "").trim();
  const candidates = (Array.isArray(raw.candidates) ? raw.candidates : []).map(parseCsddModelChoice).filter((c) => c !== null).slice(0, FAMILY_LIMIT);
  return { kind: "model", make: ID_RE.test(id) && NAME_RE.test(name) ? { id, name } : null, candidates };
}
