import { afterEach, describe, expect, it, vi } from "vitest";
import { irissListingsCronGate } from "@/lib/iriss-listings-cron-gate";

describe("irissListingsCronGate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("noraida bez env", () => {
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("ADMIN_IRISS_LISTINGS_CRON_SECRET", "");
    expect(irissListingsCronGate("Bearer x")).toEqual({ ok: false, status: 503, error: "missing_cron_secret" });
  });

  it("pieņem CRON_SECRET ar timing-safe salīdzinājumu", () => {
    vi.stubEnv("CRON_SECRET", "cron-main");
    expect(irissListingsCronGate("Bearer cron-main")).toEqual({ ok: true });
    expect(irissListingsCronGate("Bearer wrong")).toEqual({ ok: false, status: 403, error: "forbidden" });
  });
});