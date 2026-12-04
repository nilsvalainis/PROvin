/**
 * Personas datu sargs publiskajam repo (04.12.2026, Nila uzdevums).
 *
 * Skenē visus git izsekotos teksta failus uz: reāliem e-pastiem, LV tālruņiem, LV IBAN,
 * personas koda formātu, LV numurzīmēm (arī tranzīta B123-4) un VIN ar derīgu ISO 3779
 * kontrolciparu. Izdomātas sērijas (Z00001, 900xx), ZZ numuri un tīri heksa
 * izsoļu jaucējkodi (ne Ziemeļamerikas VIN) nav atradums.
 * Atrastās vērtības NEKAD netiek drukātas -
 * tikai fails:rinda un tips. Izņēmumi ar paskaidrojumu: lib/repo-personas-datu-atlauts.ts.
 *
 * Ko darīt, ja tests krīt: aizstāj vērtību ar izdomātu (e-pasts @example.com / @example.lv,
 * numurzīme ZZ9999 vai ZZ999-9, VIN ar sēriju Z##### un derīgu kontrolciparu, tālrunis 2000xxxx),
 * vai, ja tā ir uzņēmuma publiska vērtība, pievieno atļauto sarakstā sha256 prefiksu
 * (sk. `personasDatuHash`) ar komentāru «kāpēc atļauts».
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hasIso3779CheckDigit, iso3779CheckDigit } from "@/lib/vin-iso3779";
import { ATLAUTS, type PersonasDatuTips } from "@/lib/repo-personas-datu-atlauts";

const ROOT = path.resolve(__dirname, "..");
const MAX_BYTES = 1_500_000;

const SKIP_PREFIX = ["node_modules/", ".next/", "public/vendor/", "public/brand-logos/"];
const SKIP_EXACT = new Set(["package-lock.json"]);
const SKIP_FILES = new Set(["lib/repo-personas-datu-sargs.test.ts", "lib/repo-personas-datu-atlauts.ts"]);
const BINARY_EXT = /\.(pdf|png|jpe?g|gif|webp|avif|heic|ico|svg|woff2?|ttf|otf|zip|gz|mp4|mov|xlsx|docx|pptx)$/i;

export function personasDatuHash(value: string): string {
  return createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 16);
}

/** `vertiba` paliek tikai atmiņā (diagnostikai lokāli) - testa ziņojumā to nedrukā. */
type Atradums = { fails: string; rinda: number; tips: PersonasDatuTips; hash: string; vertiba: string };

const EMAIL_RE = /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,4}\.[A-Za-z]{2,12}\b/g;
/** Faila paplašinājumi, ko e-pasta regex var noķert (logo@512.png u.c.). */
const NOT_TLD = /^(png|jpe?g|svg|webp|gif|js|mjs|ts|tsx|json|css|html|md|pdf|txt)$/i;
/** Rezervēti / testa domēni (RFC 2606/6761) un uzņēmuma publiskie domēni. */
function isAllowedEmailDomain(domain: string): boolean {
  const d = domain.toLowerCase();
  if (/(^|\.)example(\.[a-z]+)?$/.test(d) || /(^|\.)example\.[a-z]+$/.test(d)) return true;
  if (/\.(test|invalid|localhost|example)$/.test(d)) return true;
  return false;
}

const PHONE_INTL_RE = /(?:\+|00)371[\s-]?(\d[\s-]?){8}(?!\d)/g;
const PHONE_KEYWORD_RE = /(tālr|talr|telefon|phone|tel\.|tel:|mob\.|mobil|whatsapp)/i;
const PHONE_LOCAL_RE = /(?<![\d.,-])[26]\d{7}(?![\d.,])/g;

const IBAN_RE = /\bLV\d{2}[A-Z]{4}\d{13}\b/g;
const PERSONAS_KODS_RE = /(?<!\d)\d{6}-\d{5}(?!\d)/g;

