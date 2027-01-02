import assert from "node:assert/strict";
import test from "node:test";

import { yearOf } from "../items.mjs";
import { readFileSync } from "node:fs";

import { auto1ApiTemplate, auto1DetailFromJson, auto1PhotoIdentity, auto1PhotoOtherStock, auto1ListApiRe, auto1SearchPageUrl, auto1Stage, findCarArrays, isAuto1EmptySearchJson, looksLikeAuto1EmptyResultsPage, mapAuto1Car } from "./auto1.mjs";

/** yearOf(String(ms)) šeit atrod "1960", kalendāra gads ir 2010. */
const REG_MS = 1262304196000;
const START_MS = Date.parse("2026-10-08T08:00:00.000Z");
const END_MS = Date.parse("2026-10-08T16:00:00.000Z");

function hit(over = {}) {
  return {
    id: 987654,
    stockNumber: "BW03512",
    manufacturer: "060",
    manufacturerName: "BMW",
    modelDescription: "320d",
    mainType: "3",
    subType: "320",
    firstRegistrationDate: REG_MS,
    km: 84500,
    fuelType: "Diesel",
    gearType: "Automatic",
    kw: 140,
    lastTopBidValue: null,
    minimumBid: 450000,
    auctionStartPrice: 400000,
    buyNowPrice: 890000,
    expectedPriceDisplay: 820000,
    mainImageFullUrl: "",
    images: [{ fullUrl: "https://img-pa.auto1.com/img/BW03512.jpg" }],
    location: { lat: 52.52, lon: 13.4 },
    currentLocation: { city: "Berlin", country: "DE" },
    countryCode: "DE",
    auctionStartDatetime: START_MS,
    auctionEndDatetime: END_MS,
    auctionSecLeft: 3600,
    auctionIdentifier: "auc-1",
    auctionType: "24D2",
    salesVatType: 1053,
    taxDeduction: false,
    sourceCountry: "DE",
    owningCountry: "DE",
    ...over,
  };
}

test("search endpoint is the default list API", () => {
  const re = auto1ListApiRe("");
  assert.equal(re.test("https://www.auto1.com/v1/car-search/cars/search/abc-123"), true);
  assert.equal(re.test("https://www.auto1.com/api/vehicles"), false);
});

test("hits[0] maps cents, ms dates, stockNumber and image fullUrl", () => {
  assert.equal(yearOf(String(REG_MS)), "1960");
  const body = { totalHits: 1, hits: [hit()], aggregations: {}, serverTime: START_MS };
  const cars = findCarArrays(body);
  assert.equal(cars.length, 1);
  const item = mapAuto1Car(cars[0][0], END_MS - 1000);

  assert.equal(item.externalId, "987654");
  assert.equal(item.stockNumber, "BW03512");
  assert.equal(item.manufacturer, "BMW");
  assert.equal(item.title, "BMW 320d");
  assert.equal(item.manufacturer.includes("060"), false);
  assert.equal(item.year, "2010");
  assert.equal(item.firstRegistration, "2010-01-01");
  assert.equal(item.mileageKm, 84500);
  assert.equal(item.fuel, "Diesel");
  assert.equal(item.transmission, "Automatic");
  assert.equal(item.powerKw, "140");
  assert.equal(item.countryCode, "DE");
  assert.equal(item.priceCurrent, null);
  assert.equal(item.priceMinimal, 4500);
  assert.equal(item.priceStart, 4000);
  assert.equal(item.priceBuyNow, 8900);
  assert.equal(item.expectedPrice, 8200);
  assert.equal(item.imageUrl, "https://img-pa.auto1.com/img/BW03512.jpg");
  assert.equal(item.location, "Berlin, DE");
  assert.equal(item.location.includes("52.52"), false);
  assert.equal(item.auctionStartAt, "2026-10-08T08:00:00.000Z");
  assert.equal(item.auctionEndAt, "2026-10-08T16:00:00.000Z");
  assert.equal(item.auctionId, "auc-1");
  assert.equal(item.auctionStage, "IN_AUCTION");
  assert.equal(item.vatNote, "salesVatType 1053");
  assert.equal(item.salesVatType, 1053);
  assert.equal(item.taxDeduction, false);
  assert.equal(item.sourceCountry, "DE");
  assert.equal(item.owningCountry, "DE");
  assert.equal(item.detailUrl, "https://www.auto1.com/en/app/merchant/car/BW03512");
});

