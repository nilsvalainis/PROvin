import { describe, expect, it } from "vitest";
import {
  getTp5CheckoutSubmitMessage,
  reconcileTp5Errors,
  getTp5MiniCheckoutNote,
  getTp5StripeCheckoutProduct,
  isTp5CheckoutSource,
  TP5_STRIPE_CHECKOUT_PRODUCT,
  validateTp5InlineFields,
} from "@/lib/test-pricing-5-inline-checkout";

describe("test-pricing-5 inline checkout", () => {
  it("requires vin or plate; listing url is optional", () => {
    expect(validateTp5InlineFields("", "").ok).toBe(false);
    expect(
      validateTp5InlineFields(
        "https://www.ss.lv/msg/lv/transport/cars/example.html",
        "",
      ).ok,
    ).toBe(false);
    expect(
      validateTp5InlineFields(
        "https://www.ss.lv/msg/lv/transport/cars/example.html",
        "1HGCM82633A004352",
      ).ok,
    ).toBe(true);
    /** Bez sludinājuma saites — derīgs VIN vai numurzīme pietiek. */
    expect(validateTp5InlineFields("", "1HGCM82633A004352").ok).toBe(true);
    expect(validateTp5InlineFields("", "ZZ988").ok).toBe(true);
    expect(validateTp5InlineFields("", "AB-1234").ok).toBe(true);
    const truncated = validateTp5InlineFields("", "W0VZCYHZXN684325");
    expect(truncated.ok).toBe(false);
    if (!truncated.ok) {
      expect(truncated.errors.vin).toBe("Ievadītas 16 no 17 zīmēm");
    }
    /** Numurzīme ārpus 3–6 zīmēm vai nepilns VIN — kļūda. */
    expect(validateTp5InlineFields("", "AB").ok).toBe(false);
    expect(validateTp5InlineFields("", "ABCD123").ok).toBe(false);
    /** Ja saite ievadīta — tai jābūt pilnai (ne tikai sakne). */
    expect(validateTp5InlineFields("https://www.ss.lv", "ZZ988").ok).toBe(false);
  });

  it("localizes validation messages (lv default, en on request)", () => {
    const lv = validateTp5InlineFields("", "");
    expect(lv.ok).toBe(false);
    if (!lv.ok) {
      expect(lv.errors.vin).toBe("Ievadi VIN kodu vai valsts numurzīmi.");
    }
    const en = validateTp5InlineFields("https://www.ss.lv", "", "en");
    expect(en.ok).toBe(false);
    if (!en.ok) {
      expect(en.errors.vin).toBe("Enter the VIN or licence plate number.");
      expect(en.errors.listingUrl).toContain("full link");
    }
  });

  it("recognizes tp5 checkout sources", () => {
    expect(isTp5CheckoutSource("test-pricing-5")).toBe(true);
    expect(isTp5CheckoutSource("test-checkout")).toBe(true);
    expect(isTp5CheckoutSource("home-pricing")).toBe(true);
    expect(isTp5CheckoutSource("test-pricing-2")).toBe(false);
  });

  it("locks tp5 price_data to MINI 3999, AUDITS 9999 and dealer 2499 cents", () => {
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.plus.amountCents).toBe(3999);
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.plus.productName).toBe("PROVIN MINI");
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.plus.productDesc).toContain("Latvijā");
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.plus.productDesc).not.toMatch(/[\u2013\u2014]/);
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.premium.amountCents).toBe(9999);
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.premium.productName).toBe("PROVIN AUDITS");
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.premium.productDesc).toContain("maksas datubāzēs");
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.dealer.amountCents).toBe(2499);
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.dealer.productDesc).toContain("naudas atmaksa");
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.koreaUsa.productDesc).toContain("Korejas");
    expect(getTp5StripeCheckoutProduct("dealer")?.productName).toContain("dīlera");
    expect(getTp5StripeCheckoutProduct("premium")?.productName).toBe("PROVIN AUDITS");
    expect(getTp5StripeCheckoutProduct("mini")).toBeNull();
    expect(getTp5StripeCheckoutProduct("plus", "en")?.productDesc).toContain("Latvia");
    expect(getTp5StripeCheckoutProduct("plus", "lv")?.productDesc).toContain("Latvijā");
    expect(getTp5StripeCheckoutProduct("dealer", "en")?.productName).toBe(
      "Official dealer service history data",
    );
    expect(getTp5StripeCheckoutProduct("koreaUsa", "en")?.productName).toBe("USA & KOREA");
    expect(getTp5StripeCheckoutProduct("premium", "en")?.productName).toBe("PROVIN AUDITS");
    expect(getTp5StripeCheckoutProduct("dealer", "de")?.productName).toContain("Händlers");
    expect(getTp5StripeCheckoutProduct("plus", "ru")?.productDesc).toContain("Латвии");
    expect(getTp5MiniCheckoutNote("de")).toContain("Lettland");
    const badVin = validateTp5InlineFields("", "AB", "en");
    expect(badVin.ok).toBe(false);
    if (!badVin.ok) {
      expect(badVin.errors.vin).toMatch(/3-6/);
      expect(badVin.errors.vin).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it("uses Latvian product copy on Stripe Checkout", () => {
    expect(getTp5MiniCheckoutNote()).toContain("Latvijā ekspluatētiem");
    expect(getTp5MiniCheckoutNote()).toContain("PROVIN AUDITU");
    expect(getTp5MiniCheckoutNote()).not.toMatch(/[\u2013\u2014]/);
    expect(getTp5MiniCheckoutNote("en")).toContain("used in Latvia");
    expect(getTp5CheckoutSubmitMessage("plus")).toBe(getTp5MiniCheckoutNote());
    expect(getTp5CheckoutSubmitMessage("premium")).toBeNull();
    expect(getTp5CheckoutSubmitMessage("dealer")).toContain("Ja neatradīsim nevienu ierakstu - atgriezīsim naudu");
    expect(getTp5CheckoutSubmitMessage("koreaUsa")).toContain("Korejas");
    expect(getTp5CheckoutSubmitMessage("dealer")).not.toMatch(/[\u2013\u2014]/);
  });
});

