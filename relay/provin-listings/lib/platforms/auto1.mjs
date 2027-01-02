/**
 * Auto1 merchant saraksts ir SPA aiz login. Sesija turas ilgi, tāpēc tikai pastāvīgs profils,
 * bez auto-login: ja izlogots -> login_required (Nils ielogojas caur noVNC).
 *
 * Datus ņem no SPA XHR `GET /v1/car-search/cars/search/<searchId>`
 * (`{totalHits, hits[], aggregations, serverTime}`). Cenas ir centos. `firstRegistrationDate`,
 * `auctionStartDatetime` un `auctionEndDatetime` ir ms. Detaļu saite lieto `stockNumber`
 * (`/en/app/merchant/car/BW03512`), ne skaitlisko `id`. VIN saraksta API parasti nav
 * (merchant hold-back); ja hits[] tomēr iedod `vin` / `vinNumber`, to mapējam.
 * Detaļu lapu atsevišķi neatveram. Document-tipa bildes iet `documentImageUrls`.
 * `img-pa.auto1.com` strādā ar provin.lv Referer, tāpēc admin lapā no-referrer nav vajadzīgs.
 */
import { isoDate, makeItem, num, str } from "../items.mjs";

const PROBE_URL = process.env.AUTO1_PROBE_URL || "https://www.auto1.com/en/app/merchant/cars?channel=24h&page=1";
const LOGGED_OUT_URL_RE = /\/merchant\/signin|\/login\b|\/signin\b/i;
const DEFAULT_LIST_API_RE = "/v1/car-search/cars/search/";
const API_HOST_RE = /auto1(?:\.com|\.cloud|\.eu|-group\.com)/i;
const DETAIL_TEMPLATE = process.env.AUTO1_DETAIL_URL_TEMPLATE || "https://www.auto1.com/en/app/merchant/car/{stockNumber}";

export function auto1ListApiRe(pattern = process.env.AUTO1_LIST_API_RE) {
  return new RegExp(pattern || DEFAULT_LIST_API_RE, "i");
}

const LIST_API_RE = auto1ListApiRe();

/** Health.discoveredApis: ceļa šablons, lai searchId neaizņem 20 slotus. */
export function auto1ApiTemplate(url) {
  try {
    const p = new URL(url).pathname;
    return p
      .replace(/\/cars\/search\/[^/]+$/i, "/cars/search/:id")
      .replace(/\/[0-9a-f]{8,}[0-9a-f-]*/gi, "/:id")
      .replace(/\/[A-Z]{1,3}\d{4,}\b/g, "/:stock")
      .replace(/\/\d{4,}\b/g, "/:id");
  } catch {
    return String(url || "").split("?")[0];
  }
}

export const auto1 = {
  id: "auto1",
  label: "Auto1",
  hasCredentials: () => false,
  loginUrl: "https://www.auto1.com/en/merchant/signin",
  probeUrl: PROBE_URL,
  isLoggedIn,
  login: async () => ({ ok: false, status: "login_required", note: "Auto1: automātisku login neveicam, jāielogojas manuāli (noVNC)." }),
  fetchSource,
};

async function isLoggedIn(page) {
  if (LOGGED_OUT_URL_RE.test(page.url())) return false;
  const { pageText } = await import("../browser.mjs");
  const text = await pageText(page, 6_000);
  if (/\bSign in\b.{0,80}\bPassword\b/i.test(text) || /\bAnmelden\b.{0,80}\bPasswort\b/i.test(text)) return false;
  return true;
}

function looksLikeCar(o) {
  if (!o || typeof o !== "object" || Array.isArray(o)) return false;
  const keys = Object.keys(o).join(" ").toLowerCase();
  const hasId = /\b(id|uuid|stocknumber|stock_number|vehicleid|carid)\b/.test(keys);
  const hasCarish = /(manufacturer|make|brand|model|title|mileage|km|price|registration|vin)/.test(keys);
  return hasId && hasCarish && Object.keys(o).length >= 5;
}

/** Saved search URL without `page=` still has more pages; always set the param. */
export function auto1SearchPageUrl(sourceUrl, page) {
  const u = new URL(sourceUrl);
  u.searchParams.set("page", String(page));
  return u.toString();
}

/** Tukša meklējuma lapa (Volvo S60 / BMW X3 tips): JSON var nepienākt. */
export function looksLikeAuto1EmptyResultsPage(text) {
  const t = String(text || "");
  return /no (?:cars|vehicles|results)(?:\s+\w+){0,4}\s+(?:found|match)|0\s+(?:cars|vehicles|results)|we (?:couldn.?t|could not) find|nav (?:auto|rezultāt)/i.test(t);
}

