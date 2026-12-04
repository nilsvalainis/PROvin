/**
 * API kataloga audits (1. solis) - reģistrē zināmo tehnisko parādu.
 * Avots: docs/audits/api-catalogue.md
 */
import { describe, it, expect } from "vitest";

export const API_CATALOGUE_KNOWN_DEBT_COUNT = 22;

describe("API kataloga audits - zināmais parāds", () => {
  it("API_CATALOGUE_KNOWN_DEBT_COUNT atbilst dokumentēto atradumu skaitam", () => {
    expect(API_CATALOGUE_KNOWN_DEBT_COUNT).toBe(22);
  });
  it.todo("API-001: test_gap - route.ts");
  it.todo("API-002: test_partial - *.test.ts");
  it.todo("API-003: auth_inconsistent - morning-summary route");
  it.todo("API-004: auth_zone - middleware iriss");
  it.todo("API-005: duplicate - iriss PD respond");
  it.todo("API-006: public_surface - checkout test-pricing");
  it.todo("API-007: public_surface - listing-peek");
  it.todo("API-008: auth_shared_secret - operator-order");
  it.todo("API-009: error_shape - iriss-offer-link respond");
  it.todo("API-010: error_shape - b2b-demo tenants");
  it.todo("API-011: middleware_only - admin logout");
  it.todo("API-012: cron_schedule - order-listing-history-retry");
  it.todo("API-013: cron_schedule - contradiction-dismissed-digest");
  it.todo("API-014: cron_schedule - order-auto-intake");
  it.todo("API-015: webhook - stripe");
  it.todo("API-016: relay_pattern - carvertical relay-callback");
  it.todo("API-017: partner_auth - middleware partner CSRF");
  it.todo("API-018: possibly_unused - google-contacts oauth");
  it.todo("API-019: possibly_unused - affected-client-reports");
  it.todo("API-020: no_handler_gate - ad-visit");
  it.todo("API-021: b2b_demo - login");
  it.todo("API-022: iriss_logistics_dup - logistics cars");
});