test("search page URL always sets page, even when the saved URL has none", () => {
  assert.equal(
    auto1SearchPageUrl("https://www.auto1.com/en/app/merchant/cars?channel=24h", 2),
    "https://www.auto1.com/en/app/merchant/cars?channel=24h&page=2",
  );
  assert.equal(
    auto1SearchPageUrl("https://www.auto1.com/en/app/merchant/cars?channel=24h&page=1", 3),
    "https://www.auto1.com/en/app/merchant/cars?channel=24h&page=3",
  );
});

test("empty results page text is ok with 0 cars (Volvo S60 / BMW X3 searches)", () => {
  assert.equal(looksLikeAuto1EmptyResultsPage("No cars found for this search"), true);
  assert.equal(looksLikeAuto1EmptyResultsPage("0 results"), true);
  assert.equal(looksLikeAuto1EmptyResultsPage("BMW 320d in auction"), false);
});

test("live-shaped hit with mainImageFullUrl null uses images[].fullUrl", () => {
  const item = mapAuto1Car(hit({ mainImageFullUrl: null }));
  assert.equal(item.imageUrl, "https://img-pa.auto1.com/img/BW03512.jpg");
});

test("vatRate comes from finance, never meta.prices; seller country is not currentLocation", () => {
  const margin = mapAuto1Car(
    hit({
      currentLocation: { city: "Berlin", country: "DE" },
      countryCode: "BE",
      sourceCountry: "BE",
      owningCountry: "BE",
      meta: { finance: { vatRate: null, sourceCountryCode: "BE" }, prices: { vatRate: 21 } },
    }),
  );
  assert.equal(margin.vatRate, null);
  assert.equal(margin.sourceCountry, "BE");
  assert.equal(margin.countryCode, "BE");
  const gross = mapAuto1Car(hit({ meta: { finance: { vatRate: 19 } } }));
  assert.equal(gross.vatRate, 19);
});

test("empty search hits/totalHits is ok with 0 cars, not a missing-JSON error", () => {
  assert.equal(isAuto1EmptySearchJson({ totalHits: 0, hits: [], aggregations: {}, serverTime: START_MS }), true);
  assert.equal(isAuto1EmptySearchJson({ hits: [] }), true);
  assert.equal(isAuto1EmptySearchJson({ totalHits: 0 }), true);
  assert.equal(isAuto1EmptySearchJson({ totalHits: 1, hits: [hit()] }), false);
  assert.equal(findCarArrays({ totalHits: 0, hits: [] }).length, 0);
});

test("title falls back to mainType and subType, image prefers mainImageFullUrl, bid is cents", () => {
  const item = mapAuto1Car(
    hit({
      modelDescription: "",
      mainImageFullUrl: "https://img-pa.auto1.com/img/main.jpg",
      lastTopBidValue: 512300,
    }),
  );
  assert.equal(item.title, "BMW 3 320");
  assert.equal(item.imageUrl, "https://img-pa.auto1.com/img/main.jpg");
  assert.equal(item.priceCurrent, 5123);
});

test("maps vin, color, body and doors when the hit has them", () => {
  const item = mapAuto1Car(
    hit({
      vin: "WBAZZZ8V0K1237731",
      colorName: "Black",
      bodyType: "SUV",
      doorCount: 5,
    }),
  );
  assert.equal(item.vin, "WBAZZZ8V0K1237731");
  assert.equal(item.vinSource, "source");
  assert.equal(item.color, "Black");
  assert.equal(item.bodyType, "SUV");
  assert.equal(item.doorCount, "5");
  assert.equal(mapAuto1Car(hit()).vin, undefined);
});

test("maps DOCUMENT images to documentImageUrls and templates discovered APIs", () => {
  const item = mapAuto1Car(
    hit({
      images: [
        { fullUrl: "https://img-pa.auto1.com/img/hero.jpg", type: "EXTERIOR" },
        { fullUrl: "https://img-pa.auto1.com/img/schein.jpg", type: "DOCUMENT" },
      ],
    }),
  );
  assert.deepEqual(item.documentImageUrls, ["https://img-pa.auto1.com/img/schein.jpg"]);
  assert.equal(auto1ApiTemplate("https://www.auto1.com/v1/car-search/cars/search/abc-123"), "/v1/car-search/cars/search/:id");
  assert.equal(auto1ApiTemplate("https://www.auto1.com/v1/merchant/car/BW03512"), "/v1/merchant/car/:stock");
});

