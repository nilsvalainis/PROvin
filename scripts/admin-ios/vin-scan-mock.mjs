/** Ātrās pārbaudes atbildes pārlūkā (izdomāts auto): īsta skenēšana ārpus testa vides nenotiek. */
export const SCAN_VIN = "WVWZZZ3CZPE000002";
const km = (...r) => r.map(([date, odometer]) => ({ date, odometer }));
export const INDICATORS = [
  { id: "carinfo", label: "car.info (SE)", country: "SE", status: "found", summary: "Volkswagen Passat 2023 · 81 300 km", vehicle: { make: "Volkswagen", model: "Passat", year: "2023" }, mileage: km(["2023-06-01", "9 100"], ["2024-05-12", "38 400"], ["2025-10-11", "81 300"]), inspections: [{ date: "2025-10-11", result: "Bez trūkumiem", odometer: "81 300" }] },
  { id: "bid_cars", label: "ES izsoles", country: "DE", status: "found", summary: "Izsole 14.03.2026 · 61 800 km", auctions: [{ date: "2026-03-14", venue: "Paraugu izsole", title: "Passat Variant", price: "14 200 €" }], mileage: km(["2024-11-03", "61 800"]) },
  { id: "eu_safety_gate", label: "ES Safety Gate", country: "EU", status: "found", summary: "Durvju slēdzene", recalls: [{ title: "Durvju slēdzene var atvērties", date: "2025-02-01" }] },
  { id: "autodna_precheck", label: "AutoDNA priekšskatījums", country: "EU", status: "found", summary: "16 ieraksti, bojājumi: ir" },
  { id: "vin_decode", label: "WMI", country: "DE", status: "found", summary: "Volkswagen · 2023", vehicle: { make: "Volkswagen", model: "", year: "2023" } },
  { id: "dsb", label: "Digital Servicebook", country: "DE", status: "timeout", summary: "neatbildēja laikā" },
  { id: "nicb", label: "NICB", country: "US", status: "blocked", summary: "HTTP 403" },
  { id: "cz_patrani", label: "CZ policija", country: "CZ", status: "none", summary: "" },
  { id: "dvsa_mot", label: "DVSA MOT", country: "UK", status: "needs_input", summary: "Vajag UK reģ. nr." },
  { id: "rdw", label: "RDW", country: "NL", status: "needs_input", summary: "Vajag NL reģ. nr." },
].map((r) => ({ detail: "", openUrl: "https://example.test/avots", mileage: [], ...r }));

const snapshot = { vin: SCAN_VIN, scannedAt: "2026-12-22T18:09:00.000Z", indicators: INDICATORS };
const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

export async function mockVinScan(ctx, { delay = 0 } = {}) {
  await ctx.route(/\/api\/admin\/vin-scan(\?|$)/, async (r) => {
    const u = new URL(r.request().url());
    if (r.request().method() === "POST") {
      if (delay) await new Promise((ok) => setTimeout(ok, delay));
      return r.fulfill(json(snapshot));
    }
    if (u.searchParams.get("history")) return r.fulfill(json({ entries: [{ vin: SCAN_VIN, scannedAt: snapshot.scannedAt, found: 5, none: 2 }] }));
    return r.fulfill(json({ snapshot: null }));
  });
  await ctx.route(/\/api\/admin\/vin-scan\/history/, (r) =>
    r.fulfill(json({ entries: [
      { vin: SCAN_VIN, at: snapshot.scannedAt, title: "Volkswagen Passat", potential: "videjs", orderId: "cs_test_ios_bagats" },
      { vin: "WBAXX1100PARAG001", at: "2026-12-21T09:00:00.000Z", title: "BMW 520d", plate: "ZZ0000" },
    ] })),
  );
  await ctx.route(/\/api\/admin\/vin-memory/, (r) =>
    r.fulfill(json({ observations: [{ date: "2025-11-02", km: 82100, source: "auto1", model: "Passat", country: "DE" }, { date: "2026-03-14", km: 61800, source: "autobid", model: "Passat", country: "DE" }], latest: { date: "2026-03-14", km: 61800, source: "autobid" }, rollback: { earlier: { date: "2025-11-02", km: 82100, source: "auto1" }, later: { date: "2026-03-14", km: 61800, source: "autobid" } } })),
  );
  await ctx.route(/\/api\/admin\/(vin-scan\/smartid|vin-scan\/traficom|ecsdd|ltab|traficom|csdd-tech-data|dealer-forecast)/, (r) => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
}
