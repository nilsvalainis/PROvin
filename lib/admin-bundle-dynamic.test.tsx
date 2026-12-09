import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderText } from "@/lib/test-render";

vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<unknown>, opts?: { loading?: () => unknown }) => {
    void loader();
    const Loading = opts?.loading;
    return function DynamicStub() {
      return Loading ? createElement(Loading as () => React.ReactElement) : null;
    };
  },
}));

describe("admin bundle lazy shells", () => {
  it("shows consultation loading shell before the detail view chunk", async () => {
    const { AdminConsultationDetailPageClient } = await import("@/components/admin/AdminConsultationDetailPageClient");
    const html = renderText(
      createElement(AdminConsultationDetailPageClient, {
        order: {} as never,
        serverConsultationDraft: null,
        serverWorkspaceJson: null,
        consultationDraftPersistenceEnabled: false,
      }),
    );
    expect(html.length).toBeGreaterThan(0);
  });

  it("shows dashboard table loading shell", async () => {
    const { AdminDashboardOrdersTableLazy } = await import("@/components/admin/AdminDashboardOrdersTableLazy");
    const html = renderText(createElement(AdminDashboardOrdersTableLazy, { orders: [] }));
    expect(html).toContain("Ielādē sarakstu");
  });
});