const PLATE_KEYWORD_RE = /(numurz|numura z[iī]m|plate|registrationNumber|reģ\.? ?nr|reg\.? ?nr|regNr|reģistrācijas numurs|nr1=)/i;
/** LV numurzīme: 2 burti + 3-4 cipari (īsākas sakrīt ar modeļu kodiem); NL «GX-441-K» izslēgts. */
const PLATE_RE = /(?<![A-Za-z0-9#])[A-Z]{2}[- ]?\d{3,4}(?![\d]|-?[A-Z]\b)/g;
/** Acīmredzamas veidnes / ne-numurzīmes (modeļu un motoru kodi, pasta indeksi). */
function isPlateLikeAllowed(raw: string): boolean {
  const v = raw.replace(/[- ]/g, "").toUpperCase();
  if (v.startsWith("ZZ")) return true;
  if (/^LV\d{4}$/.test(v)) return true; // pasta indekss
  if (/^(AB|BA|CD|XX|AA|XY|KX|KE)\d{1,4}$/.test(v)) return true; // testu veidnes
  // modeļu / motoru kodi (Volvo XC, Mercedes ML/OM, Lexus LM/NX/RX/GS/IS/ES/LS/UX u.c.)
  if (/^(XC|ML|OM|SE|RX|AP|GB|TR|GS|BG|GA|DW|BC|LM|NX|IS|ES|LS|UX|LX|GX|CO|EU|LT|EE|LV|DE|PL|FI|DK|NO|UK|US|PR|ID|NR)\d{1,4}$/.test(v)) return true;
  if (/^[A-Z]{2}0+$/.test(v)) return true;
  return false;
}

function isPlaceholderPhone(digits: string): boolean {
  const d = digits.slice(-8);
  if (/^2000\d{4}$/.test(d)) return true;
  if (/^(\d)\1{7}$/.test(d)) return true;
  if (/1234567|2345678|7654321|0000000/.test(d)) return true;
  if (new Set(d).size <= 3) return true; // 29111222, 29000000 u.tml. veidnes
  if (/^2\d123456$/.test(d) || /^2\d{1}1{6}$/.test(d)) return true;
  return false;
}

const VIN_RE = /(?<![A-Za-z0-9])[A-HJ-NPR-Za-hj-npr-z0-9]{17}(?![A-Za-z0-9])/g;
const TRANSIT_RE = /(?<![A-Za-z0-9])[A-Z]\d{3}-\d(?![A-Za-z0-9])/g;

/** Izdomāts VIN: etalonu 900xx / 0900xx vai šī darba sērija Z#####. Nav klientu auto. */
export function isSyntheticVin(vin: string): boolean {
  const v = vin.toUpperCase();
  if (/900\d{2}$/.test(v) || /0900\d{2}$/.test(v) || /Z\d{5}$/.test(v)) return true;
  if (/0{8,}/.test(v) || /^(.)\1+$/.test(v)) return true;
  return false;
}

export function isSampleTransitPlate(plate: string): boolean {
  const p = plate.toUpperCase();
  return p.startsWith("ZZ") || p.startsWith("XX") || /^X(?:999|123|000)-\d$/.test(p);
}

/**
 * Auto1 un citu izsoļu 17 zīmju heksa identifikatori mēdz sakrist ar ISO kontrolciparu,
 * bet nav transportlīdzekļa VIN. Tas pats filtrs, ko lieto `isPlausibleListingVin`:
 * tīrs hekss ir atradums tikai tad, ja tas ir Ziemeļamerikas VIN (1-5) ar 4 cipariem beigās.
 */
export function isAuctionHexId(vin: string): boolean {
  const v = vin.toUpperCase();
  if (!/^[0-9A-F]{17}$/.test(v)) return false;
  return !(/^[1-5]/.test(v) && /\d{4}$/.test(v));
}

export function isReportableVin(vin: string): boolean {
  const v = vin.toUpperCase();
  return hasIso3779CheckDigit(v) && !isSyntheticVin(v) && !isAuctionHexId(v);
}

/** 17 zīmju melnraksts ar 0 kontrolcipara vietā -> VIN ar derīgu 9. zīmi. */
export function vinWithCheckDigit(draft: string): string {
  const digit = iso3779CheckDigit(draft);
  if (!digit || draft.length !== 17) return draft;
  return draft.slice(0, 8) + digit + draft.slice(9);
}

function isPlaceholderPersonasKods(v: string): boolean {
  const [a, b] = v.split("-");
  return /^(0{6}|010101|111111|123456|010190)$/.test(a ?? "") && /^(0{5}|1{5}|12345|\d{3}45)$/.test(b ?? "");
}

function emailDomain(value: string): string {
  return (value.split("@")[1] ?? "").toLowerCase();
}

function isAllowed(fails: string, tips: PersonasDatuTips, hash: string, value: string): boolean {
  return ATLAUTS.some(
    (a) =>
      (a.domens == null ||
        (tips === "e-pasts" && (emailDomain(value) === a.domens || emailDomain(value).endsWith(`.${a.domens}`)))) &&
      (a.fails == null || (a.fails.endsWith("/") ? fails.startsWith(a.fails) : fails === a.fails)) &&
      (a.tips == null || a.tips === tips) &&
      (a.hash == null || a.hash === hash),
  );
}

function gitFiles(): string[] | null {
  try {
    return execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
      .split("\u0000")
      .filter(Boolean);
  } catch {
    return null;
  }
}

export function skenetRepo(files: string[]): Atradums[] {
  const out: Atradums[] = [];
  for (const fails of files) {
    if (SKIP_FILES.has(fails) || SKIP_EXACT.has(fails) || BINARY_EXT.test(fails) || SKIP_PREFIX.some((p) => fails.startsWith(p))) continue;
    const abs = path.join(ROOT, fails);
    let text: string;
    try {
      if (statSync(abs).size > MAX_BYTES) continue;
      text = readFileSync(abs, "utf8");
    } catch {
      continue;
    }
    if (text.includes("\u0000")) continue;
    const lines = text.split("\n");
    const add = (rinda: number, tips: PersonasDatuTips, value: string) => {
      const hash = personasDatuHash(value);
      if (!isAllowed(fails, tips, hash, value)) out.push({ fails, rinda, tips, hash, vertiba: value });
    };
    lines.forEach((line, i) => {
      const rinda = i + 1;
      if (line.length > 20_000) return; // minificēts / base64
      if (line.includes("@")) {
        for (const m of line.matchAll(EMAIL_RE)) {
          const domain = m[0].split("@")[1] ?? "";
          const tld = domain.split(".").pop() ?? "";
          if (NOT_TLD.test(tld) || /^\d/.test(domain)) continue;
          if (isAllowedEmailDomain(domain)) continue;
          add(rinda, "e-pasts", m[0]);
        }
      }
      if (line.includes("371")) {
        for (const m of line.matchAll(PHONE_INTL_RE)) {
          const digits = m[0].replace(/\D/g, "");
          if (isPlaceholderPhone(digits)) continue;
          add(rinda, "tālrunis", digits.slice(-8));
        }
      }
      if (PHONE_KEYWORD_RE.test(line)) {
        for (const m of line.matchAll(PHONE_LOCAL_RE)) {
          if (isPlaceholderPhone(m[0])) continue;
          add(rinda, "tālrunis", m[0]);
        }
      }
      if (line.includes("LV")) {
        for (const m of line.matchAll(IBAN_RE)) {
          if (/0{13}$/.test(m[0])) continue; // veidne
          add(rinda, "IBAN", m[0]);
        }
      }
      if (line.includes("-")) {
        for (const m of line.matchAll(PERSONAS_KODS_RE)) {
          if (isPlaceholderPersonasKods(m[0])) continue;
          add(rinda, "personas kods", m[0]);
        }
      }
      if (PLATE_KEYWORD_RE.test(line)) {
        for (const m of line.matchAll(PLATE_RE)) {
          if (isPlateLikeAllowed(m[0])) continue;
          add(rinda, "numurzīme", m[0].replace(/[- ]/g, "").toUpperCase());
        }
      }
      if (/\d-\d/.test(line)) {
        for (const m of line.matchAll(TRANSIT_RE)) {
          if (isSampleTransitPlate(m[0])) continue;
          add(rinda, "numurzīme", m[0].toUpperCase());
        }
      }
      if (/[A-HJ-NPR-Za-hj-npr-z0-9]{17}/.test(line)) {
        for (const m of line.matchAll(VIN_RE)) {
          if (!isReportableVin(m[0])) continue;
          add(rinda, "VIN", m[0].toUpperCase());
        }
      }
    });
  }
  return out;
}

const files = gitFiles();

describe("personas datu sargs (publisks repo)", () => {
  it.skipIf(files == null)("izsekotajos failos nav reālu personas datu (tikai fails:rinda un tips)", () => {
    const found = skenetRepo(files ?? []);
    const report = found.map((f) => `${f.fails}:${f.rinda} ${f.tips} (${f.hash})`);
    expect(report, `Atrasti iespējami personas dati:\n${report.slice(0, 80).join("\n")}`).toEqual([]);
  });

  it("detektors atrod sintētiskus paraugus un nedrukā vērtības", () => {
    const realish = vinWithCheckDigit("WBA3K3100L0A00001");
    const synthetic = vinWithCheckDigit("WBA3K3100L0Z00001");
    const sample = [
      "e-pasts: janis.berzins@inbox.lv",
      "tālrunis +371 29 876 543",
      "konts LV12HABA0551234567890",
      "personas kods 230574-10234",
      "registrationNumber: \"KQ5521\"",
      "ok: x@example.com, ZZ9999, +371 20000001, ZZ999-9",
      "tranzīts B100-7",
      `vin ${realish}`,
      `vin ${synthetic}`,
    ];
    const tips = sample.flatMap((line, i) => {
      const r: string[] = [];
      for (const m of line.matchAll(EMAIL_RE)) if (!isAllowedEmailDomain(m[0].split("@")[1] ?? "")) r.push(`${i}:e-pasts`);
      for (const m of line.matchAll(PHONE_INTL_RE)) if (!isPlaceholderPhone(m[0].replace(/\D/g, ""))) r.push(`${i}:tālrunis`);
      if (line.match(IBAN_RE)) r.push(`${i}:IBAN`);
      for (const m of line.matchAll(PERSONAS_KODS_RE)) if (!isPlaceholderPersonasKods(m[0])) r.push(`${i}:personas kods`);
      if (PLATE_KEYWORD_RE.test(line)) for (const m of line.matchAll(PLATE_RE)) if (!isPlateLikeAllowed(m[0])) r.push(`${i}:numurzīme`);
      for (const m of line.matchAll(TRANSIT_RE)) if (!isSampleTransitPlate(m[0])) r.push(`${i}:numurzīme`);
      for (const m of line.matchAll(VIN_RE)) {
        if (isReportableVin(m[0])) r.push(`${i}:VIN`);
      }
      return r;
    });
    expect(tips).toEqual(["0:e-pasts", "1:tālrunis", "2:IBAN", "3:personas kods", "4:numurzīme", "6:numurzīme", "7:VIN"]);
    expect(hasIso3779CheckDigit(synthetic)).toBe(true);
    expect(isSyntheticVin(synthetic)).toBe(true);
    expect(isReportableVin(realish)).toBe(true);
    expect(isAuctionHexId("7B7A4C2C89AE96965")).toBe(true);
    expect(isReportableVin("7B7A4C2C89AE96965")).toBe(false);
    expect(isAuctionHexId("23631FD56A3D73DC7")).toBe(true);
    expect(personasDatuHash("X")).toMatch(/^[0-9a-f]{16}$/);
    expect(JSON.stringify(tips)).not.toContain(realish);
  });
});
