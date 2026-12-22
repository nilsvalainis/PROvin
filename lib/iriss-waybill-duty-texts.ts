/**
 * Visi dežūras teksti cilvēkiem vienā vietā. Saraksts Nila apstiprināšanai: docs/iriss-dezura-teksti.md (ģenerē dutyTextsMarkdown,
 * sakritību pārbauda tests). Tekstos nekad nav paroles, lietotājvārda vai VIN; «Anulēt» minēts tikai kā aizliegums.
 */

/** Pieprasījums atdots pieprasītājam: kas jādara viņam pašam. Redzams pieprasījumā un telefona paziņojumā. */
export const RETURN_TEXT = {
  adrese: "Pavadzīme NAV izveidota: izbraukšanas adrese nav skaidra. Izveido pieprasījumu vēlreiz un izvēlies pilsētu, ielu un mājas numuru no saraksta.",
  piezime: "Pavadzīme NAV izveidota: piezīmē ir kas tāds, ko automātika nedrīkst minēt. Izveido pieprasījumu vēlreiz, izvēlies visu laukos un piezīmi atstāj tukšu.",
  aiznemts: "Pavadzīme NAV izveidota: numurzīmi aizņem cita pavadzīme. Izveido pieprasījumu vēlreiz un apstiprini, ka iepriekšējo drīkst pārtraukt, vai izvēlies otru numurzīmi.",
  parstavis: "Pavadzīme NAV izveidota: pārstāvis šai numurzīmei neder. Izveido pieprasījumu vēlreiz ar pārstāvi no saraksta.",
  akta_nav: "Pavadzīme NAV izveidota: CSDD nav derīga pieņemšanas akta ar šo VIN. Pārbaudi VIN. Ja auto vēl nav pieņemts tirdzniecībā, izveido parastu pavadzīmi, nevis no akta.",
  vajag_vin: "Pavadzīme NAV izveidota: pavadzīmei no akta vajag pilnu VIN (17 zīmes). Izveido pieprasījumu vēlreiz ar VIN.",
  modelis: "Pavadzīme NAV izveidota: CSDD sarakstā nav skaidrs auto modelis. Izveido pieprasījumu vēlreiz un izvēlies marku un modeli no saraksta.",
  vecs: "Pavadzīme NAV izveidota, un pieprasījums ir vecāks par 6 stundām. Ja to vēl vajag, izveido jaunu.",
} as const;
export type DutyReturnCode = keyof typeof RETURN_TEXT;

export const DUTY_PROBLEM_CODES = [
  "konts_noraidits",
  "konts_parole",
  "konts_neskaidrs",
  "vpn",
  "csdd",
  "serviss",
  "dezura_kluse",
  "nezinams",
  "bez_pavadzimes",
  "dza",
  "cilveks",
  "pdf",
  "ai",
] as const;
export type DutyProblemCode = (typeof DUTY_PROBLEM_CODES)[number];
export const isDutyProblemCode = (v: unknown): v is DutyProblemCode => (DUTY_PROBLEM_CODES as readonly unknown[]).includes(v);

export type DutyTextInput = { konts?: "IRISS" | "DZA" | ""; plate?: string; car?: string; waybillNo?: string; waiting?: number; /** Lasa Nils pats: «pasaki Nilam» vietā ir galvenais Claude. */ first?: boolean };
export type DutyText = { title: string; what: string; waybill: string; steps: string[]; dont: string[] };

const firm = (i: DutyTextInput) => (i.konts === "DZA" ? "SIA Dzintarzeme Auto" : "SIA ĪRISS");
const which = (i: DutyTextInput) => [i.car, i.plate].filter(Boolean).join(", ") || "pieprasītais auto";
const waitingText = (i: DutyTextInput) =>
  i.waiting ? `Pavadzīmes NAV izrakstītas: gaida ${i.waiting} ${i.waiting % 10 === 1 && i.waiting % 100 !== 11 ? "pieprasījums" : "pieprasījumi"}.` : "Šobrīd neviens pavadzīmi negaida, bet jaunas netiks izrakstītas.";

