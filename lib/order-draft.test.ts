import { describe, expect, it } from "vitest";
import {
  ORDER_DRAFT_STORAGE_KEY,
  clearOrderDraft,
  orderBarShowsDealer,
  parseOrderDraft,
  readOrderDraft,
  writeOrderDraft,
  type OrderDraft,
} from "@/lib/order-draft";

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    raw: m,
  };
}

const draft: OrderDraft = {
  plan: "dealer",
  chosen: true,
  vin: "WVWZZZ3CZJE123456",
  listingUrl: "https://www.ss.lv/msg/lv/transport/cars/example.html",
  urgent: true,
};

describe("pasūtījuma melnraksts cilnes atmiņā", () => {
  it("saglabā un atjauno paketi, VIN, saiti un termiņu", () => {
    const st = memoryStorage();
    writeOrderDraft(draft, st);
    expect(readOrderDraft(st)).toEqual(draft);
  });

  it("e-pastu neglabā pat tad, ja kāds to pieliek objektam", () => {
    const st = memoryStorage();
    writeOrderDraft({ ...draft, email: "klients@example.com" } as OrderDraft, st);
    expect(st.raw.get(ORDER_DRAFT_STORAGE_KEY)).not.toContain("klients@example.com");
    expect(Object.keys(readOrderDraft(st) ?? {}).sort()).toEqual(["chosen", "listingUrl", "plan", "urgent", "vin"]);
  });

  it("tukšs un noklusēts melnraksts neko neglabā un izdzēš vecu", () => {
    const st = memoryStorage();
    writeOrderDraft(draft, st);
    writeOrderDraft({ plan: "audits", chosen: false, vin: "", listingUrl: "", urgent: false }, st);
    expect(readOrderDraft(st)).toBeNull();
  });

  it("pēc veiksmīgas apmaksas notīra", () => {
    const st = memoryStorage();
    writeOrderDraft(draft, st);
    clearOrderDraft(st);
    expect(readOrderDraft(st)).toBeNull();
  });

  it("bojāts vai svešs saturs nesalauž lapu", () => {
    expect(parseOrderDraft("{nav json")).toBeNull();
    expect(parseOrderDraft('{"plan":"hack"}')).toBeNull();
    expect(parseOrderDraft(null)).toBeNull();
    expect(parseOrderDraft('{"plan":"audits"}')).toEqual({ plan: "audits", chosen: false, vin: "", listingUrl: "", urgent: false });
  });

  it("krātuve nepieejama: nemet kļūdu", () => {
    expect(() => writeOrderDraft(draft, null)).not.toThrow();
    expect(readOrderDraft(null)).toBeNull();
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    expect(() => writeOrderDraft(draft, broken)).not.toThrow();
    expect(readOrderDraft(broken)).toBeNull();
    expect(() => clearOrderDraft(broken)).not.toThrow();
  });
});

describe("apakšējā josla seko klienta izvēlei", () => {
  it("izvēlēts audits: audits arī tad, ja dīlera dati akcijā", () => {
    expect(orderBarShowsDealer({ plan: "audits", chosen: true }, true)).toBe(false);
  });
  it("izvēlēti dīlera dati: dīlera teksts bez akcijas noklusējuma", () => {
    expect(orderBarShowsDealer({ plan: "dealer", chosen: true }, false)).toBe(true);
  });
  it("nav izvēles: hero noklusējums (audits; dīlera dati tikai BF zīmola akcijā)", () => {
    expect(orderBarShowsDealer(null, false)).toBe(false);
    expect(orderBarShowsDealer(null, true)).toBe(true);
    expect(orderBarShowsDealer({ plan: "audits", chosen: false }, false)).toBe(false);
  });
});
