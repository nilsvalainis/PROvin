import { describe, expect, it } from "vitest";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { buildOrderSourceRows, ORDER_PHONE_SOURCES, ORDER_SUB_TITLE, orderSourceNote } from "@/lib/admin-order-phone-overview";

describe("pasūtījuma pārskats telefonā", () => {
  it("fakts: jaunākais datētais rādījums (arī jauktos datuma formātos) un negadījumu skaits", () => {
    expect(
      orderSourceNote([
        { serviceHistory: [{ date: "01.02.2024", odometer: "150 000" }, { date: "2026-03-14", odometer: "184200" }, { date: "", odometer: "999999" }], incidents: [{ csngDate: "11.02.2022", lossAmount: "" }, { csngDate: "", lossAmount: "" }] },
      ]),
    ).toBe("14.03.2026 · 184 200 km · 1 negadījums");
    expect(orderSourceNote([{ mileage: [{ date: "", odometer: "" }] }])).toBe("");
  });

  it("tukšā pasūtījumā visi avoti ir «bez datiem»; neviens nepazūd", () => {
    const r = buildOrderSourceRows(createDefaultSourceBlocks(), {}, {});
    expect(r.filled).toEqual([]);
    expect(r.empty).toHaveLength(ORDER_PHONE_SOURCES.length);
  });

  it("kļūda pārspēj pārējos statusus; dati ir svarīgāki par «Nav datu» no citas ielases", () => {
    const r = buildOrderSourceRows(
      createDefaultSourceBlocks(),
      { csdd: "complete", mnt_ee: "complete", lkf_ee: "partial", ltab: "empty" },
      { csdd: { tone: "no_data", label: "x" }, ltab: { tone: "failed", label: "y" } } as never,
    );
    const by = Object.fromEntries(r.filled.map((x) => [x.sub, x.status]));
    expect(by).toEqual({ csdd: "Ielasīts", ltab: "Kļūda", estonia: "Daļēji" });
  });

  it("katram avotam ir apakšlapas nosaukums", () => {
    for (const s of ORDER_PHONE_SOURCES) expect(ORDER_SUB_TITLE[s.sub]).toBe(s.label);
  });
});