const NO_ANNUL = "Nespied «Anulēt».";
const NO_LOGIN_RETRY = "Nemēģini pieslēgties atkārtoti: pēc vairākām kļūdām CSDD kontu bloķē.";
const NO_DOUBLE = "Neveido otru pavadzīmi, kamēr nav pārbaudīts CSDD.";
const BY_HAND = "Ja pavadzīmi vajag tūlīt, izraksti to CSDD ar roku un pieprasījumu portālā atcel.";
const BY_HAND_IF_OPEN = "Ja tev CSDD atveras un pavadzīmi vajag tūlīt, izraksti to ar roku un pieprasījumu portālā atcel.";
const TELL = "Kad atrisināts, pasaki Nilam. Automātika pati turpinās pēc tam, kad kontu atļauj serverī.";

const TEXTS: Record<DutyProblemCode, (i: DutyTextInput) => DutyText> = {
  konts_noraidits: (i) => ({
    title: `CSDD nepieņem ${firm(i)} pieslēgšanos`,
    what: `CSDD noraidīja ${firm(i)} konta pieslēgšanos. Automātika apstājās un vairs nemēģina.`,
    waybill: waitingText(i),
    steps: ["Vienu reizi pieslēdzies CSDD pats savā pārlūkā un izlasi, ko CSDD raksta.", "Ja konts ir bloķēts, zvani CSDD un lūdz to atbloķēt.", TELL, BY_HAND_IF_OPEN],
    dont: [NO_LOGIN_RETRY, NO_ANNUL],
  }),
  konts_parole: (i) => ({
    title: `CSDD prasa jaunu paroli: ${firm(i)}`,
    what: `${firm(i)} CSDD konta parole ir beigusies vai jāmaina. Automātika apstājās.`,
    waybill: waitingText(i),
    steps: ["Nomaini paroli CSDD lapā my.csdd.gov.lv.", "Jauno paroli ieliek 1Password, nevis čatā vai e-pastā.", "Pasaki Nilam, ka parole ir nomainīta: to vēl jāieraksta serverī.", BY_HAND_IF_OPEN],
    dont: ["Nesūti paroli ziņā.", NO_LOGIN_RETRY, NO_ANNUL],
  }),
  konts_neskaidrs: (i) => ({
    title: `CSDD konts apturēts: ${firm(i)}`,
    what: `Pēc ${firm(i)} pieslēgšanās CSDD atvērās negaidīta lapa vai atbilde nepienāca. Drošības dēļ automātika apstājās.`,
    waybill: waitingText(i),
    steps: ["Vienu reizi pieslēdzies CSDD pats savā pārlūkā.", "Ja CSDD rāda paziņojumu, izlasi to un izpildi, ko tas prasa.", TELL, BY_HAND_IF_OPEN],
    dont: [NO_LOGIN_RETRY, NO_ANNUL],
  }),
  vpn: (i) => ({
    title: "Nav savienojuma ar CSDD (VPN)",
    what: "Serveris nevar pieslēgties CSDD VPN. Divas reizes neizdevās, tāpēc vairs nemēģina.",
    waybill: waitingText(i),
    steps: ["Pārbaudi, vai CSDD VPN strādā tavā datorā.", "Ja nestrādā arī tev, zvani CSDD: traucējums ir pie viņiem.", "Ja tev strādā, pasaki Nilam: jāpārbauda servera VPN konts.", BY_HAND],
    dont: ["Nemaini servera VPN paroli pats.", NO_ANNUL],
  }),
  csdd: (i) => ({
    title: "CSDD ilgstoši neatbild",
    what: "CSDD vairākas reizes pēc kārtas neatbildēja vai atvēra kļūdas lapu. Automātika turpina mēģināt retāk.",
    waybill: waitingText(i),
    steps: ["Atver CSDD savā pārlūkā un paskaties, vai tas strādā.", "Ja nestrādā, pagaidi: automātika turpinās pati.", "Ja tev strādā, bet automātikai ne, pasaki Nilam.", BY_HAND],
    dont: [NO_DOUBLE, NO_ANNUL],
  }),
  serviss: (i) => ({
    title: "Pavadzīmju programma serverī nestrādā",
    what: "Programma apstājās, un pēc vairākām restartēšanas reizēm tā joprojām nestrādā.",
    waybill: waitingText(i),
    steps: ["Pasaki Nilam: programma jāapskata serverī.", BY_HAND],
    dont: [NO_DOUBLE, NO_ANNUL],
  }),
  dezura_kluse: (i) => ({
    title: "Serveris neatbild",
    what: "No pavadzīmju servera vairāk nekā 10 minūtes nav ziņu. Iespējams, tas ir izslēgts vai bez interneta.",
    waybill: waitingText(i),
    steps: ["Pasaki Nilam: jāpārbauda, vai serveris strādā.", "Ja kāds pieprasījums bija darbā, vispirms paskaties CSDD, vai pavadzīme jau nav izrakstīta.", BY_HAND],
    dont: [NO_DOUBLE, NO_ANNUL],
  }),
  nezinams: (i) => ({
    title: "Pārbaudi CSDD: rezultāts nav zināms",
    what: `${which(i)}: darbs apstājās tieši saglabāšanas vai pārtraukšanas brīdī, un pārbaude CSDD atbildi nedeva.`,
    waybill: "NAV ZINĀMS, vai pavadzīme ir izrakstīta.",
    steps: [`CSDD atver izrakstītās pavadzīmes un atrodi numurzīmi ${i.plate || "no pieprasījuma"}.`, "Ja derīga pavadzīme ir, lieto to: jaunu nevajag.", "Ja tās nav, portālā izveido jaunu pieprasījumu."],
    dont: [NO_DOUBLE, "Nespied «Atkārtot» vecajam pieprasījumam.", NO_ANNUL],
  }),
  bez_pavadzimes: (i) => ({
    title: "STEIDZAMI: auto ir bez pavadzīmes",
    what: `${which(i)}: iepriekšējā pavadzīme${i.waybillNo ? ` ${i.waybillNo}` : ""} ir pārtraukta, bet jauno izrakstīt neizdevās.`,
    waybill: "Jaunā pavadzīme NAV izrakstīta. Ar šo numurzīmi šobrīd braukt nedrīkst.",
    steps: ["Pasaki šoferim, lai nebrauc.", "Portālā atver pieprasījumu un spied «Atkārtot».", "Ja pēc 5 minūtēm pavadzīmes nav, izraksti to CSDD ar roku."],
    dont: [NO_ANNUL],
  }),
  dza: (i) => ({
    title: "B192-7 pavadzīme jāizraksta ar roku",
    what: `${which(i)}: SIA Dzintarzeme Auto pavadzīmes automātika pagaidām neraksta.`,
    waybill: "Pavadzīme NAV izrakstīta.",
    steps: ["Pieslēdzies CSDD ar SIA Dzintarzeme Auto kontu.", "Izraksti pavadzīmi numurzīmei B192-7.", "Pieprasījumu portālā atcel."],
    dont: ["Neizmanto SIA ĪRISS kontu šai numurzīmei.", NO_LOGIN_RETRY, NO_ANNUL],
  }),
  cilveks: (i) => ({
    title: "Pavadzīme jāizraksta ar roku",
    what: `${which(i)}: automātika pavadzīmi izrakstīt nevarēja un droša labojuma nav.`,
    waybill: "Pavadzīme NAV izrakstīta.",
    steps: ["Portālā atver pieprasījumu un izlasi iemeslu.", "Ja vari to izlabot, atcel šo un izveido jaunu pieprasījumu.", "Ja nevari, izraksti pavadzīmi CSDD ar roku un pieprasījumu atcel."],
    dont: [NO_DOUBLE, NO_ANNUL],
  }),
  pdf: (i) => ({
    title: "Pavadzīme ir, bet PDF trūkst",
    what: `${which(i)}: PDF failu${i.waybillNo ? ` pavadzīmei ${i.waybillNo}` : ""} neizdevās saglabāt.`,
    waybill: `Pavadzīme${i.waybillNo ? ` ${i.waybillNo}` : ""} IR izrakstīta un derīga.`,
    steps: [`CSDD atver pavadzīmi${i.waybillNo ? ` ${i.waybillNo}` : ""} un saglabā PDF.`, "Ieliec PDF Dropbox mapē «Pavadzīmes_IRISS»."],
    dont: ["Neraksti pavadzīmi no jauna.", NO_ANNUL],
  }),
  ai: () => ({
    title: "Dežūraģents nav pieejams",
    what: "Claude nestrādā (limits vai pieslēgšanās). Programma turpina rakstīt parastās pavadzīmes, bet neskaidros pieprasījumus atdod cilvēkam.",
    waybill: "Parastās pavadzīmes tiek izrakstītas.",
    steps: ["Pārbaudi Claude limitu. Ja tas ir beidzies, pietiek pagaidīt.", "Ja limits ir, serverī jāatjauno Claude pieslēgšanās."],
    dont: ["Nepērc papildu limitu bez vajadzības."],
  }),
};

