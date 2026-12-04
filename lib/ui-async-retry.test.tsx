import { describe, expect, it } from "vitest";

import { UiAsyncRetryAlert } from "@/components/UiAsyncRetryAlert";
import { adminSaveLabel } from "@/lib/admin-save-state";
import { renderText } from "@/lib/test-render";
import { UI_ASYNC_RETRY_LABEL, UI_ASYNC_SEARCH_FAILED } from "@/lib/ui-async-retry";

describe("ui-async-retry", () => {
  it("kopīgā pogas etiķete sakrīt ar adminSaveLabel kļūdu", () => {
    expect(adminSaveLabel("error", false)).toBe(UI_ASYNC_RETRY_LABEL);
  });

  it("UiAsyncRetryAlert pro variantā rāda ziņu un retry", () => {
    const text = renderText(<UiAsyncRetryAlert message="Tests." onRetry={() => undefined} variant="pro" />);
    expect(text).toContain("Tests.");
    expect(text).toContain(UI_ASYNC_RETRY_LABEL);
  });

  it("meklēšanas kļūdas teksts nav angļu un bez garās domuzīmes", () => {
    expect(UI_ASYNC_SEARCH_FAILED).toMatch(/Meklēšana neizdevās/);
    expect(UI_ASYNC_SEARCH_FAILED).not.toMatch(/—|–/);
  });
});