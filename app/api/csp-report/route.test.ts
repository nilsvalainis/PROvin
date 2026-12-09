import { describe, expect, it } from "vitest";

import { POST } from "@/app/api/csp-report/route";

describe("POST /api/csp-report", () => {
  it("pārāk liels Content-Length -> 204 bez ķermeņa nolasīšanas riska atbildes", async () => {
    const res = await POST(
      new Request("https://www.provin.lv/api/csp-report", {
        method: "POST",
        headers: { "Content-Length": "999999", "Content-Type": "application/csp-report" },
        body: "{}",
      }),
    );
    expect(res.status).toBe(204);
  });

  it("derīgs mazs JSON -> 204", async () => {
    const res = await POST(
      new Request("https://www.provin.lv/api/csp-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ "csp-report": { "violated-directive": "script-src" } }),
      }),
    );
    expect(res.status).toBe(204);
  });
});