export function isAuto1EmptySearchJson(json) {
  if (!json || typeof json !== "object" || Array.isArray(json)) return false;
  const hits = json.hits;
  const emptyHits = Array.isArray(hits) && hits.length === 0;
  if (emptyHits) return true;
  if (json.totalHits === 0 && (hits == null || emptyHits)) return true;
  return false;
}

/** Atrod dziļāko masīvu ar auto objektiem jebkurā JSON. */
export function findCarArrays(json, depth = 0, out = []) {
  if (depth > 8 || !json || typeof json !== "object") return out;
  if (Array.isArray(json)) {
    if (json.length >= 1 && json.filter(looksLikeCar).length >= Math.max(1, Math.floor(json.length * 0.6))) out.push(json.filter(looksLikeCar));
    else for (const x of json) findCarArrays(x, depth + 1, out);
    return out;
  }
  for (const v of Object.values(json)) findCarArrays(v, depth + 1, out);
  return out;
}

/** Auto1 cenas ir centos. 0 un tukšs nav cena. */
export function eurosFromCents(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : num(v);
  if (n === null || !(n > 0)) return null;
  return Math.round(n / 100);
}

function registrationFromMs(v) {
  const iso = isoDate(v);
  if (!iso || Number.isNaN(Date.parse(iso))) return { year: "", firstRegistration: "" };
  return { year: iso.slice(0, 4), firstRegistration: iso.slice(0, 10) };
}

function auto1Title(car) {
  const make = str(car.manufacturerName);
  const model = str(car.modelDescription) || [str(car.mainType), str(car.subType)].filter(Boolean).join(" ");
  return [make, model].filter(Boolean).join(" ");
}

function auto1Image(car) {
  const main = str(car.mainImageFullUrl);
  if (main) return main;
  const images = Array.isArray(car.images) ? car.images : [];
  const first = images.find((img) => img && str(img.fullUrl));
  return first ? str(first.fullUrl) : "";
}

function auto1ImageKind(img) {
  if (!img || typeof img !== "object") return "";
  return str(img.type ?? img.imageType ?? img.category ?? img.tag ?? img.group);
}

function auto1DocumentImageUrls(car) {
  const images = Array.isArray(car.images) ? car.images : [];
  const docs = [];
  for (const img of images) {
    const url = str(img?.fullUrl ?? img?.url ?? (typeof img === "string" ? img : ""));
    if (!url) continue;
    const kind = auto1ImageKind(img);
    if (/document|paper|registration|service|invoice|certificate|schein|brief|dokum/i.test(`${kind} ${url}`)) docs.push(url);
  }
  return docs.slice(0, 20);
}

function auto1Location(car) {
  const loc = car.currentLocation;
  if (!loc || typeof loc !== "object") return "";
  return [str(loc.city), str(loc.country)].filter(Boolean).join(", ");
}

function auto1DetailUrl(car) {
  const stock = str(car.stockNumber);
  const id = str(car.id);
  const key = stock || id;
  return DETAIL_TEMPLATE.replaceAll("{stockNumber}", encodeURIComponent(key)).replaceAll("{id}", encodeURIComponent(key));
}

/** Laika stadija. `auctionType` (24D1 u.c.) paliek atsevišķā laukā, nav auctionStage. */
export function auto1Stage(car, nowMs = Date.now()) {
  const start = Date.parse(isoDate(car.auctionStartDatetime));
  const end = Date.parse(isoDate(car.auctionEndDatetime));
  if (Number.isFinite(start) && nowMs < start) return "BEFORE_AUCTION";
  if (Number.isFinite(end) && nowMs > end) return "AFTER_AUCTION";
  if (Number.isFinite(start) || Number.isFinite(end)) return "IN_AUCTION";
  const sec = num(car.auctionSecLeft);
  if (sec === null) return "";
  return sec > 0 ? "IN_AUCTION" : "AFTER_AUCTION";
}

