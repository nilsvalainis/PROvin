import { describe, expect, it } from "vitest";
import {
  IrissPavadzimesIndexParseError,
  parseIrissPavadzimesIndexText,
} from "@/lib/iriss-pavadzimes-index-parse";

describe("parseIrissPavadzimesIndexText", () => {
  it("parsē derīgu indeksu", () => {
    const doc = parseIrissPavadzimesIndexText(
      JSON.stringify({
        version: 1,
        updatedAt: "2026-01-01T00:00:00.000Z",
        items: [{ id: "pav_zz999test0001", number: "PZZ999", plate: "ZZ999", fileName: "a.pdf", source: "upload" }],
      }),
      "2026-01-01T00:00:00.000Z",
    );
    expect(doc.items).toHaveLength(1);
    expect(doc.items[0]?.id).toBe("pav_zz999test0001");
  });

  it("met kļūdu bojātam JSON, nevis tukšu indeksu", () => {
    expect(() => parseIrissPavadzimesIndexText("{ not-json")).toThrow(IrissPavadzimesIndexParseError);
    try {
      parseIrissPavadzimesIndexText("{ not-json");
    } catch (err) {
      expect(err).toBeInstanceOf(IrissPavadzimesIndexParseError);
      expect((err as IrissPavadzimesIndexParseError).code).toBe("json_syntax");
    }
  });

  it("met kļūdu, ja sakne nav objekts", () => {
    expect(() => parseIrissPavadzimesIndexText("[]")).toThrow(IrissPavadzimesIndexParseError);
  });
});