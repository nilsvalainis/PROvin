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

/** Kas lasa: Nils; otrais cilvēks ar savu CSDD pieslēgumu; jebkurš, kam pieslēguma nav (vai tas nav zināms). */
export type DutyReader = "first" | "csdd" | "no_csdd";
export type DutyTextInput = { konts?: "IRISS" | "DZA" | ""; plate?: string; car?: string; waybillNo?: string; waiting?: number; reader?: DutyReader };
export type DutyText = { title: string; what: string; waybill: string; steps: string[]; dont: string[] };

const firm = (i: DutyTextInput) => (i.konts === "DZA" ? "SIA Dzintarzeme Auto" : "SIA ĪRISS");
const which = (i: DutyTextInput) => [i.car, i.plate].filter(Boolean).join(", ") || "pieprasītais auto";
const waitingText = (i: DutyTextInput) =>
  i.waiting ? `Pavadzīmes NAV izrakstītas: gaida ${i.waiting} ${i.waiting % 10 === 1 && i.waiting % 100 !== 11 ? "pieprasījums" : "pieprasījumi"}.` : "Šobrīd neviens pavadzīmi negaida, bet jaunas netiks izrakstītas.";

const NO_ANNUL = "Nespied «Anulēt».";
const NO_LOGIN_RETRY = "Nemēģini pieslēgties atkārtoti: pēc vairākām kļūdām CSDD kontu bloķē.";
/** Portāla poga der tikai ĪRISS kontam (DZA tur ir izslēgts). */
const TRY_ONCE = (i: DutyTextInput) => (i.konts === "DZA" ? "Kad cēlonis novērsts, pasaki galvenajam Claude." : "Kad cēlonis novērsts, pavadzīmju lapā spied «Mēģināt vienu reizi».");
const TRY_ONLY_FIXED = "Nespied «Mēģināt vienu reizi», kamēr cēlonis nav novērsts.";
const CANCEL_FIRST = "Neraksti ar roku, kamēr pieprasījums nav atcelts: to var izrakstīt otrreiz.";
const ADD = "lapā spied «Pievienot ar roku izrakstītu»";

/** Otrajam ziņo tad, kad Nils nav sasniedzams: vispirms tas, ar ko auto var braukt, un tikai beigās «pasaki Nilam». */
function bySecond(i: DutyTextInput, tell: string, resumes = true): string[] {
  const account = i.konts === "DZA" ? " ar SIA Dzintarzeme Auto kontu" : "";
  if (i.reader === "csdd") {
    return [
      i.waiting === 0 ? "Ja pavadzīmi vajag, vispirms portālā pieprasījumu atcel, lai to neizraksta otrreiz." : "Portālā pieprasījumu atcel, lai to neizraksta otrreiz.",
      `Izraksti pavadzīmi CSDD ar roku${account}.`,
      `Pavadzīmju ${ADD}.`,
      `Kad Nils sasniedzams, pasaki viņam: ${tell}`,
    ];
  }
  return [
    `Piezvani Nilam vai citam, kam ir CSDD pieslēgums${account}, un palūdz izrakstīt pavadzīmi ar roku.`,
    "Ja viņš var, portālā pieprasījumu atcel, un tikai tad lai viņš raksta.",
    `Kad pavadzīme ir, pavadzīmju ${ADD}.`,
    resumes ? "Ja neviena nav, pieprasījumu neatcel un auto lai nebrauc: kad traucējums beigsies, automātika mēģinās vēlreiz." : "Ja neviena nav, auto lai nebrauc: automātika šo pati vairs neizrakstīs.",
  ];
}
const FIRST_BY_HAND = `Ja pavadzīmi vajag tūlīt: portālā pieprasījumu atcel, tad izraksti CSDD ar roku un ${ADD}.`;

/** fix - ko dara Nils; tell - ko otrais viņam pasaka; steps - ja soļi nav atkarīgi no šīs kārtības. */
type Source = Omit<DutyText, "steps"> & ({ fix: string[]; tell: string } | { steps: string[] }) & { gaveUp?: boolean };

