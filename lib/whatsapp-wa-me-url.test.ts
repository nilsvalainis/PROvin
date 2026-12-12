import { describe, expect, it } from "vitest";
import {
  buildWaMeUrl,
  prepareWhatsAppTextForUrl,
  sanitizeWhatsAppOutText,
  truncateTextForWaMeEncodedUrl,
  WHATSAPP_WA_ME_TRUNCATION_SUFFIX,
} from "@/lib/whatsapp-wa-me-url";

describe("buildWaMeUrl", () => {
  it("normalizē LV un ārzemju numurus un kodē tekstu", () => {
    const url = buildWaMeUrl("+371 2000 0000", "Sveiki, Anna!");
    expect(url).toBe("https://wa.me/37120000000?text=Sveiki%2C%20Anna!");
  });

  it("LV 8 cipari bez valsts koda", () => {
    expect(buildWaMeUrl("20000000", "a").startsWith("https://wa.me/37120000000?text=")).toBe(true);
  });

  it("nepieliek 371 ārzemju numuram", () => {
    expect(buildWaMeUrl("+49 1500000000", "Hallo").startsWith("https://wa.me/491500000000?text=")).toBe(true);
    expect(buildWaMeUrl("0037061234567", "Labas").startsWith("https://wa.me/37061234567?text=")).toBe(true);
  });

  it("bez tālruņa atstāj tikai text parametrā", () => {
    expect(buildWaMeUrl(null, "a b")).toBe("https://wa.me/?text=a%20b");
  });

  it("kodē LV burtus, &, #, jaunas rindas un emoji", () => {
    const raw = "Rūsa & korozija?\nVIN: ZZ999ZZ999ZZZZZZZ\n😊";
    const url = buildWaMeUrl("+371 20000000", raw);
    expect(url.startsWith("https://wa.me/37120000000?text=")).toBe(true);
    expect(decodeURIComponent(url.split("?text=")[1]!)).toBe(raw);
  });
});

describe("sanitizeWhatsAppOutText", () => {
  it("noņem neaizpildītus vietturus un undefined/null", () => {
    expect(sanitizeWhatsAppOutText("{{summa}} Jau {{vin}}")).toBe("Jau");
    expect(sanitizeWhatsAppOutText("A {saite} B")).toBe("A B");
    expect(sanitizeWhatsAppOutText("undefined")).toBe("");
    expect(sanitizeWhatsAppOutText("null")).toBe("");
  });
});

describe("truncateTextForWaMeEncodedUrl", () => {
  it("saīsina ļoti garu tekstu ar skaidru beigu zīmi", () => {
    const long = "X".repeat(4000);
    const out = prepareWhatsAppTextForUrl(long);
    expect(out.endsWith(WHATSAPP_WA_ME_TRUNCATION_SUFFIX)).toBe(true);
    expect(encodeURIComponent(out).length).toBeLessThanOrEqual(2048);
  });

  it("neaiztiek īsu tekstu", () => {
    const s = "Īss.";
    expect(truncateTextForWaMeEncodedUrl(s)).toBe(s);
  });
});