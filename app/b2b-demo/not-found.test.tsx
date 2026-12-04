import { describe, expect, it } from "vitest";
import { renderHtml, renderText } from "@/lib/test-render";
import B2bDemoNotFound from "@/app/b2b-demo/not-found";
import { B2B_DEMO_APP_PREFIX } from "@/lib/b2b-demo-host";

describe("B2B demo not-found", () => {
  it("rāda LV tekstu un saiti uz pasūtījumiem", () => {
    const text = renderText(<B2bDemoNotFound />);
    expect(text).toContain("Lapa nav atrasta");
    expect(text).toContain("Atpakaļ uz pasūtījumiem");
    expect(renderHtml(<B2bDemoNotFound />)).toContain(`href="${B2B_DEMO_APP_PREFIX}/pasutijumi"`);
  });
});