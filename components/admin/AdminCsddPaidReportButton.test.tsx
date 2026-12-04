import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { emptyCsddFields } from "@/lib/admin-source-blocks";
import { AdminCsddPaidReportButton } from "@/components/admin/AdminCsddPaidReportButton";

describe("AdminCsddPaidReportButton", () => {
  it("sākuma skatā ir «Ielasīt izziņu» (manuāli nosūtītai SMS) bez krāsaina teksta", () => {
    const html = renderToStaticMarkup(
      <AdminCsddPaidReportButton sessionId="manual_order_1" orderVin="WBA00000000000000" value={emptyCsddFields()} onChange={() => undefined} />,
    );
    expect(html).toContain("Ielasīt izziņu");
    expect(html).toContain("CSDD maksas izziņa");
    expect(html).not.toContain("Nosūtīts uz telefonu");
  });
});
