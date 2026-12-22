// CSDD maršruta sākuma adrese kā struktūra (adrešu koka mezgls + māja), nevis brīvs teksts. Bez IO; lieto serveris
// (lib/iriss-csdd-catalog.ts), worker un waybill-adapter.cjs (caur h.addresses). Testi: lib/iriss-csdd-address.test.ts.
// CSDD forma mezglam raksta pilnu ceļu: «TUKUMA NOVADS, TUKUMS, RĪGAS IELA», «RĪGA, BRĪVĪBAS GATVE»; māja ir atsevišķos laukos.

import { compactName } from "./csdd-models-core.mjs";

/** @typedef {{ kavId: string, path: string[], houseName: string, houseNo: string }} WaybillAddress */
/** @typedef {{ id: string, name: string }} WaybillOffice id un nosaukums tukši = maršrutā CSDD nodaļas nav (CSDD to neprasa) */

const KAV_ID_RE = /^\d{1,12}$/;
const PLACE_RE = /^[\p{L}\p{N} .,'"„“”«»()/\-]{1,80}$/u;
const HOUSE_NO_RE = /^\d{1,4}[\p{L}]?([/\-]\d{1,4}[\p{L}]?)?( ?k-?\d{1,3})?$/iu;
const HOUSE_NAME_RE = /^[\p{L}\p{N} .,'\-]{2,60}$/u;

const clean = (v) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim() : "");
const unquote = (s) => s.replace(/["„“”«»]/g, "").trim();

/** @returns {WaybillAddress | null} null, ja nav derīga (nekad neaizvieto ar noklusējumu). */
export function parseWaybillAddress(raw) {
  if (!raw || typeof raw !== "object") return null;
  const kavId = String(raw.kavId ?? "").trim();
  const path = Array.isArray(raw.path) ? raw.path.map(clean) : [];
  const houseName = unquote(clean(raw.houseName));
  const houseNo = clean(raw.houseNo);
  if (!KAV_ID_RE.test(kavId) || !path.length || path.length > 6 || path.some((p) => !PLACE_RE.test(p))) return null;
  if (houseNo && !HOUSE_NO_RE.test(houseNo)) return null;
  if (houseName && !HOUSE_NAME_RE.test(houseName)) return null;
  return { kavId, path, houseName, houseNo };
}

/** @returns {WaybillOffice | null} */
export function parseWaybillOffice(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id ?? "").trim();
  const name = clean(raw.name);
  if (!id && !name) return { id: "", name: "" };
  return KAV_ID_RE.test(id) && name && name.length <= 120 ? { id, name } : null;
}

/** Komersanta pārstāvis no CSDD formas saraksta (id un vārds). @returns {WaybillOffice | null} */
export function parseCsddRepresentative(raw) {
  const v = parseWaybillOffice(raw);
  return v?.id ? v : null;
}

/** «Tukuma novads, Tukums, Rīgas iela 75» - cilvēkam, pieprasījumā un žurnālā. */
export function waybillAddressText(address) {
  const house = [address.houseName ? `"${address.houseName}"` : "", address.houseNo].filter(Boolean).join(" ");
  const last = address.path.length - 1;
  // «Rīgas iela 75», bet «Smārdes pagasts, "Hermaņi"».
  return address.path.map((p, i) => (i === last && house ? `${p}${address.houseName ? ", " : " "}${house}` : p)).join(", ");
}

const place = (s) => compactName(s).replace(/NOVADS$/, "NOV").replace(/PAGASTS$/, "PAG");

/**
 * Vai CSDD formas adreses teksts ir tieši šis mezgls. Pēdējam ceļa posmam un tam, kas pirms tā, jābūt tekstā; novads var nebūt
 * rakstīts, bet cits novads nedrīkst būt. houseInTree: izvēlēta pati māja kokā, tad tās numuram vai nosaukumam jābūt tekstā.
 */
export function addressTextMatches(csddText, address, houseInTree = false) {
  const parts = String(csddText || "").split(/[,\n]/).map(place).filter(Boolean);
  if (!parts.length) return false;
  const path = address.path.map(place);
  const house = houseInTree ? compactName(`${address.houseName}${address.houseNo}`) : "";
  const last = path[path.length - 1];
  const lastOk = house
    ? parts[parts.length - 1] === last + house || (parts[parts.length - 1] === house && parts[parts.length - 2] === last)
    : parts[parts.length - 1] === last;
  if (!lastOk) return false;
  if (path.length > 1 && !parts.includes(path[path.length - 2])) return false;
  const region = path.find((p) => p.endsWith("NOV"));
  const shownRegion = parts.find((p) => p.endsWith("NOV"));
  return !region || !shownRegion || region === shownRegion;
}

/** Vai koka mezgls ir tieši šī māja («75», «"HERMAŅI 1"»). */
export function isHouseNode(nodeName, address) {
  const want = compactName(`${address.houseName}${address.houseNo}`);
  return Boolean(want) && compactName(nodeName) === want;
}

/** Koka grupas mezgls («R», «7»): tikai izvēršams, adresē to neraksta. */
export function isTreeGroup(node) {
  return !node.sel && /^[\p{L}\p{N}]$/u.test(String(node.t || "").trim());
}
