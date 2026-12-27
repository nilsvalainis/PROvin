import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const ai = vi.fn();
vi.mock("@/lib/admin-ai", () => ({ CLAUDE_MODEL_SONNET: "sonnet", aiGenerateText: (o: unknown) => ai(o) }));

import { polishManualField, recoverManualField, writeFieldFromOwnNotes } from "@/lib/manual-field-polish";
import { isFaithfulPolish, isFaithfulToNotes, lostManualContent } from "@/lib/manual-field-polish-core";

const OWN =
  "uz kreisa aizmugureja spārna ir skrāpējums ap 10 cm, priekšējais bamperis pārkrāsots, rūsas nav redzama. salona sēdekļi nodiluši vadītaja pusē";
const GOOD =
  "Uz kreisā aizmugurējā spārna ir aptuveni 10 cm garš skrāpējums. Priekšējais bamperis ir pārkrāsots, rūsa nav redzama. Salona sēdekļi vadītāja pusē ir nodiluši.";

describe("ar roku aizpildīta lauka slīpēšana (Nils 27.12)", () => {
  beforeEach(() => ai.mockReset());

  it("pieņem sakārtotu tekstu ar visiem faktiem", async () => {
    expect(isFaithfulPolish(OWN, GOOD)).toBe(true);
    ai.mockResolvedValue(GOOD);
    expect(await polishManualField({ label: "Foto", manual: OWN })).toBe(GOOD);
  });

  it("noraida: pazudis defekts, izdomāts skaitlis, pazudis noliegums, īsinājums, tukšs", () => {
    expect(isFaithfulPolish(OWN, "Uz kreisā aizmugurējā spārna ir 10 cm skrāpējums, rūsa nav redzama.")).toBe(false);
    expect(isFaithfulPolish(OWN, `${GOOD} Remonts maksās 350 eiro.`)).toBe(false);
    expect(isFaithfulPolish(OWN, GOOD.replace("rūsa nav redzama", "redzama rūsa"))).toBe(false);
    expect(isFaithfulPolish(OWN, "Ir nelieli defekti.")).toBe(false);
    expect(isFaithfulPolish(OWN, "")).toBe(false);
  });

  it("✨ logā ierakstītais: Nila 27.12 teksts pieņemts, pazudis pieņēmums par 244 dienām vai izdomāts skaitlis - ne", async () => {
    const notes =
      "Ir redzamas rūsas pazīmes (tipiski šīs markas automašīnai šajā vecumā un Latvijas klimata ekspluatācijas apstākļos). Redzamas nolietojuma pazīmes gan salona plastmasas elementiem (skrāpējumi), gan stūrei, gan virsbūvei. Jāņem vērā, ka fotogrāfijas, uz kuru pamata veikta analīze, var būt uzņemtas pirms 244 dienām, kad pirmo reizi tika publicēts sludinājums (tas ir pieņēmums, nevis apgalvojums).";
    const good =
      "Fotogrāfijās redzamas rūsas pazīmes, kas šīs markas automašīnai šajā vecumā un Latvijas klimata ekspluatācijas apstākļos ir tipiski. Nolietojuma pazīmes redzamas salona plastmasas elementiem (skrāpējumi), stūrei un virsbūvei. Jāņem vērā, ka fotogrāfijas, uz kuru pamata veikta analīze, var būt uzņemtas pirms 244 dienām, kad sludinājums tika publicēts pirmo reizi (pieņēmums, nevis apgalvojums).";
    expect(isFaithfulToNotes("", notes, good)).toBe(true);
    expect(isFaithfulToNotes("", notes, good.replace("pirms 244 dienām", "agrāk"))).toBe(false);
    expect(isFaithfulToNotes("", notes, `${good} Remonts ap 800 eiro.`)).toBe(false);
    ai.mockResolvedValueOnce("Redzama rūsa.").mockResolvedValueOnce(good);
    expect(await writeFieldFromOwnNotes({ label: "Foto", manual: "", notes })).toBe(good);
  });

  it("✨ norāde drīkst izņemt daļu lauka teksta, bet ne pielikt izdomātu", () => {
    expect(isFaithfulToNotes(OWN, "izņem teikumu par sēdekļiem", GOOD.replace(/ Salona.*$/, ""))).toBe(true);
    expect(isFaithfulToNotes(OWN, "pievieno, ka riepas ir 2019. gada", `${GOOD} Riepas ir 2019. gada.`)).toBe(true);
    expect(isFaithfulToNotes(OWN, "pievieno, ka riepas ir 2019. gada", "Riepas ir 2019. gada.")).toBe(false);
  });

  it("īsu tekstu bez garumzīmēm drīkst izlabot", () => {
    expect(isFaithfulPolish("labais sparns ir cita toni", "Labais spārns ir citā tonī.")).toBe(true);
  });

  it("AI kļūda -> null (FLASH MAX ķēde neapstājas); piezīme par citu lauku -> otrreiz bez tās", async () => {
    ai.mockRejectedValueOnce(new Error("503"));
    expect(await polishManualField({ label: "Foto", manual: OWN })).toBeNull();
    ai.mockResolvedValueOnce(`${GOOD} AutoDNA: 18 400 km.`).mockResolvedValueOnce(GOOD);
    expect(await polishManualField({ label: "Foto", manual: OWN, operatorNotes: "AutoDNA 18 400 km" })).toBe(GOOD);
  });

  it("pazudušos faktus ieliek atpakaļ papildinātajā versijā; ja nesanāk - slīpē tikai operatora tekstu", async () => {
    const augmented = "Pēc CSDD datiem auto ir labā stāvoklī.";
    expect(lostManualContent(OWN, augmented).length).toBeGreaterThan(0);
    ai.mockResolvedValueOnce(`${GOOD} ${augmented}`);
    expect(await recoverManualField({ label: "x", manual: OWN, augmented, lost: ["«10»"] })).toContain("CSDD");
    ai.mockResolvedValueOnce("Viss kārtībā.").mockResolvedValueOnce(GOOD);
    expect(await recoverManualField({ label: "x", manual: OWN, augmented, lost: ["«10»"] })).toBe(GOOD);
  });
});
