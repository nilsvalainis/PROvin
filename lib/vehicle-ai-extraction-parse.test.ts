import { describe, expect, it } from "vitest";
import {
  parseVehicleAIExtraction,
  parseVehicleAiFromWorkspaceRecord,
  stripJsonFence,
} from "@/lib/vehicle-ai-extraction-parse";

const VALID_JSON = {
  vehicle_metadata: {
    vin: "jh4ka8260mc000001",
    license_plate: "AB-0001",
    manufacture_year: 2018,
    first_registration_date: "01.01.2019",
  },
  extracted_metrics: {
    latest_calculated_mileage: "125000",
    latest_mileage_date: "01.03.2024",
    total_accidents_found: 0,
  },
  anomalies: [
    {
      severity: "INFO",
      category: "DATA_DISCREPANCY",
      description_lv: "Testa anomālija bez sensitīviem datiem.",
    },
  ],
  ai_generated_comments_lv: "Īss testa komentārs.",
};

describe("stripJsonFence", () => {
  it("removes markdown json fences", () => {
    const fenced = "```json\n{\"a\":1}\n```";
    expect(stripJsonFence(fenced)).toBe('{"a":1}');
  });

  it("trims plain JSON without fences", () => {
    expect(stripJsonFence('  {"ok":true}  ')).toBe('{"ok":true}');
  });
});

describe("parseVehicleAIExtraction", () => {
  it("parses valid extraction and normalizes VIN", () => {
    const ex = parseVehicleAIExtraction(JSON.stringify(VALID_JSON));
    expect(ex.vehicle_metadata.vin).toBe("JH4KA8260MC000001");
    expect(ex.extracted_metrics.latest_calculated_mileage).toBe(125000);
    expect(ex.anomalies).toHaveLength(1);
    expect(ex.ai_generated_comments_lv).toContain("testa");
  });

  it("throws ai_invalid_json for malformed JSON", () => {
    expect(() => parseVehicleAIExtraction("{not json")).toThrow("ai_invalid_json");
  });

  it("throws when required sections are missing", () => {
    expect(() => parseVehicleAIExtraction(JSON.stringify({ vehicle_metadata: {} }))).toThrow(
      "ai_invalid_json",
    );
  });

  it("drops anomalies with invalid severity or category", () => {
    const withBad = {
      ...VALID_JSON,
      anomalies: [
        { severity: "HIGH", category: "DATA_DISCREPANCY", description_lv: "x" },
        VALID_JSON.anomalies[0],
      ],
    };
    const ex = parseVehicleAIExtraction(JSON.stringify(withBad));
    expect(ex.anomalies).toHaveLength(1);
  });
});

describe("parseVehicleAiFromWorkspaceRecord", () => {
  it("returns null extraction when workspace JSON is broken", () => {
    const { extraction, meta } = parseVehicleAiFromWorkspaceRecord({
      vehicleAiExtraction: { broken: true },
    });
    expect(extraction).toBeNull();
    expect(meta).toBeNull();
  });

  it("reads meta when analyzedAt is present", () => {
    const { extraction, meta } = parseVehicleAiFromWorkspaceRecord({
      vehicleAiExtraction: VALID_JSON,
      vehicleAiExtractionMeta: {
        analyzedAt: "2024-01-01T00:00:00.000Z",
        fileNames: ["demo.pdf"],
        sources: ["test"],
      },
    });
    expect(extraction?.vehicle_metadata.vin).toBe("JH4KA8260MC000001");
    expect(meta?.fileNames).toEqual(["demo.pdf"]);
  });
});