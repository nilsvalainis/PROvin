import { describe, expect, it } from "vitest";
import { countEmptySourceItems, emptySourcesToggleLabel, isEmptySourceItem } from "@/lib/admin-mobile-source-groups";

describe("Telefona avoti: «Nav ielasīts» vienā rindā (02.12)", () => {
  it("tikai pelēkie statusi skaitās kā neielasīti; ielasīts / daļēji / kļūda paliek augšā", () => {
    expect(isEmptySourceItem(["muted"])).toBe(true);
    expect(isEmptySourceItem(["muted", "muted"])).toBe(true);
    expect(isEmptySourceItem(["ok"])).toBe(false);
    expect(isEmptySourceItem(["muted", "warn"])).toBe(false);
    expect(isEmptySourceItem(["err"])).toBe(false);
    expect(isEmptySourceItem([])).toBe(false);
  });

  it("skaits un rindas teksts", () => {
    expect(countEmptySourceItems([["ok"], ["muted"], [], ["muted"], ["err", "muted"]])).toBe(2);
    expect(emptySourcesToggleLabel(14)).toBe("Nav ielasīts · 14");
  });
});
