import { describe, expect, it } from "vitest";

import { simpleLetterHtml, simpleLetterText } from "@/lib/email/simple-letter";

const T = "Labdien!\n\n**PROVIN AUDITS**, 79,99 €\n[Pasūtīt](https://www.provin.lv/s/a_b-C1)\n\nAr cieņu,\n[provin.lv](https://www.provin.lv)";

describe("vienkārša vēstule klientam", () => {
  it("rindkopas, treknraksts un tiešas saites", () => {
    const h = simpleLetterHtml(T);
    expect(h).toContain('<b>PROVIN AUDITS</b>, 79,99 €<br><a href="https://www.provin.lv/s/a_b-C1"');
    expect(h).not.toContain("google.com");
    expect(h.match(/<p /g)).toHaveLength(3);
    expect(simpleLetterText(T)).toContain("Pasūtīt: https://www.provin.lv/s/a_b-C1");
    expect(simpleLetterText(T).endsWith("Ar cieņu,\nprovin.lv")).toBe(true);
  });

  it("HTML un svešas saites neizpilda", () => {
    const h = simpleLetterHtml("<script>x</script> [a](https://evil.example/x) [b](https://provin.lv.evil.example/)");
    expect(h).not.toContain("<script>");
    expect(h).not.toContain("<a ");
  });
});
