import { describe, expect, it } from "vitest";
import {
  countOpenListingPeeks,
  isListingPeekQueueBusy,
  isOpenListingPeekWork,
} from "@/lib/listing-peek-queue";

describe("listing-peek-queue", () => {
  it("treats new and in_progress as open work", () => {
    expect(isOpenListingPeekWork({ status: "new" })).toBe(true);
    expect(isOpenListingPeekWork({ status: "in_progress" })).toBe(true);
    expect(isOpenListingPeekWork({ status: "completed" })).toBe(false);
    expect(isOpenListingPeekWork({ status: "rejected" })).toBe(false);
  });

  it("counts open peeks like the admin pending list", () => {
    expect(
      countOpenListingPeeks([
        { status: "new" },
        { status: "in_progress" },
        { status: "completed" },
        { status: "rejected" },
        { status: "new" },
      ]),
    ).toBe(3);
  });

  const now = Date.parse("2027-01-01T12:00:00Z");
  const open = (hours: number, status = "new") => ({ status, createdAt: new Date(now - hours * 3600_000).toISOString() });

  it("brīdina no 3 neatbildētiem; 2 svaigi vēl nav rinda", () => {
    expect(isListingPeekQueueBusy([], now)).toBe(false);
    expect(isListingPeekQueueBusy([open(1), open(2, "in_progress")], now)).toBe(false);
    expect(isListingPeekQueueBusy([open(1), open(2), open(3, "in_progress")], now)).toBe(true);
  });

  it("brīdina arī tad, ja viens gaida ilgāk par 24 h; atbildētie neskaitās", () => {
    expect(isListingPeekQueueBusy([open(24)], now)).toBe(false);
    expect(isListingPeekQueueBusy([open(24.1)], now)).toBe(true);
    expect(isListingPeekQueueBusy([open(90, "completed"), open(90, "rejected"), open(1)], now)).toBe(false);
  });
});
