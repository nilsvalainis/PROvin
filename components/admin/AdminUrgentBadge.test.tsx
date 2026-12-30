import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AdminUrgentBadge } from "./AdminUrgentBadge";

describe("AdminUrgentBadge", () => {
  const deadlineIso = "2026-12-28T10:00:00.000Z";
  it("pilnībā atmaksātam pasūtījumam atzīmes nav, atvērtam - ir", () => {
    expect(renderToStaticMarkup(<AdminUrgentBadge deadlineIso={deadlineIso} closed />)).toBe("");
    expect(renderToStaticMarkup(<AdminUrgentBadge deadlineIso={deadlineIso} />)).toContain("Steidzami");
  });
});
