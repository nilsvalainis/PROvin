import { describe, expect, it } from "vitest";
import { renderHtml } from "@/lib/test-render";
import { IrissOfferBlocksList } from "@/components/admin/IrissOfferBlocksSheet";
import { addIrissOfferBlock, defaultIrissOfferBlocks } from "@/lib/iriss-offer-blocks";
import { emptyIrissOfferRecord } from "@/lib/iriss-pasutijumi-types";

describe("IrissOfferBlocksList tastatūras pieejamība (DND-006)", () => {
  it("papildu blokiem ir sortable aria apraksti", () => {
    const offer = emptyIrissOfferRecord("o-dnd", "2026-12-04T12:00:00.000Z");
    let blocks = defaultIrissOfferBlocks(offer);
    blocks = addIrissOfferBlock(blocks, "text");
    const html = renderHtml(
      <IrissOfferBlocksList blocks={blocks} photoCount={2} setBlocks={() => {}} />,
    );
    expect(html).toContain('aria-roledescription="pārvietojams bloks"');
    expect(html).toContain('aria-roledescription="vilkšanas rokturis"');
  });
});