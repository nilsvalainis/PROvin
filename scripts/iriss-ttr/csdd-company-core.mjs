// CSDD «Uzņēmuma dati» (ex('gjps'), tikai skats): cik neizmantotu īpašumtiesību apliecību palicis un līdz kuram datumam derīgas
// tirdzniecības numurzīmes. Bez IO, testi: lib/csdd-company-info.test.ts. Ko nevar droši nolasīt, ir null («nav zināms»), nekad 0.
// Apliecību numurus nekur nesūta un neraksta žurnālā - tikai skaitu.

/** Lielāks intervāls nav ticams (nolasīta cita tabula). */
const MAX_FREE = 5_000;

const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();

/** "24.03.2027" -> "2027-03-24"; nederīgs -> "". */
function isoDate(s) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(norm(s));
  if (!m) return "";
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(`${iso}T00:00:00.000Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : "";
}

/** Viena intervāla apliecību skaits; null, ja numuri nav vienas sērijas pāris. */
function rangeCount(from, to) {
  const re = /^([A-Z]*)(\d{1,9})$/;
  const a = re.exec(norm(from).toUpperCase());
  const b = re.exec(norm(to).toUpperCase());
  if (!a || !b || a[1] !== b[1] || a[2].length !== b[2].length) return null;
  const n = Number(b[2]) - Number(a[2]) + 1;
  return n >= 1 && n <= MAX_FREE ? n : null;
}

function findTable(tables, titleRe, headers) {
  const hits = (Array.isArray(tables) ? tables : []).filter(
    (t) => titleRe.test(norm(t.title)) && headers.every((h, i) => norm(t.headers?.[i]).toLowerCase() === h) && t.headers.length === headers.length,
  );
  return hits.length === 1 ? hits[0] : null;
}

/**
 * @param {{ title: string, headers: string[], rows: string[][] }[]} tables
 * @returns {{ freeCertificates: number | null, plates: { plate: string, validUntil: string }[] }}
 */
export function parseCompanyInfo(tables) {
  const cert = findTable(tables, /neizmantoto īpašumtiesību apliecību/i, ["no", "līdz"]);
  const counts = cert ? cert.rows.map((r) => (r.length === 2 ? rangeCount(r[0], r[1]) : null)) : [null];
  // Tabula bez rindām vēl nav redzēta: tā varētu nozīmēt 0 vai citu lapas izskatu, tāpēc «nav zināms».
  const freeCertificates = counts.length && counts.every((n) => n !== null) ? counts.reduce((a, b) => a + b, 0) : null;

  const plates = findTable(tables, /tirdzniecības numuru dati/i, ["numurs", "derīgs līdz", "statuss"]);
  return {
    freeCertificates,
    plates: (plates?.rows || []).flatMap((r) => {
      const plate = norm(r[0]).toUpperCase();
      const validUntil = isoDate(r[1]);
      return /^[A-Z]\d{3}-\d$/.test(plate) && validUntil ? [{ plate, validUntil }] : [];
    }),
  };
}
