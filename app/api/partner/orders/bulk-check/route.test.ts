import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/b2b-partner-auth", () => ({
  resolveActiveB2bPartner: vi.fn(async () => ({ id: "partner_demo", name: "Demo" })),
}));
vi.mock("@/lib/b2b-partner-vin-dedup", () => ({
  findPartnerVinOrdersMap: vi.fn(async () => new Map()),
}));

import { POST } from "@/app/api/partner/orders/bulk-check/route";

function multipart(file: File, fields: Record<string, string> = {}): Request {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  form.set("file", file);
  return new Request("https://demo.provin.lv/api/partner/orders/bulk-check", { method: "POST", body: form });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/partner/orders/bulk-check (multipart)", () => {
  it("pārāk liels XLSX -> 400 file_too_large", async () => {
    const big = new File([new Uint8Array(1_000_001)], "bulk.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const res = await POST(multipart(big));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("file_too_large");
  });

  it("novecojis .xls -> 400 file_type", async () => {
    const xls = new File([new Uint8Array([0x09, 0x08])], "bulk.xls", { type: "application/vnd.ms-excel" });
    const res = await POST(multipart(xls));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("file_type");
  });
});