describe("VIN kļūda pasaka, cik zīmju ievadīts", () => {
  const vinError = (vin: string, locale: string) => {
    const r = validateTp5InlineFields("", vin, locale);
    return r.ok ? null : (r.errors.vin ?? null);
  };

  it("9 zīmes: skaits visās četrās valodās", () => {
    expect(vinError("WVWZZZ3CZ", "lv")).toBe("Ievadītas 9 no 17 zīmēm");
    expect(vinError("WVWZZZ3CZ", "en")).toBe("9 of 17 characters entered");
    expect(vinError("WVWZZZ3CZ", "de")).toBe("9 von 17 Zeichen eingegeben");
    expect(vinError("WVWZZZ3CZ", "ru")).toBe("Введено 9 из 17 символов");
  });

  it("skaita normalizētās zīmes (atstarpes neskaita)", () => {
    expect(vinError("WVW ZZZ 3CZ", "lv")).toBe("Ievadītas 9 no 17 zīmēm");
  });

  it("tukšam laukam savs teksts visās valodās, atšķirīgs no skaita", () => {
    for (const locale of ["lv", "en", "de", "ru"]) {
      const empty = vinError("", locale);
      expect(empty, locale).toBeTruthy();
      expect(empty).not.toMatch(/\d/);
      expect(empty).not.toBe(vinError("WVWZZZ3CZ", locale));
    }
  });

  it("īss ievads (iespējama numurzīme) skaitu nerāda, burti I/O/Q - esošais teksts", () => {
    expect(vinError("AB", "lv")).toContain("3-6");
    expect(vinError("WVWZZZ3CZJE12345O", "en")).toBe("A VIN never contains the letters I, O or Q.");
  });

  it("derīgs VIN un numurzīme kļūdu nedod", () => {
    expect(vinError("1HGCM82633A004352", "lv")).toBeNull();
    expect(vinError("AB-1234", "lv")).toBeNull();
  });
});

describe("kļūda pazūd, tiklīdz lauks izlabots", () => {
  const bad = { listingUrl: "Saitei jābūt pilnai adresei uz konkrētu sludinājumu.", vin: "Ievadītas 9 no 17 zīmēm" };
  const url = "https://www.ss.lv/msg/lv/transport/cars/example.html";

  it("izlabota saite noņem tikai saites kļūdu", () => {
    const next = reconcileTp5Errors(bad, url, "WVWZZZ3CZ", "lv");
    expect(next.listingUrl).toBeUndefined();
    expect(next.vin).toBeTruthy();
  });

  it("izlabots VIN noņem VIN kļūdu, saites kļūda paliek", () => {
    const next = reconcileTp5Errors(bad, "https://www.ss.lv", "1HGCM82633A004352", "lv");
    expect(next.vin).toBeUndefined();
    expect(next.listingUrl).toBe(bad.listingUrl);
  });

  it("nekas nav izlabots: atgriež to pašu objektu (nav liekas pārzīmēšanas)", () => {
    const same = { listingUrl: bad.listingUrl };
    expect(reconcileTp5Errors(same, "https://www.ss.lv", "", "lv")).toBe(same);
    const none = {};
    expect(reconcileTp5Errors(none, url, "", "lv")).toBe(none);
  });

  it("saite izlabota un lauks tukšs (nav obligāts): kļūda pazūd", () => {
    expect(reconcileTp5Errors({ listingUrl: bad.listingUrl }, "", "", "lv")).toEqual({});
  });
});

