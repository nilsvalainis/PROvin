/**
 * Mērījums pēc saglabātiem datiem: cik auto pasūtījumos rādās un kāpēc pārējie ir paslēpti. Bez mapes tests ir izlaists.
 *
 *   IRISS_MERIJUMS_DIR=/mape npx vitest run lib/iriss-kriteriju-merijums.test.ts --disable-console-intercept
 *
 * Mapē (ārpus repo, tajā ir klientu dati): `ord_<id>.json` ({ record }) un `hits_<id>.json` ({ hits }) no pasūtījuma `room-hits`,
 * neobligāti `status.json` ({ <id>: { status, dismissed } }). Izvadē ir tikai skaitļi; `IRISS_MERIJUMS_CSV` saraksts pārbaudei ar roku.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { irissOrderFit, irissFitUnknownLabel } from "@/lib/iriss-order-fit";
import { irissOrderServerView } from "@/lib/iriss-order-new-hits";
import type { IrissOrderRoomHitSource } from "@/lib/iriss-order-room";
import type { IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";

const DIR = process.env.IRISS_MERIJUMS_DIR ?? "";
const read = (file: string): unknown => JSON.parse(readFileSync(path.join(DIR, file), "utf8"));

describe.skipIf(!DIR)("kritēriju mērījums", () => {
  it("pirms / pēc pa avotiem un pasūtījumiem", () => {
    const files = readdirSync(DIR);
    const status = files.includes("status.json") ? (read("status.json") as Record<string, { status: Record<string, string>; dismissed: string[] }>) : {};
    const bySource: Record<string, Record<string, number>> = {};
    const byReason: Record<string, number> = {};
    const orders: Record<string, number | string>[] = [];
    const csv: string[] = [];
    const add = (o: Record<string, number>, k: string) => (o[k] = (o[k] ?? 0) + 1);
    for (const file of files.filter((f) => /^ord_.+\.json$/.test(f)).sort()) {
      const { record } = read(file) as { record: IrissPasutijumsRecord };
      const { hits } = read(file.replace(/^ord_/, "hits_")) as { hits: IrissOrderRoomHitSource[] };
      const own = status[record.id];
      const dismissed = (own?.dismissed ?? []).map((id) => ({ id, platform: "", externalId: "", at: "" })) as never;
      const entries = Object.entries(own?.status ?? {}).map(([listingId, s]) => ({ orderId: record.id, listingId, status: s, matchedAt: "", statusAt: "" })) as never;
      const { view } = irissOrderServerView(
        { id: record.id, fit: irissOrderFit(record), offers: record.offers ?? [] },
        { vehicles: hits.map((h) => ({ ...h, manufacturer: record.brandModel.trim().split(/\s+/)[0] })), orderOv: {}, entries, dismissed, marks: { fav: [], notes: {} } },
      );
      const hidden = new Set(view.hidden.map((h) => h.id));
      const row: Record<string, number> = { tagad: 0, precīzi: 0, pielaidē: 0, nezināms: 0, paslēpts: 0 };
      for (const hit of view.visible) {
        const fit = view.fits.get(hit.id)!;
        const group = hidden.has(hit.id) ? "paslēpts" : { exact: "precīzi", near: "pielaidē", unknown: "nezināms", hidden: "ar roku paturēts" }[fit.kind];
        const src = (bySource[hit.platform] ??= { tagad: 0, precīzi: 0, pielaidē: 0, nezināms: 0, paslēpts: 0 });
        for (const target of [src, row]) {
          add(target, "tagad");
          add(target, group);
        }
        if (group === "paslēpts") for (const [id, state] of Object.entries(fit.states)) if (state === "bad") add(byReason, `${hit.platform} ${id}`);
        csv.push([record.id.slice(0, 8), hit.platform, group, fit.reasons.join("; "), fit.notes.join("; "), irissFitUnknownLabel(fit), hit.title, hit.firstRegistration || hit.year, hit.mileageKm, hit.powerKw, hit.fuel, hit.transmission, hit.bodyType, hit.price].join("\t"));
      }
      orders.push({ id: record.id.slice(0, 8), ...row, jauni: view.newCount, "jauni sarakstā bija": Object.values(own?.status ?? {}).filter((s) => s === "jauns").length });
      expect(view.newCount).toBeLessThanOrEqual(view.shown.length);
    }
    console.table(bySource);
    console.table(byReason);
    console.table(orders);
    if (process.env.IRISS_MERIJUMS_CSV) writeFileSync(process.env.IRISS_MERIJUMS_CSV, csv.join("\n"));
  });
});
