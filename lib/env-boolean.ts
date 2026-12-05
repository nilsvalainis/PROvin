/**
 * Vienota env booleānu parsēšana. Katrs izsaukums skaidri norāda noklusējumu un alias sarakstus,
 * lai saglabātu esošo uzvedību (sk. `lib/env-boolean.test.ts` un `lib/feature-flags-audit.test.ts`).
 */

export const ENV_BOOL_ON_ALIASES = ["1", "true", "yes", "on"] as const;
/** Bez `on` (feature flags v2, fixtures u.c.). */
export const ENV_BOOL_ON_ALIASES_NO_ON = ["1", "true", "yes"] as const;
export const ENV_BOOL_OFF_ALIASES = ["0", "false", "no", "off"] as const;

export type ParseEnvBooleanOptions = {
  /** Rezultāts, kad `raw` ir tukšs / tikai atstarpes pēc trim. */
  defaultWhenEmpty: boolean;
  /** Vērtības, kas dod `true` (pēc normalizācijas). Ja tukšs, `true` nav atļauts ar alias. */
  trueValues?: readonly string[];
  /** Vērtības, kas dod `false` (pārbauda pirms `trueValues`). */
  falseValues?: readonly string[];
  /**
   * Kad vērtība nav tukša un nav ne `falseValues`, ne `trueValues` sarakstā.
   * Noklusējums: `false` (opt-in drošība).
   */
  defaultWhenUnknown?: boolean;
  /** Noklusējums `true` (trim + lowercase salīdzināšanai). */
  caseInsensitive?: boolean;
};

function normalizeEnvToken(raw: string, caseInsensitive: boolean): string {
  const trimmed = raw.trim();
  return caseInsensitive ? trimmed.toLowerCase() : trimmed;
}

function normalizeList(values: readonly string[] | undefined, caseInsensitive: boolean): string[] {
  if (!values?.length) return [];
  return values.map((v) => (caseInsensitive ? v.toLowerCase() : v));
}

/**
 * Parsē vienu env virkni. Neizlasa `process.env` - izsaucējs nodod `raw`.
 */
export function parseEnvBoolean(raw: string | undefined | null, options: ParseEnvBooleanOptions): boolean {
  const caseInsensitive = options.caseInsensitive !== false;
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return options.defaultWhenEmpty;

  const token = normalizeEnvToken(trimmed, caseInsensitive);
  const falseValues = normalizeList(options.falseValues, caseInsensitive);
  const trueValues = normalizeList(options.trueValues, caseInsensitive);

  if (falseValues.includes(token)) return false;
  if (trueValues.length > 0) return trueValues.includes(token);

  return options.defaultWhenUnknown ?? false;
}

/** Opt-in: tukšs izslēgts; `1` / `true` / `yes` / `on`. */
export function parseEnvBooleanOptInOn(raw: string | undefined | null): boolean {
  return parseEnvBoolean(raw, {
    defaultWhenEmpty: false,
    trueValues: ENV_BOOL_ON_ALIASES,
    defaultWhenUnknown: false,
  });
}

/** Opt-in bez `on`. */
export function parseEnvBooleanOptInNoOn(raw: string | undefined | null): boolean {
  return parseEnvBoolean(raw, {
    defaultWhenEmpty: false,
    trueValues: ENV_BOOL_ON_ALIASES_NO_ON,
    defaultWhenUnknown: false,
  });
}

/** Opt-out: tukšs ieslēgts; `false` / `0` / `off` / `no` izslēdz. */
export function parseEnvBooleanOptOut(raw: string | undefined | null): boolean {
  return parseEnvBoolean(raw, {
    defaultWhenEmpty: true,
    falseValues: ENV_BOOL_OFF_ALIASES,
    defaultWhenUnknown: true,
  });
}

/**
 * Tri-state kā `admin-drafts-daily-backup` `envFlag`: nezināma vērtība atgriež `defaultWhenEmpty`.
 */
export function parseEnvBooleanWithDefault(raw: string | undefined | null, defaultWhenEmpty: boolean): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return defaultWhenEmpty;
  const lower = trimmed.toLowerCase();
  if ((ENV_BOOL_ON_ALIASES as readonly string[]).includes(lower)) return true;
  if ((ENV_BOOL_OFF_ALIASES as readonly string[]).includes(lower)) return false;
  return defaultWhenEmpty;
}

export function readProcessEnvBoolean(
  env: NodeJS.ProcessEnv,
  name: string,
  options: ParseEnvBooleanOptions,
): boolean {
  return parseEnvBoolean(env[name], options);
}