const TEXTS: Record<DutyProblemCode, (i: DutyTextInput) => Source> = {
  konts_noraidits: (i) => ({
    title: `CSDD nepieņem ${firm(i)} pieslēgšanos`,
    what: `CSDD noraidīja ${firm(i)} konta pieslēgšanos. Automātika apstājās un vairs nemēģina.`,
    waybill: waitingText(i),
    fix: ["Vienu reizi pieslēdzies CSDD pats savā pārlūkā un izlasi, ko CSDD raksta.", "Ja konts ir bloķēts, zvani CSDD un lūdz to atbloķēt.", TRY_ONCE(i)],
    tell: "CSDD nepieņem servera pieslēgšanos.",
    dont: [CANCEL_FIRST, NO_LOGIN_RETRY, NO_ANNUL],
  }),
  konts_parole: (i) => ({
    title: `CSDD prasa jaunu paroli: ${firm(i)}`,
    what: `${firm(i)} CSDD konta parole ir beigusies vai jāmaina. Automātika apstājās.`,
    waybill: waitingText(i),
    fix: ["Nomaini paroli CSDD lapā my.csdd.gov.lv.", "Jauno paroli ieliec 1Password, nevis čatā vai e-pastā.", `Pasaki galvenajam Claude, lai jauno paroli ieraksta serverī.${i.konts === "DZA" ? "" : " Kad ierakstīta, pavadzīmju lapā spied «Mēģināt vienu reizi»."}`],
    tell: "CSDD prasa jaunu paroli.",
    dont: ["Nesūti paroli ziņā.", CANCEL_FIRST, NO_LOGIN_RETRY, NO_ANNUL],
  }),
  konts_neskaidrs: (i) => ({
    title: `CSDD konts apturēts: ${firm(i)}`,
    what: `Pēc ${firm(i)} pieslēgšanās CSDD atvērās negaidīta lapa vai atbilde nepienāca. Drošības dēļ automātika apstājās.`,
    waybill: waitingText(i),
    fix: ["Vienu reizi pieslēdzies CSDD pats savā pārlūkā.", "Ja CSDD rāda paziņojumu, izlasi to un izpildi, ko tas prasa.", TRY_ONCE(i)],
    tell: "servera CSDD konts ir apturēts.",
    dont: [CANCEL_FIRST, NO_LOGIN_RETRY, NO_ANNUL],
  }),
  vpn: (i) => ({
    title: "Nav savienojuma ar CSDD (VPN)",
    what: "Serveris nevar pieslēgties CSDD VPN. Divas reizes neizdevās, tāpēc vairs nemēģina.",
    waybill: waitingText(i),
    fix: ["Pārbaudi, vai CSDD VPN strādā tavā datorā.", "Ja nestrādā arī tev, zvani CSDD: traucējums ir pie viņiem.", "Ja tev strādā, pasaki galvenajam Claude: jāpārbauda servera VPN konts."],
    tell: "serverim nav CSDD VPN savienojuma.",
    dont: [CANCEL_FIRST, "Nemaini servera VPN paroli.", NO_ANNUL],
  }),
  csdd: (i) => ({
    title: "CSDD ilgstoši neatbild",
    what: "CSDD vairākas reizes pēc kārtas neatbildēja vai atvēra kļūdas lapu. Automātika turpina mēģināt retāk.",
    waybill: waitingText(i),
    fix: ["Atver CSDD savā pārlūkā un paskaties, vai tas strādā.", "Ja nestrādā, pagaidi: automātika turpinās pati.", "Ja tev strādā, bet automātikai ne, pasaki galvenajam Claude."],
    tell: "automātikai CSDD neatbild.",
    dont: [CANCEL_FIRST, NO_ANNUL],
  }),
  serviss: (i) => ({
    title: "Pavadzīmju programma serverī nestrādā",
    what: "Programma apstājās, un pēc vairākām restartēšanas reizēm tā joprojām nestrādā.",
    waybill: waitingText(i),
    fix: ["Pasaki galvenajam Claude: programma jāapskata serverī."],
    tell: "pavadzīmju programma serverī nestrādā.",
    dont: [CANCEL_FIRST, NO_ANNUL],
  }),
  dezura_kluse: (i) => ({
    title: "Serveris neatbild",
    what: "No pavadzīmju servera vairāk nekā 10 minūtes nav ziņu. Iespējams, tas ir izslēgts vai bez interneta. Ja kāds pieprasījums bija darbā, vispirms CSDD paskaties, vai pavadzīme jau nav izrakstīta.",
    waybill: waitingText(i),
    fix: ["Pasaki galvenajam Claude: jāpārbauda, vai serveris strādā."],
    tell: "pavadzīmju serveris neatbild.",
    dont: [CANCEL_FIRST, NO_ANNUL],
  }),
  nezinams: (i) => {
    const plate = i.plate || "no pieprasījuma";
    const own = [`CSDD izrakstītajās pavadzīmēs atrodi numurzīmi ${plate}. Ja ir derīga pavadzīme, lieto to: jaunu nevajag.`, "Ja tās nav, portālā pieprasījumu atcel.", `Tikai tad izraksti pavadzīmi CSDD ar roku un ${ADD}.`];
    return {
      title: "Pārbaudi CSDD: rezultāts nav zināms",
      what: `${which(i)}: darbs apstājās tieši saglabāšanas vai pārtraukšanas brīdī, un pārbaude CSDD atbildi nedeva.`,
      waybill: "NAV ZINĀMS, vai pavadzīme ir izrakstīta.",
      steps:
        i.reader === "first"
          ? own
          : i.reader === "csdd"
            ? [...own, "Kad Nils sasniedzams, pasaki viņam, kas CSDD bija redzams."]
            : [
                `Piezvani Nilam vai citam, kam ir CSDD pieslēgums: lai paskatās, vai numurzīmei ${plate} ir derīga pavadzīme.`,
                "Ja ir, lieto to: jaunu nevajag.",
                `Ja nav, portālā pieprasījumu atcel, un tikai tad lai viņš raksta CSDD ar roku. Pēc tam ${ADD}.`,
                "Kamēr nav skaidrs, auto lai nebrauc.",
              ],
      dont: ["Neraksti otru pavadzīmi, kamēr nav pārbaudīts CSDD.", "Nespied «Atkārtot».", NO_ANNUL],
    };
  },
  bez_pavadzimes: (i) => ({
    title: "STEIDZAMI: auto ir bez pavadzīmes",
    what: `${which(i)}: iepriekšējā pavadzīme${i.waybillNo ? ` ${i.waybillNo}` : ""} ir pārtraukta, bet jauno izrakstīt neizdevās.`,
    waybill: "Jaunā pavadzīme NAV izrakstīta.",
    fix: ["Portālā atver pieprasījumu un izlasi iemeslu."],
    gaveUp: true,
    tell: "vecā pavadzīme tika pārtraukta, bet jauno automātika neizrakstīja.",
    dont: ["Šoferis lai nebrauc, kamēr jaunās pavadzīmes nav.", CANCEL_FIRST, NO_ANNUL],
  }),
  dza: (i) => ({
    title: "B192-7 pavadzīme jāizraksta ar roku",
    what: `${which(i)}: SIA Dzintarzeme Auto pavadzīmes automātika pagaidām neraksta.`,
    waybill: "Pavadzīme NAV izrakstīta.",
    steps:
      i.reader === "first" || i.reader === "csdd"
        ? ["Portālā pieprasījumu atcel.", "Izraksti pavadzīmi CSDD ar SIA Dzintarzeme Auto kontu.", `Pavadzīmju ${ADD}.`]
        : [...bySecond({ ...i, konts: "DZA" }, "").slice(0, 3), "Ja neviena nav, auto lai nebrauc."],
    dont: ["Neizmanto SIA ĪRISS kontu šai numurzīmei.", CANCEL_FIRST, NO_LOGIN_RETRY, NO_ANNUL],
  }),
  cilveks: (i) => ({
    title: "Pavadzīme jāizraksta ar roku",
    what: `${which(i)}: automātika pavadzīmi izrakstīt nevarēja un droša labojuma nav. Iemesls ir redzams pieprasījumā.`,
    waybill: "Pavadzīme NAV izrakstīta.",
    fix: ["Portālā atver pieprasījumu un izlasi iemeslu.", "Ja vari to izlabot, atcel šo un izveido jaunu pieprasījumu."],
    gaveUp: true,
    tell: "šo pieprasījumu automātika nevarēja izrakstīt.",
    dont: [CANCEL_FIRST, NO_ANNUL],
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

/** Bez norādīta lasītāja - drošākais variants: pieslēguma nav. */
export function dutyText(code: DutyProblemCode, input: DutyTextInput = {}): DutyText {
  const i: DutyTextInput = { ...input, reader: input.reader ?? "no_csdd" };
  const { title, what, waybill, dont, gaveUp, ...rest } = TEXTS[code](i);
  const steps = "steps" in rest ? rest.steps : i.reader === "first" ? [...rest.fix, FIRST_BY_HAND] : bySecond(i, rest.tell, !gaveUp);
  return { title, what, waybill, steps, dont: i.reader === "first" && code.startsWith("konts_") && i.konts !== "DZA" ? [TRY_ONLY_FIXED, ...dont] : dont };
}

/** Viens atgādinājums pieprasītājam, ja jautājums 30 min stāv bez atbildes. */
export function questionReminderText(i: { car: string; plate: string; about: "model" | "address"; hasChoices: boolean }): { title: string; body: string } {
  const what = i.about === "model" ? "auto modeli" : "ielu";
  return {
    title: "Pavadzīme gaida tavu atbildi",
    body: `${[i.car, i.plate].filter(Boolean).join(", ")}: pavadzīme NAV izrakstīta. ${i.hasChoices ? `Atver pieprasījumu un izvēlies ${what}.` : `CSDD sarakstā to neatrada. Izveido pieprasījumu vēlreiz un izvēlies ${what} no saraksta.`}`,
  };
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
    "Tomam ir divi varianti: ar savu CSDD pieslēgumu un bez tā. Tagad lieto «bez pieslēguma» (22.12: Tomam tā nav).",
  ];
  const list = (steps: string[]) => steps.map((s, n) => `${n + 1}. ${s}`);
  for (const code of DUTY_PROBLEM_CODES) {
    const input = code === "dza" ? { ...SAMPLE, konts: "DZA" as const, plate: "B192-7" } : SAMPLE;
    const [nils, own, none] = (["first", "csdd", "no_csdd"] as const).map((reader) => dutyText(code, { ...input, reader }));
    out.push("", `### ${nils.title}`, "", `${nils.what} ${nils.waybill}`, "", "Nilam:", "", ...list(nils.steps));
    if (code !== "pdf" && code !== "ai") out.push("", "Tomam, ja ir CSDD pieslēgums:", "", ...list(own.steps), "", "Tomam, ja pieslēguma nav:", "", ...list(none.steps));
    const p = dutyPushText(nils);
    out.push("", `Nedarīt: ${nils.dont.join(" ")}`, "", `Telefonā (Nilam): ${p.title}. ${p.body}`);
  }
  out.push("", "## Pieprasītājam (pieprasījums atdots)", "", ...Object.values(RETURN_TEXT).map((t) => `- ${t}`));
  out.push("", "Ja modelis nav drošs: «Izvēlies CSDD modeli: VOLVO V60, VOLVO V70. Pavadzīme NAV izveidota.» un pogas ar šiem modeļiem.");
  const r = questionReminderText({ car: "VOLVO V60", plate: "B193-7", about: "model", hasChoices: true });
  out.push("", `Ja uz jautājumu 30 min nav atbildes, viens atgādinājums: «${r.title}. ${r.body}»`);
  const d = dutyDigestText({ fixed: { retried: 2, chosen: 1, restarted: 1, verified: 1, pdf: 0 } })!;
  out.push("", "## Rīta ziņa Nilam (tikai, ja kaut ko laboja)", "", `${d.title}. ${d.body}`, "");
  return out.join("\n");
}
