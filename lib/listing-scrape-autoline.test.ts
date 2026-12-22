import { describe, expect, it } from "vitest";

import { parseListingHtmlForUrl } from "@/lib/listing-scrape";
import { isAutolineHost } from "@/lib/listing-scrape-autoline";

/** Struktūra kā īstajā autoline.lv lapā (12.2026), dati izdomāti. */
const CODE = "26070418462215066100";
const URL_AD = `https://autoline.lv/-/pardosana/furgoni/MAN/TGL--${CODE}`;
const NOW = new Date("2026-12-22T12:00:00Z");
const item = (field: string, value = "") =>
  `<div class="item ${value ? "" : "with-empty-tick"}"> <span class="field">${field}</span> <span class="value"> ${value} </span> </div>`;
const img = (id: string, size: string, code = CODE) => `<img data-src="https://img.linemedia.com/img/s/box-truck---${id}_${size}--${code}.jpg">`;

function page(main: string) {
  return `<html><head><meta property="og:title" content="MAN TGL kravas automa&scaron;īna"></head><body>
    ${img("1783179982387905384", "big")}${img("1783179982387905384", "common")}${img("1783179982719769190", "big")}
    <div class="block" data-id="main">${main}</div>
    <div class="block with-analytic" data-id="gearbox"><strong class="title">Ātrumkārba</strong>${item("Tips:", "automāts")}</div>
    <div class="block" data-id="additional-options"><strong class="title">Papildus opcijas</strong>${item("Kondicionieris")}${item("ABS")}${item("Elektriskie logi:", "priekšā")}</div>
    <div class="sf-texts">apraksts</div>
    <div class="item sales-list-item"><span class="field">Nobraukums:</span> <span class="value">1 km</span></div>${img("1783179982000000000", "big", "26010101010000000000")}
  </body></html>`;
}

describe("autoline sludinājums", () => {
  const main = [
    item("Marka:", "<a href='#'>MAN</a>"),
    item("Tips:", "furgons"),
    item("Nobraukums:", "423 000 km"),
    item("Atrašanās vieta:", `<span class="loc-country">Polija</span> <span class="loc-distance s-x">7581 km no jums</span>`),
    item("Ievietošanas datums:", "šodien"),
  ].join("");

  it("nolasa datumu, opcijas un bilžu skaitu", () => {
    const r = parseListingHtmlForUrl(page(main), URL_AD, NOW);
    expect(r.pageTitle).toBe("MAN TGL kravas automašīna");
    expect(r.currentKm).toBe("423 000 km");
    expect(r.photoCount).toBe(2);
    expect(r.options).toEqual([
      { label: "Marka", value: "MAN" },
      { label: "Tips", value: "furgons" },
      { label: "Nobraukums", value: "423 000 km" },
      { label: "Atrašanās vieta", value: "Polija" },
      { label: "Ātrumkārba - Tips", value: "automāts" },
      { label: "Elektriskie logi", value: "priekšā" },
      { label: "Papildus opcijas", value: "Kondicionieris, ABS" },
    ]);
  });

  it("datums ir pirmā ievietošana, nevis atjaunošana «šodien»", () => {
    const r = parseListingHtmlForUrl(page(main), URL_AD, NOW);
    expect(r.postedDateRaw).toBe("04.07.2026");
    expect(r.daysListed).toBe(171);
    const noCode = parseListingHtmlForUrl(page(main), "https://autoline.lv/-/pardosana/x", NOW);
    expect(noCode.postedDateRaw).toBeNull();
    expect(noCode.options).toContainEqual({ label: "Ievietošanas datums", value: "šodien" });
    expect(parseListingHtmlForUrl(page(main), "https://autoline.lv/-/x--99139918462215066100", NOW).postedDateRaw).toBeNull();
  });

  it("bez norādīta nobraukuma attālumu līdz auto nesauc par km", () => {
    const r = parseListingHtmlForUrl(page(main.replace(/<div class="item "> <span class="field">Nobraukums[\s\S]*?<\/div>/, "")), URL_AD, NOW);
    expect(r.currentKm).toBeNull();
  });

  it("citi portāli iet pa veco ceļu", () => {
    expect(isAutolineHost("www.autoline.info")).toBe(true);
    for (const h of ["autoplius.lt", "myautoline-fake.com.evil.example", "ss.lv"]) expect(isAutolineHost(h)).toBe(false);
  });
});