export function dutyText(code: DutyProblemCode, input: DutyTextInput = {}): DutyText {
  const t = TEXTS[code](input);
  return input.first ? { ...t, steps: t.steps.map((s) => s.replace(/(pasaki) Nilam/i, "$1 galvenajam Claude")) } : t;
}

/** Bloķētā ekrānā: īsi, svarīgākais pirmais. */
export function dutyPushText(t: DutyText): { title: string; body: string } {
  return { title: t.title, body: `${t.waybill} ${t.steps[0]}`.slice(0, 240) };
}

export function dutyEmailText(t: DutyText, url: string): { subject: string; body: string } {
  return {
    subject: `Pavadzīmes: ${t.title}`,
    body: [t.what, "", t.waybill, "", "Ko darīt:", ...t.steps.map((s, i) => `${i + 1}. ${s}`), "", "Ko nedarīt:", ...t.dont.map((d) => `- ${d}`), "", `Kad risini, atver un spied «Es risinu»: ${url}`].join("\n"),
  };
}

export type DutyDigest = { fixed: { retried: number; chosen: number; restarted: number; verified: number; pdf: number } };
/** Rīta ziņa tikai tad, ja naktī vai vakar kaut ko laboja; citādi null. */
export function dutyDigestText(d: DutyDigest): { title: string; body: string } | null {
  const f = d.fixed;
  const parts = [
    f.retried ? `atkārtoja ${f.retried}` : "",
    f.chosen ? `modeli vai adresi izvēlējās ${f.chosen}` : "",
    f.verified ? `CSDD pārbaudīja ${f.verified}` : "",
    f.pdf ? `PDF atjaunoja ${f.pdf}` : "",
    f.restarted ? `programmu restartēja ${f.restarted}` : "",
  ].filter(Boolean);
  return parts.length ? { title: "Pavadzīmju dežūra: viss kārtībā", body: `Pēdējā diennaktī pati salaboja: ${parts.join(", ")}.` } : null;
}