export function mapAuto1Car(car, nowMs = Date.now()) {
  const reg = registrationFromMs(car.firstRegistrationDate);
  const stock = str(car.stockNumber);
  const item = makeItem("auto1", {
    externalId: str(car.id),
    auctionId: str(car.auctionIdentifier),
    detailUrl: auto1DetailUrl(car),
    title: auto1Title(car),
    manufacturer: str(car.manufacturerName),
    year: reg.year,
    firstRegistration: reg.firstRegistration,
    mileageKm: num(car.km),
    fuel: str(car.fuelType ?? car.fuel),
    transmission: str(car.gearType ?? car.transmission),
    powerKw: str(car.kw),
    location: auto1Location(car),
    countryCode: str(car.countryCode),
    imageUrl: auto1Image(car),
    currency: "EUR",
    priceStart: eurosFromCents(car.auctionStartPrice),
    priceCurrent: eurosFromCents(car.lastTopBidValue),
    priceMinimal: eurosFromCents(car.minimumBid),
    priceBuyNow: eurosFromCents(car.buyNowPrice),
    vatNote: car.salesVatType != null ? `salesVatType ${car.salesVatType}` : "",
    auctionStartAt: isoDate(car.auctionStartDatetime),
    auctionEndAt: isoDate(car.auctionEndDatetime),
    auctionStage: auto1Stage(car, nowMs),
  });
  const finance = car.meta && typeof car.meta === "object" ? car.meta.finance : car.finance;
  const financeVat = finance && typeof finance === "object" ? num(finance.vatRate) : null;
  const sourceCountry = str(car.sourceCountry ?? (finance && typeof finance === "object" ? finance.sourceCountryCode : ""));
  const owningCountry = str(car.owningCountry);
  const imageUrls = (Array.isArray(car.images) ? car.images : []).map((img) => str(img?.fullUrl ?? img?.url ?? img)).filter(Boolean);
  const documentImageUrls = auto1DocumentImageUrls(car);
  const vin = str(car.vin) || str(car.vinNumber) || str(car.vehicleIdentificationNumber) || str(car.VIN);
  const color = str(car.colorName ?? car.colourName ?? car.exteriorColor ?? car.color ?? car.bodyColor);
  const bodyType = str(car.bodyType ?? car.bodyStyle ?? car.category);
  const doorCount = str(car.doorCount ?? car.doors ?? car.numberOfDoors);
  return {
    ...item,
    stockNumber: stock,
    vin: vin || undefined,
    vinSource: vin ? "source" : undefined,
    documentImageUrls: documentImageUrls.length ? documentImageUrls : undefined,
    color: color || undefined,
    bodyType: bodyType || undefined,
    doorCount: doorCount || undefined,
    expectedPrice: eurosFromCents(car.expectedPriceDisplay),
    salesVatType: num(car.salesVatType),
    taxDeduction: typeof car.taxDeduction === "boolean" ? car.taxDeduction : null,
    vatRate: financeVat,
    sourceCountry,
    owningCountry,
    imageUrls: imageUrls.length ? imageUrls.slice(0, 40) : undefined,
    bidCount: num(car.bidCount ?? car.numberOfBids),
    auctionType: str(car.auctionType),
    damageRaw: str(car.damageDescription ?? car.damageText ?? car.conditionComment ?? ""),
    emissionStandard: str(car.emissionStandard) || undefined,
    engineCc: num(car.ccm ?? car.cubicCapacity) || undefined,
  };
}

