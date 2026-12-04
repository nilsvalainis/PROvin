import { describe, expect, it } from "vitest";
import { AuctionArchiveSendSection, type AuctionArchiveState } from "@/components/admin/AdminAuctionArchive";
import { renderText } from "@/lib/test-render";

const state = (auctions: AuctionArchiveState["summary"]["auctions"]): AuctionArchiveState => ({
  offer: null,
  eligible: true,
  summary: { vin: "WAUZZZF43PAZ00078", title: "Audi A4", auctions, photoCount: 0, manualSources: [] },
  paidCents: 1999,
  refunded: false,
  photos: [],
});
const a = (platform: string, priceEur: number | null) => ({ key: `${platform}:1`, date: "2026-10-21", platform, country: "Itālija", km: 1000, priceEur, photos: 0 });
const render = (s: AuctionArchiveState, showPrices: boolean) =>
  renderText(
    <AuctionArchiveSendSection state={s} previewIds={[]} onPreviewIds={() => {}} manualSources={[]} onManualSources={() => {}} disabled={false} showPrices={showPrices} onShowPrices={() => {}} />,
  );

describe("admin izsoļu arhīvs: cenu aizsardzības teksts (B11)", () => {
  it("ar cenu - teksts ar portāla nosaukumu; bez cenas - nav", () => {
    expect(render(state([a("BCA", 12000)]), true)).toContain("BCA norādītā pārdošanas summa ir aptuvena");
    expect(render(state([a("BCA", 12000)]), false)).toContain("Ja PDF rādīs cenas");
    expect(render(state([a("BCA", 12000), a("Openlane", 9000)]), true)).toContain("Izsolē norādītā pārdošanas summa");
    expect(render(state([a("BCA", null)]), true)).not.toContain("pārdošanas summa ir aptuvena");
  });
});
