import { describe, expect, it } from "vitest";
import { formatListingSnapshotForPasteField, parseListingHtmlForUrl, ssListingClipboardHtmlToText } from "@/lib/listing-scrape";

/**
 * Anonimizēts ss.com aprīkojuma bloks (struktūra kā 16.12 www.ss.com Opel Vivaro lapā, saturs izdomāts):
 * atzīmētās pozīcijas = zaļais kvadrātiņš `kv.gif` + `<b class="auto_c">`, neatzīmētās = pelēks teksts bez `<b>`.
 */
const SS_EQUIPMENT_TABLE = `<table><tr>
<td class="auto_c_column" valign=top><div class="auto_c_head">Aprīkojums</div><img class="auto_c_img" src="https://i.ss.com/img/kv.gif" width=5 height=5 alt="">&nbsp;<b class="auto_c">Kondicionieris</b><br><img class="auto_c_img" src="https://i.ss.com/img/kv.gif" width=5 height=5 alt="">&nbsp;<b class="auto_c">Kruīza kontrole</b><br>
<div class="auto_c_head">Aprīkojums</div> Jumta reliņi<br> Lūka<br> Panorāmas lūka<br><img class="auto_c_img" src="https://i.ss.com/img/kv.gif" width=5 height=5 alt="">&nbsp;<b class="auto_c">Sakabes āķis</b><br></td>
<td class="auto_c_column" valign=top><div class="auto_c_head">Salons</div> Ādas apdare<br><img class="auto_c_img" src="https://i.ss.com/img/kv.gif" width=5 height=5 alt="">&nbsp;<b class="auto_c">Roku balsti</b><br>
<div class="auto_c_head">Gaismas</div> Xenona<br><img class="auto_c_img" src="https://i.ss.com/img/kv.gif" width=5 height=5 alt="">&nbsp;<b class="auto_c">Miglas lukturi</b><br>
<div class="auto_c_head">Spoguļi</div> El. salokāmi<br></td>
</tr></table>`;

const SS_WWW_PAGE = `<html><head><title>SS.COM Opel Vivaro - Sludinājumi</title></head><body>
<div id="msg_div_msg">Opel Vivaro 2.0 dīzelis, 8 sēdvietas.<br>Tikko ievests.<br>
<table class="options_list"><tr><td><table>
<tr><td class="ads_opt_name">Marka:</td><td class="ads_opt" id="tdo_31">Opel Vivaro</td></tr>
<tr><td class="ads_opt_name">Nobraukums, km:</td><td class="ads_opt" id="tdo_16">238 000</td></tr>
</table></td></tr></table>
${SS_EQUIPMENT_TABLE}
</div></body></html>`;

const NOT_EQUIPPED = ["Jumta reliņi", "Lūka", "Panorāmas lūka", "Ādas apdare", "Xenona", "El. salokāmi", "Spoguļi"];

describe("ss.lv / ss.com aprīkojums - tikai atzīmētās pozīcijas", () => {
  it("servera ielase (www lapa): neatzīmētās pozīcijas sludinājuma tekstā neielīp", () => {
    const snap = parseListingHtmlForUrl(SS_WWW_PAGE, "https://www.ss.com/msg/lv/transport/cars/opel/vivaro/xxxxx.html");
    const paste = formatListingSnapshotForPasteField(snap);
    expect(paste).toContain("Aprīkojums: Kondicionieris, Kruīza kontrole");
    expect(paste).toContain("Aprīkojums: Sakabes āķis");
    expect(paste).toContain("Salons: Roku balsti");
    expect(paste).toContain("Gaismas: Miglas lukturi");
    for (const item of NOT_EQUIPPED) expect(paste).not.toContain(item);
  });

  it("operatora iekopētā lapa (starpliktuves HTML ar klasēm)", () => {
    const html = `<html><body><!--StartFragment--><div>Opel Vivaro 2.0 dīzelis.</div>${SS_EQUIPMENT_TABLE}<!--EndFragment--></body></html>`;
    const text = ssListingClipboardHtmlToText(html);
    expect(text).not.toBeNull();
    expect(text).toContain("Opel Vivaro 2.0 dīzelis.");
    expect(text).toContain("Aprīkojums: Kondicionieris, Kruīza kontrole");
    expect(text).toContain("Gaismas: Miglas lukturi");
    for (const item of NOT_EQUIPPED) expect(text).not.toContain(item);
  });

  it("starpliktuve bez klasēm (pārlūks atstāj tikai stilus) - atpazīst pēc zaļā kvadrātiņa", () => {
    const stripped = SS_EQUIPMENT_TABLE.replace(/\sclass="[^"]*"/g, ' style="color: rgb(0, 0, 0);"');
    const text = ssListingClipboardHtmlToText(`<meta charset="utf-8">${stripped}`);
    expect(text).toContain("Aprīkojums: Kondicionieris, Kruīza kontrole");
    expect(text).toContain("Salons: Roku balsti");
    for (const item of NOT_EQUIPPED) expect(text).not.toContain(item);
  });

  it("cita lapa vai teksts bez ss.lv aprīkojuma - parastā ielīmēšana (null)", () => {
    expect(ssListingClipboardHtmlToText("")).toBeNull();
    expect(ssListingClipboardHtmlToText("<p>Pārdodu auto, <b>labā stāvoklī</b>.</p>")).toBeNull();
    expect(
      ssListingClipboardHtmlToText('<table><tr><td class="ads_opt_name_auto"><b>Aprīkojums:</b> Kondicionieris</td></tr></table>'),
    ).toBeNull();
  });
});
