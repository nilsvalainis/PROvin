/**
 * Izdomāti IRISS pasūtījumi ekrānu uzņēmumiem (nekādu īstu klientu, auto, tālruņu vai VIN).
 * Darbojas tikai pret vietējo serveri (serve.mjs).
 */
const id = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
export const ORDER = { pilns: id(1), dalejs: id(2), tukss: id(3), garais: id(4), rezervets: id(5), neaktivs: id(6), miskaste: id(7) };

const LONG = "Ļoti garš izdomāts teksts bez pārtraukuma par to, ko klients vēlas, ";
const AT = "2026-06-09T09:00:00.000Z";

export const ORDERS = [
  {
    id: ORDER.pilns, clientFirstName: "Jānis", clientLastName: "Paraugs", phone: "+37120000000", email: "janis@example.test", orderDate: "2026-06-09",
    brandModel: "VW Sharan", modelExtension: "Highline", productionYears: "2011-2012", totalBudget: "9000", maxMileage: "150000-300000", powerKw: "103-135",
    engineType: "Dīzelis", transmission: "Automāts", bodyType: "Minivens", seatCount: "", preferredColors: "Melna, pelēka", nonPreferredColors: "Zila, balta",
    damageTolerance: "Bez bojājumiem", sellerType: "dealer", budgetIncludes: "", equipmentRequired: "7 sēdvietas", equipmentDesired: "Āķis, Panorāmas jumts",
    notes: "Kontakti WhatsApp.", agentNotes: "Zvanīt pēc 17.", advance: { amount: "200", paidAt: "2026-06-09", method: "cash", invoiceNo: "" },
    listingLinkMobile: ["https://suchen.mobile.de/fahrzeuge/search.html?paraugs=1"], listStatus: "active", clientFinancingPercent: 20, dealClientFinancing20: true,
    communicationEvents: [{ id: "ev1", at: AT, kind: "whatsapp", title: "Nosūtīts WhatsApp", status: "sent", body: "Izdomāta ziņa" }],
    offers: [{ id: "of1", title: "Piedāvājums 1", brandModel: "VW Sharan 2.0 TDI", carPrice: "6500", deliveryPrice: "700", commissionFee: "1190", attachments: [], createdAt: AT, updatedAt: AT, validUntil: "2026-12-31" }],
  },
  { id: ORDER.dalejs, clientFirstName: "Anna", clientLastName: "Piemēra", phone: "", orderDate: "2026-12-20", brandModel: "Volvo XC60", totalBudget: "25000", engineType: "Dīzelis", listStatus: "active" },
  { id: ORDER.tukss, notes: ".", listStatus: "active" },
  {
    id: ORDER.garais, clientFirstName: "Aleksandrs-Maksimiliāns", clientLastName: "Garuzvārdiņš-Paraugbērziņš", phone: "+37120000001", email: "loti.gara.adrese.parbaudei.bez.partraukuma@example.test",
    orderDate: "2026-11-30", brandModel: "Mercedes-Benz Sprinter 319 CDI Tourer Extralang 4MATIC", modelExtension: "Exclusive Line ar visām papildu paketēm un piederumiem",
    productionYears: "2015-2022", totalBudget: "10000-125000", maxMileage: "1000-1250000", powerKw: "100-240", engineType: "Benzīns, Dīzelis, Hibrīds", transmission: "Manuāla, Automāts",
    bodyType: "Minivens, Mikroautobuss, Universālis, Apvidus", driveType: "4x4", seatCount: "7-9", budgetIncludes: "all", dealVat21Required: true,
    preferredColors: LONG.repeat(2), nonPreferredColors: LONG.repeat(2), damageTolerance: "Kosmētiski", maxRepairCostEur: "800", sellerType: "any",
    equipmentRequired: LONG.repeat(3), equipmentDesired: "Loti_gars_vards_bez_atstarpem_".repeat(5), notes: LONG.repeat(6), agentNotes: LONG.repeat(4),
    advance: { amount: "1500,50", paidAt: "2026-12-01", method: "transfer", invoiceNo: "PARAUGS-2026-000000000123456789" }, listStatus: "offered",
  },
  { id: ORDER.rezervets, clientFirstName: "Ilze", clientLastName: "Demo", phone: "+37120000002", orderDate: "2026-10-01", brandModel: "Škoda Superb", productionYears: "2019-2021", totalBudget: "18000", listStatus: "reserved" },
  { id: ORDER.neaktivs, clientFirstName: "Pēteris", clientLastName: "Izdomāts", phone: "+37120000003", orderDate: "2026-03-01", brandModel: "BMW 520d", listStatus: "inactive", inactiveReason: "Klients pārdomāja" },
  { id: ORDER.miskaste, clientFirstName: "Dzēsts", clientLastName: "Paraugs", phone: "+37120000004", orderDate: "2026-03-01", brandModel: "Audi A6", listStatus: "active" },
];

const car = (n, over = {}) => ({
  id: `parauga-auto-${n}`, platform: n % 2 ? "auto1" : "openline", externalId: `P${n}`, detailUrl: `https://example.test/auto/${n}`, orderIds: [ORDER.pilns], orderBrandModels: ["VW Sharan"],
  title: `VW Sharan 2.0 TDI paraugs ${n}`, manufacturer: "Volkswagen", year: n % 2 ? "2011" : "2012", firstRegistration: "2012-03", mileageKm: 160000 + n * 4100, fuel: "Dīzelis", transmission: "Automāts",
  powerKw: "103", location: "Paraugpilsēta", countryCode: "DE", imageUrl: "", currency: "EUR", priceStart: null, priceMinimal: null, priceCurrent: 5000 + n * 90, priceBuyNow: null, vatNote: "",
  auctionId: "", auctionStartAt: "", auctionEndAt: "", auctionStage: "", firstSeenAt: AT, lastSeenAt: AT, missingRuns: 0, change: n < 4 ? "new" : "unchanged", priceHistory: [], ...over,
});
export const LISTINGS = {
  version: 2, generatedAt: AT, sources: [], vehicles: Array.from({ length: 25 }, (_, i) => car(i + 1)),
  summary: { runId: "paraugs", startedAt: AT, finishedAt: AT, vehicleCount: 25, newCount: 3, changedCount: 0, goneCount: 0, okSources: 1, failedSources: 0, skippedSources: 0 },
};

export async function seed(ctx, base) {
  for (const record of ORDERS) {
    const res = await ctx.request.post(`${base}/api/admin/iriss-pasutijumi`, { data: { record: { createdAt: AT, updatedAt: AT, workspaceRevision: 0, offers: [], ...record } } });
    if (!res.ok()) throw new Error(`seed ${record.brandModel}: ${res.status()} ${(await res.text()).slice(0, 200)}`);
  }
  // Jaunais PD no vecā piedāvājuma - rinda pasūtījuma «Piedāvājumi».
  const pd = await ctx.request.post(`${base}/api/admin/iriss-piedavajumi`, { data: { kind: "legacy", orderId: ORDER.pilns, offerId: "of1" } });
  if (!pd.ok()) console.log("PD nav izveidots:", pd.status(), (await pd.text()).slice(0, 200));
  await ctx.request.delete(`${base}/api/admin/iriss-pasutijumi/${ORDER.miskaste}`);
}
