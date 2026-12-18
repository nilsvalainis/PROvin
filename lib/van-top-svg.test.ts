import { describe, expect, it } from "vitest";
import { buildDamageZoneSilhouetteSvg } from "@/lib/damage-zones";
import { buildPaintMapSvg } from "@/lib/paint-map-svg";
import {
  auctionRecordsLookLikeVan,
  DAMAGE_VAN_TOP_DATA_URI,
  DAMAGE_VAN_TOP_TRANSPARENT_DATA_URI,
  isVanVehicle,
  vehicleTopDataUri,
  withVehicleSilhouette,
} from "@/lib/van-top-svg";
import { damageCarTopDataUri, damageCarTopTransparentDataUri } from "@/lib/damage-car-top-uri";

describe("furgona siluets (03.12, variants B)", () => {
  it("atpazīst furgonus pēc kategorijas, CSDD veida un modeļa", () => {
    expect(isVanVehicle({ cocCategory: "N1" })).toBe(true);
    expect(isVanVehicle({ vehicleType: "Kravas furgons" })).toBe(true);
    expect(isVanVehicle({ makeModel: "MERCEDES BENZ VITO 116 CDI" })).toBe(true);
    expect(isVanVehicle({ makeModel: "VOLKSWAGEN TRANSPORTER" })).toBe(true);
    expect(isVanVehicle({ extra: ["Kastenwagen"] })).toBe(true);
  });

  it("vieglie auto un vienasapjoma auto nav furgoni", () => {
    expect(isVanVehicle({ vehicleType: "Vieglais plašlietojuma", makeModel: "MERCEDES BENZ ML 280", cocCategory: "M1" })).toBe(false);
    expect(isVanVehicle({ makeModel: "BMW 530D" })).toBe(false);
    expect(isVanVehicle({ makeModel: "FORD TRANSIT CONNECT" })).toBe(false);
    // AUTO1 «van» = vienasapjoma (BMW 2er Active Tourer).
    expect(auctionRecordsLookLikeVan([{ fields: [{ key: "make", label: "", value: "BMW" }, { key: "model", label: "", value: "2er" }, { key: "bodyType", label: "", value: "van" }] }])).toBe(false);
    expect(auctionRecordsLookLikeVan([{ fields: [{ key: "model", label: "", value: "Sprinter" }] }])).toBe(true);
  });

  it("shēmas furgonam lieto furgona attēlu tajā pašā rāmī, citādi sedanu", () => {
    expect(vehicleTopDataUri(true)).toBe(DAMAGE_VAN_TOP_DATA_URI);
    expect(vehicleTopDataUri(false)).toBe(damageCarTopDataUri());
    const car = buildDamageZoneSilhouetteSvg(["front"], "t1");
    const van = withVehicleSilhouette(true, () => buildDamageZoneSilhouetteSvg(["front"], "t1"));
    // 18.12 (5A): bojājumu siluets lieto caurspīdīgo variantu (bez baltā fona), lakas karte - esošo.
    expect(car).toContain(damageCarTopTransparentDataUri());
    expect(car).not.toContain('fill="#ffffff"/>\n  <image');
    expect(van).toContain(DAMAGE_VAN_TOP_TRANSPARENT_DATA_URI);
    expect(DAMAGE_VAN_TOP_TRANSPARENT_DATA_URI).not.toBe(DAMAGE_VAN_TOP_DATA_URI);
    expect(van).toContain('viewBox="0 0 180 270"');
    const paint = withVehicleSilhouette(true, () => buildPaintMapSvg([]));
    expect(paint).toContain(DAMAGE_VAN_TOP_DATA_URI);
    // Konteksts pēc renderēšanas atjaunojas.
    expect(buildPaintMapSvg([])).toContain(damageCarTopDataUri());
  });

  it("furgonam kreisā priekšējā zona paliek virsbūvē un nepārklāj vējstiklu", () => {
    const van = withVehicleSilhouette(true, () => buildDamageZoneSilhouetteSvg(["front_left"], "t2"));
    const m = van.match(/<rect[^>]*x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"[^>]*url\(#/);
    expect(m).not.toBeNull();
    const [x, y, , h] = m!.slice(1).map(Number);
    expect(x).toBeGreaterThanOrEqual(38);
    expect(y + h).toBeLessThanOrEqual(58);
  });
});