test("stage uses auction times or seconds when auctionType is empty", () => {
  const during = hit({ auctionType: "" });
  assert.equal(auto1Stage(during, START_MS + 1000), "IN_AUCTION");
  assert.equal(auto1Stage(during, END_MS + 1000), "AFTER_AUCTION");
  assert.equal(auto1Stage(hit({ auctionType: "", auctionStartDatetime: null, auctionEndDatetime: null, auctionSecLeft: 12 }), 0), "IN_AUCTION");
  assert.equal(auto1Stage(hit({ auctionType: "", auctionStartDatetime: null, auctionEndDatetime: null, auctionSecLeft: 0 }), 0), "AFTER_AUCTION");
});

// Nils 02.12: «Dati pēc VIN» bija tikai 10 redzamās pozīcijas. Fikstūra - sintētisks car-details-view (bez personas datiem).
const FX = JSON.parse(readFileSync(new URL("./fixtures/auto1-car-details.json", import.meta.url), "utf8"));

test("auto1DetailFromJson: visas «Dati pēc VIN» pozīcijas (arī aiz «Show more»), aprīkojums kā lapā", () => {
  const r = auto1DetailFromJson(FX.bodies, "XX12345");
  const vin = r.lists.find((l) => /IDENTIFICATION NUMBER/.test(l.heading));
  assert.equal(vin.items.length, 14);
  assert.equal(vin.items[0], "Driver Assistance System: Front collision warning");
  assert.ok(vin.items.includes("Ventilated front seats"));
  // Bez tulkojuma -> oriģināls (tulko PROVIN izsoļu tulkojumu plūsma).
  assert.ok(vin.items.includes("Komfortzugang"));
  assert.ok(!vin.items.includes("Other car item"));
  const eq = r.lists.find((l) => l.heading === "CAR EQUIPMENT");
  assert.deepEqual(eq.items, ["Towbar Trailer hitch", "Heated seats Seat heating front Seat heating rear", "ABS Anti-lock Braking System (ABS)"]);
});

test("auto1DetailFromJson: bildes - auto, izceltās, bojājumu, servisa; bez dublikātiem un citu auto", () => {
  const r = auto1DetailFromJson(FX.bodies, "XX12345");
  const ids = r.photos.map((u) => auto1PhotoIdentity(u).split("_")[1][0]);
  assert.deepEqual(ids, ["1", "2", "3", "4", "E", "D", "F"]);
  assert.ok(r.photos.every((u) => !/YY99999/.test(u)));
  assert.deepEqual(auto1DetailFromJson(FX.bodies, "AB00000"), { lists: [], photos: [] });
  assert.deepEqual(auto1DetailFromJson(null, "XX12345"), { lists: [], photos: [] });
});

test("auto1PhotoIdentity / auto1PhotoOtherStock: izmēra prefiksi un «Similar cars»", () => {
  const base = "https://img-pa.auto1.com/img91/41/91418a0b902c4d66102400320f8fc19b/pa/";
  const h = "48b518fed21f59b9e21eafa621e0a1ef";
  const id = auto1PhotoIdentity(`${base}SJ05832_${h}.jpg`);
  assert.equal(id, `SJ05832_${h}`.toUpperCase());
  assert.equal(auto1PhotoIdentity(`${base}sr-x2-SJ05832_${h}.jpg`), id);
  assert.equal(auto1PhotoIdentity(`${base}max-SJ05832_${h}.jpg`), id);
  assert.equal(auto1PhotoIdentity("https://img-pa.auto1.com/video/x/overview_engine_video.mp4"), "");
  assert.equal(auto1PhotoOtherStock(`${base}sr-x2-GT82129_${h}.jpg`, "SJ05832"), true);
  assert.equal(auto1PhotoOtherStock(`${base}sr-x2-SJ05832_${h}.jpg`, "sj05832"), false);
  assert.equal(auto1PhotoOtherStock("https://img-pa.auto1.com/a/1.jpg", "SJ05832"), false);
});

test("mapAuto1Car: emisiju klase un tilpums no saraksta, ja Auto1 tos dod", () => {
  const item = mapAuto1Car({ id: 1, stockNumber: "KV43259", manufacturerName: "Volvo", kw: 110, emissionStandard: "EURO5", ccm: 1984 });
  assert.equal(item.emissionStandard, "EURO5");
  assert.equal(item.engineCc, 1984);
  const bare = mapAuto1Car({ id: 2, stockNumber: "DK49224", manufacturerName: "Volvo", kw: 110 });
  assert.equal(bare.emissionStandard, undefined);
  assert.equal(bare.engineCc, undefined);
});
