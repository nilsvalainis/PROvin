import { describe, expect, it } from "vitest";
import {
  extractEventsFromPayload,
  historyPayloadHasMileageEvents,
  mapOutvinHistoryEventsToServiceRows,
  mapOutvinHistoryPayloadToServiceRows,
  mergeOutvinServiceRows,
} from "@/lib/outvin-history-map";

describe("outvin history map", () => {
  const events = [
    {
      date: "2024-06-15",
      mileage: { unit: "km", value: 145000 },
      location: { countryName: "Germany" },
    },
    {
      date: "2023-01-10",
      mileage: { unit: "mi", value: 50000 },
      location: { countryCode: "US" },
    },
  ];

  it("maps events to service rows with mile conversion", () => {
    const rows = mapOutvinHistoryEventsToServiceRows(events);
    expect(rows.length).toBe(2);
    const milesRow = rows.find((r) => r.date.includes("2023"));
    expect(milesRow?.odometer).toBe("80467");
  });

  it("extracts events from nested payload", () => {
    const payload = { data: { history: { events } } };
    expect(extractEventsFromPayload(payload)).toHaveLength(2);
    expect(historyPayloadHasMileageEvents(payload)).toBe(true);
    expect(mapOutvinHistoryPayloadToServiceRows(payload).length).toBe(2);
  });

  it("merges batches without duplicate date|odo|country keys", () => {
    const a = [{ date: "01.01.2026", odometer: "10 000", country: "LV" }];
    const b = [
      { date: "01.01.2026", odometer: "10 000", country: "LV" },
      { date: "02.01.2026", odometer: "10 500", country: "LV" },
    ];
    const merged = mergeOutvinServiceRows([a, b]);
    expect(merged).toHaveLength(2);
  });

  it("returns empty for invalid payload", () => {
    expect(extractEventsFromPayload(null)).toEqual([]);
    expect(mapOutvinHistoryPayloadToServiceRows({})).toEqual([]);
  });
});