const SAMPLE: DutyTextInput = { konts: "IRISS", plate: "B193-7", car: "VOLVO V60", waybillNo: "P01234", waiting: 2 };

/** Saraksts Nilam: visi teksti ar izdomātu piemēru. */
export function dutyTextsMarkdown(): string {
  const out = [
    "# Pavadzīmju dežūras teksti",
    "",
    "Ģenerēts no `lib/iriss-waybill-duty-texts.ts` ar izdomātu piemēru. Šo failu ar roku nelabo.",
    "",
    "## Kad vajadzīgs cilvēks (vispirms Nils, pēc 20 min Toms)",
    "",
    "Tā, kā to lasa Toms. Nilam «pasaki Nilam» vietā ir «pasaki galvenajam Claude».",
  ];
  for (const code of DUTY_PROBLEM_CODES) {
    const t = dutyText(code, code === "dza" ? { ...SAMPLE, konts: "DZA", plate: "B192-7" } : SAMPLE);
    const p = dutyPushText(t);
    out.push("", `### ${t.title}`, "", `**Telefonā:** ${p.title}. ${p.body}`, "", `**E-pastā un lapā:** ${t.what} ${t.waybill}`, "", ...t.steps.map((s, i) => `${i + 1}. ${s}`), "", `Nedarīt: ${t.dont.join(" ")}`);
  }
  out.push("", "## Pieprasītājam (pieprasījums atdots)", "", ...Object.values(RETURN_TEXT).map((t) => `- ${t}`));
  out.push("", "Ja modelis nav drošs: «Izvēlies CSDD modeli: VOLVO V60, VOLVO V70. Pavadzīme NAV izveidota.» un pogas ar šiem modeļiem.");
  const d = dutyDigestText({ fixed: { retried: 2, chosen: 1, restarted: 1, verified: 1, pdf: 0 } })!;
  out.push("", "## Rīta ziņa Nilam (tikai, ja kaut ko laboja)", "", `${d.title}. ${d.body}`, "");
  return out.join("\n");
}
