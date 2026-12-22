/**
 * Servisa vietas nosaukuma ticamība. OneAuto «service_provider» reizēm ir svešs uzņēmums (masāžas prakse,
 * ķegļu klubs, banka) - klientam to nerāda kā dīleri. Paliek valsts, ja tā adresē ir zināma.
 */
import { countryLabelToIso2 } from "@/lib/country-names-lv";

/**
 * Tikai skaidras ne-auto pazīmes: dīleris ar personas uzvārdu («Albert Bauer GmbH») NAV atzīmēts.
 * Šaubu gadījumā nosaukums paliek.
 */
const NON_WORKSHOP_RE =
  /massage|massagepraxis|therapie|therapeut|physio|praxis\b|spezialpraxis|bindegewebs|arztpraxis|zahnarzt|\bkegel|kegelclub|kegelklub|gut\s+holz|\be\.\s?v\.?(?=\s|,|$)|\bverein\b|sportverein|\bclub\b|\bklub\b|restaurant|gaststätte|hotels?\b|friseur|kosmetik|apotheke|kirchengemeinde|kirche(?!n)|schule\b|kindergarten|b[äa]ckerei|metzgerei|fleischerei|\bbank\b|sparkasse|versicherung|immobilien|hausverwaltung|steuerberat|rechtsanw|notariat|pflegedienst|seniorenheim|altenheim|krankenhaus|bestattung|reiseb[üu]ro|druckerei|\bverlag\b|\bbakery\b|\binsurance\b|\breal\s+estate\b|\blaw\s+firm\b|\bpharmacy\b|\bhospital\b|\bhair\s*dresser|\bbeauty\b/iu;

/** Auto / servisa pazīmes nosaukumā - tad vieta noteikti ir serviss. */
const WORKSHOP_HINT_RE =
  /auto|kfz|car\b|cars\b|motor|garage|werkstatt|workshop|service|servis|reifen|tyre|tire|karosserie|lackier|niederlassung|\bbmw\b|mercedes|benz|\bmini\b|audi|volkswagen|\bvw\b|opel|ford|renault|nissan|toyota|volvo|skoda|seat|porsche|peugeot|citro[eë]n|fiat|hyundai|\bkia\b|mazda|honda|land\s+rover|jaguar|tesla|lexus|infiniti|subaru|suzuki|mitsubishi|dacia|cupra|alfa\s+romeo|\bjeep\b|chevrolet|\bsaab\b|bentley|ferrari|lamborghini|maserati|polestar/iu;

/** Vai servisa vietas nosaukums acīmredzami nav autoserviss. Adresi («…, Hotelstraße 5») neņem vērā. */
export function looksLikeNonWorkshopServiceProvider(location: string): boolean {
  const name = (location ?? "").split(",")[0]!.replace(/\s+/g, " ").trim();
  if (!name || WORKSHOP_HINT_RE.test(name)) return false;
  return NON_WORKSHOP_RE.test(name);
}

/** Klientam rādāmā vieta: neticamam nosaukumam atstāj tikai valsti no adreses beigām (vai tukšu). */
export function plausibleServiceLocation(location: string): string {
  if (!looksLikeNonWorkshopServiceProvider(location)) return location;
  const parts = location.split(",").map((p) => p.trim());
  const last = parts.length > 1 ? parts[parts.length - 1]! : "";
  return countryLabelToIso2(last) ? last : "";
}
