/**
 * Kanādas «Atvērt pārlūkā» saites (CPIC zagtie auto, IBC VIN Verify). Serveris šīs lapas nelasa: noteikumi
 * paredz personīgu piekrišanu. Tīra loģika (klients + serveris).
 */

/** VIN pievieno kā `?vin=`: lapas parametru ignorē vai aizpilda formu, operators redz, kuram VIN saite atvērta. */
function withVinParam(url: string, vin: string): string {
  const clean = vin.trim().toUpperCase();
  if (!clean) return url;
  return `${url}${url.includes("?") ? "&" : "?"}vin=${encodeURIComponent(clean)}`;
}

/** Kanādas policijas (RCMP) CPIC zagto auto meklēšana. Noteikumi jāapstiprina pašam katrā vaicājumā. */
export function cpicStolenVehicleUrl(vin: string): string {
  return withVinParam("https://www.cpic-cipc.ca/sve-rve-eng.htm", vin);
}

/** IBC VIN Verify (Kanādas apdrošinātāji): plūdi / ugunsgrēks / salvage. Noteikumi jāapstiprina pašam. */
export function ibcVinVerifyUrl(vin: string): string {
  return withVinParam("https://www.ibc.ca/industry-resources/insurance-data-tools/vin-verify", vin);
}
