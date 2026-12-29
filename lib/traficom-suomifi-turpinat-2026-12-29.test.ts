import { describe, expect, it } from "vitest";

import { classifySnapshot, isEparakstsRequestWait, isTraficomServiceUrl } from "@/relay/provin-traficom/lib/traficom-page.mjs";

describe("Traficom pieteikšanās 29.12.2026", () => {
  it("Suomi.fi «Jatka tunnistautumista» lapa: turpina, neapstājas", () => {
    const snap = {
      host: "tunnistautuminen.suomi.fi",
      path: "/idp/profile/SAML2/POST/SSO",
      text: "Jatka tunnistautumista tunnistusvälineesi tiedoilla. Tietojasi ei voitu yhdistää",
      inputs: [],
      buttons: [{ id: "heli-continue-button", text: "Jatka", visible: true }, { id: "heli-cancel-button", text: "Keskeytä tunnistustapahtuma", visible: true }],
    };
    expect(classifySnapshot(snap)).toBe("fi_continue");
    expect(classifySnapshot({ ...snap, buttons: [snap.buttons[1]] })).toBe("unknown");
  });

  it("apstiprinātā pārlūkā eParaksts pieprasījumu nosūta uzreiz", () => {
    const wait = { host: "eidas.eparaksts.lv", path: "/trustedx-authserver/x/mobileIdWaitForAuthn.xhtml", text: "Confirm your e-Identity on the app eParaksts mobile", inputs: [], buttons: [] };
    expect(classifySnapshot(wait)).toBe("ep_wait");
    expect(isEparakstsRequestWait(wait)).toBe(true);
    expect(isEparakstsRequestWait({ host: "eidas.eparaksts.lv", path: "/x", text: "" })).toBe(false);
  });

  it("jaunā un vecā pakalpojuma adrese ir viena lapa", () => {
    const base = "https://asiointi.traficom.fi/oma-asiointi/julkiset-tiedonhakupalvelut/julkiset-ajoneuvotiedot";
    expect(isTraficomServiceUrl(base)).toBe(true);
    expect(isTraficomServiceUrl(`${base}-ja-veron-maksu`)).toBe(true);
    expect(isTraficomServiceUrl("https://asiointi.traficom.fi/oma-asiointi/")).toBe(false);
  });
});
