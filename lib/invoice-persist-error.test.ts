import { describe, expect, it } from "vitest";

import { InvoicePersistError, invoicePersistErrorFromUnknown } from "@/lib/invoice-persist-error";

describe("invoice-persist-error", () => {
  it("InvoicePersistError saglabā kodu", () => {
    const err = new InvoicePersistError("blob_write_failed", "blob_put");
    expect(err.code).toBe("blob_write_failed");
    expect(invoicePersistErrorFromUnknown(err)).toEqual({ code: "blob_write_failed", message: "blob_put" });
  });

  it("nezināms kļūdas objekts", () => {
    expect(invoicePersistErrorFromUnknown(new Error("x"))).toEqual({ code: "unknown", message: "x" });
  });
});