async function fetchSource(page, sourceUrl, { maxPages, log, state }) {
  const { hasCaptchaOrChallenge, randomPause } = await import("../browser.mjs");
  const candidates = [];
  const onResponse = async (res) => {
    const url = res.url();
    if (!API_HOST_RE.test(url)) return;
    const ct = res.headers()["content-type"] ?? "";
    if (!/json/i.test(ct)) return;
    state?.addDiscoveredApi("auto1", auto1ApiTemplate(url));
    if (LIST_API_RE && !LIST_API_RE.test(url)) return;
    try {
      const json = await res.json();
      if (isAuto1EmptySearchJson(json)) {
        candidates.push({ url, json, cars: [], empty: true });
        return;
      }
      const arrays = findCarArrays(json);
      if (arrays.length === 0) return;
      candidates.push({ url, json, cars: arrays.sort((a, b) => b.length - a.length)[0] });
    } catch {
      /* ne JSON */
    }
  };
  page.on("response", onResponse);
  try {
    await page.goto(sourceUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await randomPause(2_500, 4_500);
    if (!(await isLoggedIn(page))) return fail("login_required", "Auto1 merchant sesija beigusies: jāielogojas no jauna.");
    const challenge = await hasCaptchaOrChallenge(page);
    if (challenge) return fail("blocked", `Auto1 rāda ${challenge}.`);

    const deadline = Date.now() + 25_000;
    while (candidates.length === 0 && Date.now() < deadline) await randomPause(500, 900);
    if (candidates.length === 0) {
      const { pageText } = await import("../browser.mjs");
      const text = await pageText(page, 4_000);
      if (looksLikeAuto1EmptyResultsPage(text)) {
        return {
          status: "ok",
          note: "Meklējums bez rezultātiem (0 auto).",
          items: [],
          raw: { kind: "auto1-xhr", pages: [] },
          pagesFetched: 0,
          pageCount: 0,
        };
      }
      return fail("error", "Auto1 SPA JSON ar auto sarakstu netika pamanīts. Skat. health.platforms.auto1.discoveredApis un iestati AUTO1_LIST_API_RE.");
    }

    const items = new Map();
    const rawPages = [];
    const addFrom = (c) => {
      rawPages.push({ url: c.url, json: c.json });
      for (const car of c.cars) {
        const item = mapAuto1Car(car);
        if (item.externalId && item.title && !items.has(item.externalId)) items.set(item.externalId, item);
      }
    };
    addFrom(candidates.sort((a, b) => b.cars.length - a.cars.length)[0]);

    const emptyFirst = items.size === 0 && candidates.some((c) => c.empty);
    const pageCap = Math.min(Math.max(1, maxPages || 5), 5);
    if (!emptyFirst) {
      for (let p = 2; p <= pageCap; p += 1) {
        const before = candidates.length;
        await randomPause(1_500, 3_000);
        await page.goto(auto1SearchPageUrl(sourceUrl, p), { waitUntil: "domcontentloaded", timeout: 45_000 });
        const d2 = Date.now() + 15_000;
        while (candidates.length === before && Date.now() < d2) await randomPause(400, 800);
        if (candidates.length === before) break;
        const sizeBefore = items.size;
        addFrom(candidates[candidates.length - 1]);
        if (items.size === sizeBefore) break;
      }
    }
    log(`auto1 ${items.size} auto no ${candidates.length} JSON atbildēm`);
    const emptySearch = items.size === 0 && candidates.some((c) => c.empty);
    return {
      status: "ok",
      note: emptySearch
        ? "Meklējums bez rezultātiem (0 auto)."
        : items.size === 0
          ? "JSON pamanīts, bet neviens auto netika mapēts; skat. raw."
          : rawPages.length > 1
            ? `Nolasītas ${rawPages.length} lapas.`
            : "",
      items: [...items.values()],
      raw: { kind: "auto1-xhr", pages: rawPages },
      pagesFetched: rawPages.length,
      pageCount: rawPages.length,
    };
  } catch (e) {
    return fail("error", e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : "nezināma kļūda");
  } finally {
    page.off("response", onResponse);
  }
}

function fail(status, note) {
  return { status, note, items: [], raw: null, pagesFetched: 0, pageCount: 0 };
}

// --- Detaļu lapas JSON (Nils 02.12: «Dati pēc VIN» tikai 10 redzamās pozīcijas) ---

/** Auto1 attēla identitāte: `sr-x2-` / `max-` u.c. izmēra prefiksi pirms `<STOCK>_<hash>` ir tā pati bilde. */
export function auto1PhotoIdentity(url) {
  const m = String(url ?? "").match(/\/(?:[a-z0-9]+(?:-[a-z0-9]+)*-)?([A-Z]{1,3}\d{4,}_[0-9a-f]{16,})\.(?:jpe?g|webp|png|avif)(?:[?#]|$)/i);
  return m ? m[1].toUpperCase() : "";
}

/** Auto1 bilde pieder citam auto (lapas «Similar cars»), ja nosaukumā cits stock numurs. */
export function auto1PhotoOtherStock(url, stockNumber) {
  const id = auto1PhotoIdentity(url);
  if (!id || !stockNumber) return false;
  return id.split("_")[0] !== String(stockNumber).toUpperCase();
}

const A1_HEADING_VIN = "CAR DATA ACCORDING TO IDENTIFICATION NUMBER (VIN)";
const A1_HEADING_EQUIPMENT = "CAR EQUIPMENT";

function a1GroupName(g) {
  return str(g).replace(/^global\.equipment_groups\./i, "").trim();
}

function a1ItemText(it) {
  if (typeof it === "string") return str(it);
  if (!it || typeof it !== "object") return "";
  return str(it.descriptionTranslated) || str(it.descriptionOriginal) || str(it.description) || str(it.name);
}

/** Car-details-view atbilde (`{meta, vehicle}`), kuras `meta.details.stockNumber` ir šis auto. */
function a1CarDetailsBodies(jsonBodies, stockNumber) {
  const want = String(stockNumber ?? "").toUpperCase();
  return (Array.isArray(jsonBodies) ? jsonBodies : []).filter((j) => {
    if (!j || typeof j !== "object" || Array.isArray(j)) return false;
    const meta = j.meta && typeof j.meta === "object" ? j.meta : null;
    if (!meta) return false;
    const stock = str(meta.details?.stockNumber ?? j.vehicle?.stockNumber).toUpperCase();
    return Boolean(want) && stock === want;
  });
}

/**
 * Tīra loģika: Auto1 detaļu lapas SPA JSON (`/v2/car-details-view/<stock>/<uuid>`) -> pilnie saraksti un bildes.
 * Lapa rāda tikai pirmās 10 «Dati pēc VIN» pozīcijas (pārējās zem «Show more»), bet JSON tās jau satur visas
 * (`meta.datEquipmentGroups`). Bildes: auto + bojājumu + izceltās + servisa, bez citu auto («Similar») bildēm.
 * Atgriež { lists: [{heading, items}], photos: [url] }.
 */
export function auto1DetailFromJson(jsonBodies, stockNumber) {
  const bodies = a1CarDetailsBodies(jsonBodies, stockNumber);
  const pickLongest = (fn) => bodies.map(fn).reduce((a, b) => (b.length > a.length ? b : a), []);

  const vinItems = pickLongest((j) => {
    const out = [];
    for (const g of Array.isArray(j.meta.datEquipmentGroups) ? j.meta.datEquipmentGroups : []) {
      for (const it of Array.isArray(g?.items) ? g.items : []) {
        const t = a1ItemText(it);
        if (t && t.length <= 300 && !out.includes(t)) out.push(t);
      }
    }
    return out;
  });
  // Lapas formāts: «<grupa> <pozīcija> <pozīcija>» vienā rindā (kā DOM <li>).
  const equipmentItems = pickLongest((j) => {
    const out = [];
    for (const g of Array.isArray(j.meta.equipmentGroups) ? j.meta.equipmentGroups : []) {
      const items = (Array.isArray(g?.items) ? g.items : []).map(a1ItemText).filter(Boolean);
      const line = [a1GroupName(g?.group), ...items].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
      if (line && line.length <= 300 && !out.includes(line)) out.push(line);
    }
    return out;
  });

  const photos = pickLongest((j) => {
    const urls = [];
    const add = (x) => {
      const u = typeof x === "string" ? x : x && typeof x === "object" ? str(x.absoluteUrl ?? x.fullUrl ?? x.url) : "";
      if (/^https:\/\//i.test(u)) urls.push(u);
    };
    const v = j.vehicle && typeof j.vehicle === "object" ? j.vehicle : {};
    const m = j.meta;
    for (const img of Array.isArray(v.images) ? v.images : []) add(img);
    for (const h of Array.isArray(m.highlights) ? m.highlights : []) for (const p of Array.isArray(h?.photos) ? h.photos : []) add(p);
    for (const a of Array.isArray(v.damagesV3) ? v.damagesV3 : []) {
      for (const s of Array.isArray(a?.subAreas) ? a.subAreas : []) for (const p of Array.isArray(s?.subAreaImages) ? s.subAreaImages : []) add(p);
    }
    for (const d of Array.isArray(m.damages) ? m.damages : []) {
      for (const part of Array.isArray(d?.parts) ? d.parts : []) for (const p of Array.isArray(part?.photos) ? part.photos : []) add(p);
    }
    for (const p of Array.isArray(v.damageImages) ? v.damageImages : []) add(p);
    for (const p of Array.isArray(m.service?.serviceImages) ? m.service.serviceImages : []) add(p);
    for (const p of Array.isArray(m.carDetailsServiceDetails?.images) ? m.carDetailsServiceDetails.images : []) add(p);
    const seen = new Set();
    return urls.filter((u) => {
      if (auto1PhotoOtherStock(u, stockNumber)) return false;
      const id = auto1PhotoIdentity(u) || u;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  });

  const lists = [];
  if (vinItems.length) lists.push({ heading: A1_HEADING_VIN, items: vinItems.slice(0, 300) });
  if (equipmentItems.length) lists.push({ heading: A1_HEADING_EQUIPMENT, items: equipmentItems.slice(0, 300) });
  return { lists, photos };
}
