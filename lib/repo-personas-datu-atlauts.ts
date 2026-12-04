/**
 * Atļautais saraksts personas datu sargam (lib/repo-personas-datu-sargs.test.ts).
 * Katram ierakstam OBLIGĀTS `kapec` - kāpēc atļauts. Vērtības šeit neraksta: tikai sha256 prefikss
 * (`personasDatuHash`, 16 hex, no trim+lowercase vērtības), fails (precīzs ceļš vai mape ar «/»)
 * un/vai tips.
 */
export type PersonasDatuTips = "e-pasts" | "tālrunis" | "IBAN" | "personas kods" | "numurzīme";

export type AtlautsIeraksts = {
  /** Precīzs faila ceļš vai mapes prefikss ar «/» beigās. Nav - jebkurš fails. */
  fails?: string;
  tips?: PersonasDatuTips;
  /** sha256(trim+lowercase vērtība) pirmie 16 hex. Nav - jebkura šī tipa vērtība failā. */
  hash?: string;
  /** Tikai e-pastiem: domēns (arī apakšdomēni), piem. uzņēmuma publiskais domēns. */
  domens?: string;
  kapec: string;
};

export const ATLAUTS: AtlautsIeraksts[] = [
  { tips: "e-pasts", domens: "provin.lv", kapec: "PROVIN uzņēmuma domēns (info@, noreply@, testu adreses) - publisks" },
  { tips: "e-pasts", domens: "dzintarzemeauto.lv", kapec: "Dzintarzeme Auto uzņēmuma domēns - publisks" },
  // Uzņēmumu publiskie kontakti
  { tips: "e-pasts", hash: "f7ab36b19372aeef", kapec: "SIA ĪRISS uzņēmuma publiskais e-pasts (inbox.lv)" },
  { tips: "e-pasts", hash: "7ba1a316ac8c813e", kapec: "Dzintarzeme Auto publiskais e-pasts iestādēm (inbox.lv)" },
  { tips: "tālrunis", hash: "948f91bab667aee5", kapec: "PROVIN klientu tālrunis - publisks vietnē" },
  { tips: "tālrunis", hash: "d8bd9bbe43974f50", kapec: "Iestāžu/EKII tālrunis - uzņēmuma publisks kontakts" },
  { tips: "tālrunis", hash: "06e7576be163adb2", kapec: "Dzintarzeme Auto tālrunis dokumentu galvenē - uzņēmuma publisks kontakts" },
  { tips: "IBAN", hash: "39d01eb8ffd607f0", kapec: "SIA ĪRISS uzņēmuma konts līgumos/rēķinos - juridiskas personas rekvizīts" },
  // Iestāžu un servisu adreses (nav personas dati)
  { tips: "e-pasts", domens: "csdd.gov.lv", kapec: "CSDD iestādes adreses ierakstītās e.csdd lapās" },
  { tips: "e-pasts", domens: "lvif.gov.lv", kapec: "LVIF iestādes adrese (EKII)" },
  { tips: "e-pasts", domens: "stat.vin", kapec: "stat.vin servisa atbalsta adrese avota lapā" },
  { tips: "e-pasts", domens: "checkthisreg.com", kapec: "CheckThisReg sūtītāja adrese (pasta filtrs)" },
  { tips: "e-pasts", domens: "oneautoapi.com", kapec: "OneAuto servisa atbalsta adrese" },
  { tips: "e-pasts", domens: "carvertical.com", kapec: "carVertical sūtītāja adreses (pasta filtrs un testi)" },
  { tips: "e-pasts", domens: "notcarvertical.com", kapec: "negatīvs tests sūtītāja filtram (izdomāts)" },
  { tips: "e-pasts", domens: "carfax.eu", kapec: "CARFAX sūtītāja domēns pasta filtrā" },
  { tips: "e-pasts", domens: "izs.me", kapec: "npm pakotnes autora metadati package-lock.json" },
  // URL ar lietotāju:paroli testos (regex tos uztver kā e-pastus)
  { tips: "e-pasts", domens: "usefixie.com", kapec: "proxy URL veidne testos (izdomāts lietotājs/parole)" },
  { tips: "e-pasts", domens: "vercel-storage.com", kapec: "URL ar akreditācijas datiem - tests, ka tos noņem" },
  { tips: "e-pasts", domens: "autobid.de", kapec: "URL ar akreditācijas datiem - tests, ka tos noņem" },
  { tips: "e-pasts", domens: "openlane.eu", kapec: "URL ar akreditācijas datiem - tests, ka tos noņem" },
  { tips: "e-pasts", domens: "auto1.com", kapec: "URL ar akreditācijas datiem - tests, ka tos noņem" },
  // UI vietturi (placeholder) ievades laukos - izdomātas adreses, UI tekstu nemainām
  { tips: "e-pasts", domens: "piemers.lv", kapec: "UI vietturis (piemers.lv)" },
  { tips: "e-pasts", domens: "beispiel.de", kapec: "UI vietturis (DE)" },
  { tips: "e-pasts", domens: "firma.de", kapec: "UI vietturis (DE)" },
  { tips: "e-pasts", domens: "company.com", kapec: "UI vietturis (EN)" },
  { tips: "e-pasts", domens: "company.lv", kapec: "UI vietturis (RU)" },
  { tips: "e-pasts", domens: "email.com", kapec: "UI vietturis (EN)" },
  { tips: "e-pasts", domens: "uznemums.lv", kapec: "UI vietturis (LV)" },
  { tips: "e-pasts", domens: "epasts.lv", kapec: "UI vietturis maketā" },
  { fails: "messages/lv/riskAuditGuide.json", tips: "e-pasts", hash: "36aa6aff690c772a", kapec: "UI vietturis (vispārīgs vārds inbox.lv)" },
  // Testi, kam vajag reālu bezmaksas pasta domēnu
  { fails: "lib/b2b-company-verify.test.ts", tips: "e-pasts", hash: "e59ac3be3e9cacb0", kapec: "tests: gmail.com = bezmaksas pasts (izdomāts vārds)" },
  { fails: "lib/b2b-company-verify-fixtures.ts", tips: "e-pasts", hash: "e59ac3be3e9cacb0", kapec: "tests: gmail.com = bezmaksas pasts (izdomāts vārds)" },
  { fails: "lib/b2b-company-verify.test.ts", tips: "e-pasts", hash: "df3e7175b291b237", kapec: "tests: inbox.lv = bezmaksas pasts (vispārīga adrese info@)" },
  { fails: "lib/admin-google-oidc.test.ts", tips: "e-pasts", hash: "8b7e4cf8aae0e049", kapec: "tests: neatļauts Gmail konts nevar ielogoties adminā" },
  // Gaida Nila lēmumu (skenēšana 04.12): aģentu instrukcijas ar Nila darba pastu
  { fails: ".claude/agents/", tips: "e-pasts", hash: "ade1cd35d4ac51a7", kapec: "aģentu instrukcijas - Nila lēmums, vai aizstāt" },
  { fails: "CLAUDE.md", tips: "e-pasts", hash: "ade1cd35d4ac51a7", kapec: "aģentu instrukcijas - Nila lēmums, vai aizstāt" },
  { fails: "docs/grok-clone-instructions.md", tips: "e-pasts", kapec: "aģentu instrukcijas (Nila konti) - Nila lēmums, vai aizstāt" },
  // Gaida lēmumu: prod konsultācijas atjaunošanas kods ar klienta datiem (mainot - mainās atjaunotie dati)
  { fails: "lib/consultation-recovery-artis-milicins.ts", kapec: "prod atjaunošanas kods - jāizlemj atsevišķi (dzēst vai pārnest uz Blob)" },
  { fails: "lib/consultation-recovery-artis-milicins.test.ts", kapec: "prod atjaunošanas koda tests - kopā ar iepriekšējo" },
  // Testu veidnes
  { fails: "lib/order-dropbox.test.ts", tips: "numurzīme", hash: "2d09454dacfdda8f", kapec: "izdomāta numurzīme testā" },
  { fails: "lib/kfzgutachten/", tips: "numurzīme", hash: "75e43aae56d870d8", kapec: "DE parauga numurs (nav LV)" },
];
