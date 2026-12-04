import { describe, expect, it } from "vitest";
import {
  parseVehicleAIExtraction,
  parseVehicleAiFromWorkspaceRecord,
  stripJsonFence,
} from "@/lib/vehicle-ai-extraction-parse";

const VIN = "TESTVIN00000000001";

function minimalJson(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    vehicle_metadata: { vin: VIN, license_plate: null, manufacture_year: 2018, first_registration_date: "2018-05-01" },
    extracted_metrics: {
      latest_calculated_mileage: 155000,
      latest_mileage_date: "2026-01-01",
      total_accidents_found: 0,
    },
    anomalies: [
      {
        severity: "INFO",
        category: "DATA_DISCREPANCY",
        description_lv: "Tests.",
      },
    ],
    ai_generated_comments_lv: "Komentārs.",
    ...overrides,
  });
}

describe("stripJsonFence", () => {
  it("removes markdown code fences", () => {
    expect(stripJsonFence("```json\n{\"a\":1}\n```")).toBe('{"a":1}');
  });
});

describe("parseVehicleAIExtraction", () => {
  it("parses valid JSON and normalizes VIN", () => {
    const data = parseVehicleAIExtraction(minimalJson());
    expect(data.vehicle_metadata.vin).toBe(VIN);
    expect(data.extracted_metrics.latest_calculated_mileage).toBe(155000);
    expect(data.anomalies).toHaveLength(1);
  });

  it("clamps negative mileage and accidents to zero", () => {
    const raw = minimalJson({
      extracted_metrics: {
        latest_calculated_mileage: -5,
        latest_mileage_date: "",
        total_accidents_found: -2,
      },
    });
    const data = parseVehicleAIExtraction(raw);
    expect(data.extracted_metrics.latest_calculated_mileage).toBe(0);
    expect(data.extracted_metrics.total_accidents_found).toBe(0);
  });

  it("throws on invalid JSON", () => {
    expect(() => parseVehicleAIExtraction("{not json")).toThrow("ai_invalid_json");
  });

  it("drops malformed anomalies", () => {
    const raw = minimalJson({
      anomalies: [{ severity: "LOW", category: "X", description_lv: "" }],
    });
    expect(parseVehicleAIExtraction(raw).anomalies).toEqual([]);
  });
});

describe("parseVehicleAiFromWorkspaceRecord", () => {
  it("hydrates from workspace object", () => {
    const { extraction, meta } = parseVehicleAiFromWorkspaceRecord({
      vehicleAiExtraction: JSON.parse(minimalJson()),
      vehicleAiExtractionMeta: { analyzedAt: "2026-01-01T00:00:00Z", fileNames: ["a.pdf"], sources: ["test"] },
    });
    expect(extraction?.vehicle_metadata.vin).toBe(VIN);
    expect(meta?.analyzedAt).toBe("2026-01-01T00:00:00Z");
  });

  it("returns null extraction when JSON invalid", () => {
    const { extraction } = parseVehicleAiFromWorkspaceRecord({
      vehicleAiExtraction: { vehicle_metadata: null },
    });
    expect(extraction).toBeNull();
  });
});