import { describe, expect, it } from "vitest";

import { irissListingSalonHref, irissLogistikaPurchasePrefill } from "@/lib/iriss-listing-card-actions";
import { parseLogisticsListingHtml } from "@/lib/iriss-logistics-listing-parse";

/* Auto1 iekšējs 17 zīmju ID (sk. iriss-piedavajumi-list-display.test.ts) un izdomāts VIN. */
const HASH = "23631FD56A3D73DC7";
const VIN = "WVWZZZ3CZKE012345";

const query = (href: string) => new URL(href, "https://x.test").searchParams;
const listing = (vin: string) => ({ platform: "auto1", detailUrl: "https://www.auto1.com/x", manufacturer: "Skoda", title: "Skoda Kodiaq", vin });

describe("izsoles iekšējais ID nenonāk Loģistikā kā VIN", () => {
  it("«Pievienot salonam»: hash netiek padots, īsts VIN paliek", () => {
    expect(query(irissListingSalonHref(listing(HASH))).get("vin")).toBeNull();
    expect(query(irissListingSalonHref(listing(VIN))).get("vin")).toBe(VIN);
  });

  it("vecā saitē ar hash VIN lauks paliek tukšs", () => {
    const prefill = (vin: string) => irissLogistikaPurchasePrefill(new URLSearchParams({ nopirkts: "1", vin }));
    expect(prefill(HASH)?.vin).toBe("");
    expect(prefill(VIN)?.vin).toBe(VIN);
  });

  it("no sludinājuma lapas nolasa VIN, nevis hash", () => {
    const parse = (body: string) => parseLogisticsListingHtml(`<html><title>Skoda</title><body>${body}</body></html>`, "https://www.auto1.com/x").vin;
    expect(parse(`VIN: ${HASH}`)).toBe("");
    expect(parse(`VIN: ${VIN}`)).toBe(VIN);
  });
});
