import { describe, expect, it } from "vitest";
import { oneautoBlockedCountry } from "@/lib/oneauto-region";
import { asvFetchErrorLv } from "@/lib/asv-ingest-errors";

describe("OneAuto RU/BY ierobežojums (licences 9. p.)", () => {
  it("Stripe norēķinu valsts", () => {
    expect(oneautoBlockedCountry({ billingCountry: "RU" })).toBe("RU");
    expect(oneautoBlockedCountry({ billingCountry: "by" })).toBe("BY");
    expect(oneautoBlockedCountry({ billingCountry: "LV" })).toBeNull();
    expect(oneautoBlockedCountry({})).toBeNull();
  });

  it("adrese: Stripe formāts «…, RU» un valsts nosaukums", () => {
    expect(oneautoBlockedCountry({ companyAddress: "Tverskaya 1, 125009 Moscow, RU" })).toBe("RU");
    expect(oneautoBlockedCountry({ companyAddress: "Minsk, Belarus" })).toBe("BY");
    expect(oneautoBlockedCountry({ companyAddress: "г. Москва, Россия" })).toBe("RU");
    expect(oneautoBlockedCountry({ companyAddress: "Brīvības iela 1, LV-1010 Rīga, LV" })).toBeNull();
    // «Ru» kā ielas daļa nav valsts
    expect(oneautoBlockedCountry({ companyAddress: "Rūpniecības iela 5, Rīga" })).toBeNull();
  });

  it("B2B partneris: adrese vai PVN nr.", () => {
    expect(oneautoBlockedCountry({ partnerCompanyAddress: "Minsk, BY" })).toBe("BY");
    expect(oneautoBlockedCountry({ partnerCompanyReg: "RU7701234567" })).toBe("RU");
    expect(oneautoBlockedCountry({ partnerCompanyReg: "LV40003000000" })).toBeNull();
  });

  it("tālrunis: +375 = BY, +7 9xx = RU, Kazahstāna +7 7xx - nē", () => {
    expect(oneautoBlockedCountry({ phones: ["+375 29 123 45 67"] })).toBe("BY");
    expect(oneautoBlockedCountry({ phones: [null, "+7 912 345 67 89"] })).toBe("RU");
    expect(oneautoBlockedCountry({ phones: ["+7 701 234 56 78"] })).toBeNull();
    expect(oneautoBlockedCountry({ phones: ["+371 20 000 000"] })).toBeNull();
  });

  it("ASV joslai teksts latviski", () => {
    expect(asvFetchErrorLv("oneauto_region_blocked")).toBe("OneAuto nav pieejams (RU/BY).");
  });
});
