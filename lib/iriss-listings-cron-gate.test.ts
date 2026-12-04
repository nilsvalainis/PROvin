import { describe, expect, it, vi } from "vitest";
import { irissListingsCronGate } from "@/lib/iriss-listings-cron-gate";

describe("irissListingsCronGate", () => {
  it("pieņem CRON_SECRET", () => {
    vi.stubEnv("CRON_SECRET", "secret-a");
    vi.stubEnv("ADMIN_IRISS_LISTINGS_CRON_SECRET", "");
    expect(irissListingsCronGate("Bearer secret-a")).toEqual({ ok: true });
    vi.unstubAllEnvs();
  });

  it("pieņem ADMIN_IRISS_LISTINGS_CRON_SECRET", () => {
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("ADMIN_IRISS_LISTINGS_CRON_SECRET", "listings-only");
    expect(irissListingsCronGate("Bearer listings-only")).toEqual({ ok: true });
    vi.unstubAllEnvs();
  });
});