import { describe, expect, it } from "vitest";
import {
  extractTemplatePlaceholders,
  normalizeVinParenthesesInSubject,
  renderTemplateString,
  renderTemplateSubject,
  stripEmptySubjectParentheses,
  validateTemplateDraft,
} from "@/lib/messages/render-template";

describe("renderTemplateString", () => {
  it("replaces placeholders; missing keys become empty", () => {
    expect(renderTemplateString("Sveiki {{vards}}!", { vards: "Test" })).toBe("Sveiki Test!");
    expect(renderTemplateString("{{a}} {{b}}", { a: "1" })).toBe("1");
  });
});

describe("extractTemplatePlaceholders", () => {
  it("lists unique placeholder names sorted", () => {
    expect(extractTemplatePlaceholders("{{vin}} un {{vin}} {{email}}")).toEqual(["email", "vin"]);
  });
});

describe("renderTemplateSubject VIN parentheses", () => {
  const vars = { vin: "TESTVIN00000000001" };

  it("renders subject with VIN value", () => {
    expect(renderTemplateSubject("Atskaite {{vin}}", vars)).toBe("Atskaite TESTVIN00000000001");
  });

  it("rewrites legacy Tema ({{vin}}) to conditional block", () => {
    expect(normalizeVinParenthesesInSubject("Tema ({{vin}})")).toBe("Tema{{#vin}} ({{vin}}){{/vin}}");
  });

  it("strips empty parens", () => {
    expect(stripEmptySubjectParentheses("Atskaite ()")).toBe("Atskaite");
  });
});

describe("validateTemplateDraft", () => {
  it("requires known placeholders for template vars", () => {
    const ok = validateTemplateDraft({
      subject: "{{vin}}",
      body: "{{vin}}",
      allowedVars: ["vin"],
      requiredVars: ["vin"],
    });
    expect(ok.ok).toBe(true);
    const bad = validateTemplateDraft({
      subject: "{{secret}}",
      body: "x",
      allowedVars: ["vin"],
      requiredVars: [],
    });
    expect(bad.ok).toBe(false);
  });
});