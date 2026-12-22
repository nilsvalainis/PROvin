/**
 * Admin kļūdu teksti latviski.
 * Pārlūka tīkla kļūdas («Failed to fetch», «Load failed») un API kodi («not_found») operatoram neko nepasaka,
 * tāpēc tos pārtulko. Teksti, kas jau ir rakstīti cilvēkam, paliek nemainīti.
 */

export const ADMIN_NETWORK_ERROR_LV = "Nav savienojuma ar serveri. Mēģini vēlreiz.";

const CODE_LV: Record<string, string> = {
  unauthorized: "Sesija beigusies. Pieslēdzies vēlreiz.",
  forbidden: "Šai darbībai nav tiesību.",
  not_found: "Ieraksts nav atrasts.",
  invalid_json: "Nederīgs pieprasījums.",
  invalid_body: "Nederīgs pieprasījums.",
  bad_request: "Nederīgs pieprasījums.",
  unknown_action: "Nederīgs pieprasījums.",
  missing_id: "Trūkst ieraksta numura.",
  missing_from: "Trūkst ieraksta, no kura pārnest datus.",
  invalid_session: "Nederīgs pasūtījuma numurs.",
  invalid_input: "Pārbaudi ievadītos laukus.",
  validation: "Pārbaudi ievadītos laukus.",
  invalid_template: "Šablons nav derīgs.",
  save_failed: "Neizdevās saglabāt.",
  load_failed: "Neizdevās ielādēt.",
  export_failed: "Neizdevās eksportēt.",
  render_failed: "Neizdevās izveidot tekstu.",
  smtp_not_configured: "E-pasta sūtīšana nav iestatīta.",
  rate_limited: "Pārāk daudz mēģinājumu. Pagaidi un mēģini vēlreiz.",
  timeout: "Serveris neatbildēja laikā. Mēģini vēlreiz.",
  server_error: "Servera kļūda. Mēģini vēlreiz.",
  upstream_error: "Avots neatbildēja. Mēģini vēlreiz.",
};

const NETWORK_RE = /failed to fetch|load failed|networkerror|network request failed|network connection was lost|the internet connection appears/i;
const ABORT_RE = /aborted|timed? ?out/i;
const PARSE_RE = /unexpected (?:token|end of)|is not valid json|did not match the expected pattern/i;
const CODE_RE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

function rawText(e: unknown): string {
  if (e instanceof Error) return e.message.trim();
  return typeof e === "string" ? e.trim() : "";
}

/** `e` - izņēmums, API `error` lauks vai jau gatavs teksts. `fallback` - ko rādīt, ja kods nav zināms. */
export function adminErrorLv(e: unknown, fallback: string): string {
  const raw = rawText(e);
  if (!raw) return fallback;
  const known = Object.hasOwn(CODE_LV, raw) ? CODE_LV[raw] : undefined;
  if (known) return known;
  if (NETWORK_RE.test(raw)) return ADMIN_NETWORK_ERROR_LV;
  if ((e instanceof Error && e.name === "AbortError") || ABORT_RE.test(raw)) return CODE_LV.timeout!;
  if (PARSE_RE.test(raw)) return fallback;
  if (CODE_RE.test(raw)) return fallback;
  return raw;
}
