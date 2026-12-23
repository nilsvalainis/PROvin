import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { KnowledgeHome, KnowledgeSheet, type KnowledgeRow } from "@/components/admin/AdminAuditKnowledgePanelV2";
import { knowledgeCandidate } from "@/lib/training-test-fixtures";

const noop = () => undefined;
const text = (el: React.ReactElement) => renderToStaticMarkup(el).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const base = { paused: false, busy: "", loadError: "", onTab: noop, onOpen: noop, onPause: noop, onReadOld: noop };
const item: KnowledgeRow = { ...knowledgeCandidate("B47D20", "Turbīnas aktuators mēdz iesprūst.", "cs_test_1"), before: "Turbīna ir uzticama." };

describe("AI apmācības panelis", () => {
  it("saraksts: skaits cilnēs, avots pie ieraksta, tukšs stāvoklis", () => {
    const t = text(<KnowledgeHome {...base} items={[item]} tab="candidate" />);
    expect(t).toContain("Gaida 1");
    expect(t).toContain("Gaida apstiprinājumu");
    expect(t).toContain("B47D20 · Tu izlaboji AI teikumu");
    expect(text(<KnowledgeHome {...base} items={[]} tab="candidate" />)).toContain("Nekas negaida");
    expect(text(<KnowledgeHome {...base} items={null} loadError="Nav savienojuma" tab="candidate" />)).toContain("Nav savienojuma");
  });

  it("gaidošam: AI teksts pirms labojuma, atskaite, datums un trīs lēmumi", () => {
    const html = renderToStaticMarkup(<KnowledgeSheet item={item} busy={false} error="" onClose={noop} onClearError={noop} onAct={noop} />);
    expect(html).toContain("Turbīna ir uzticama.");
    expect(html).toContain('href="/admin/orders/cs_test_1"');
    expect(html).toContain("23.12.2026");
    for (const b of ["Apstiprināt", "Labot", "Noraidīt"]) expect(html).toContain(b);
    expect(html).not.toContain("Atsaukt");
  });

  it("izlemtam ir «Atsaukt»; kodā rakstītam pogu nav", () => {
    for (const status of ["approved", "rejected", "deleted"] as const) {
      expect(text(<KnowledgeSheet item={{ ...item, status }} busy={false} error="" onClose={noop} onClearError={noop} onAct={noop} />)).toContain("Atsaukt");
    }
    const code = renderToStaticMarkup(<KnowledgeSheet item={{ ...item, status: "approved", codeOwned: true }} busy={false} error="" onClose={noop} onClearError={noop} onAct={noop} />);
    expect(code).toContain("Rakstīts kodā");
    expect(code).not.toContain("Atsaukt");
  });
});
