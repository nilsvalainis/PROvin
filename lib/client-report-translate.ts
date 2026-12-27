import "server-only";

import { adminGenerateJsonText } from "@/lib/admin-ai-dispatch";
import type { AiAdminModelTier } from "@/lib/ai-admin-model-tier";
import type { TranslatableFieldMap } from "@/lib/client-report-translatable-fields";
import type { ClientReportTargetLang } from "@/lib/client-report-i18n";
import { checkTranslatedPdfTexts } from "@/lib/pdf-translation-fact-check";
import { normalizeEnglishLitreDecimals } from "@/lib/client-report-en-decimal";
import { ODOMETER_TOKEN_PROMPT_RULE, maskOdometerSentences, unmaskOdometerSentences } from "@/lib/odometer-low-reading-i18n";

const REPORT_TRANSLATE_SYSTEM = (langName: string) => `You translate a Latvian vehicle-history report (PROVIN.LV) into ${langName} for the end customer who is buying a used car.

RULES:
- Output JSON only: a flat object with EXACTLY the same keys as the input. Each value is the ${langName} translation of the source value.
- Translate by MEANING and context, never word-for-word. Natural, professional, client-facing tone, as a native ${langName} speaker would write it.
- Values may be full paragraphs OR short labels, table cells, country names, inspection grades and defect lines. Translate each value on its own. Leave no Latvian words in the value.
- German or English workshop lines that are already not Latvian (OEM job names) stay unchanged.
- English output: British English spelling (colour, tyre, aluminium, kerb weight). Dates written in words use day-month-year order ("20 May 2026", never "May 20, 2026"); numeric dates stay DD.MM.YYYY exactly as in the source.
- Decimal separator: English uses a decimal point ("4,0 l" -> "4.0 l"); Russian and German keep the decimal comma. Otherwise:
- NEVER change or convert: numbers, dates, mileage/km values, VIN, license plates, currency amounts (keep € symbol as-is), OEM/error/diagnostic codes.
- NEVER invent facts, dates, figures, or sentences that are not present in the source text.
- Keep brand, company and model names unchanged exactly as written (AutoDNA, CarVertical, CSDD, LTAB, Tesla, Audi, PROVIN, etc.).
- Do not use an em dash (—) or en dash (–) anywhere. If the source used a hyphen "-", keep a plain hyphen.
- No markdown formatting (no **, no #, no bullet dashes).
- If an input value is an empty string, return it as an empty string.
- Preserve paragraph breaks (\\n) from the source.
- Do not add a translator's note, disclaimer, or any text about the translation itself.

TERMINOLOGY (write as a native-speaking used-car inspection professional, not a dictionary):
- nobraukums / odometra rādījums: English "mileage" / "odometer reading"; Russian "пробег" / "показания одометра".
- nobraukuma vēsture: "odometer history" / "история пробега". Odometra korekcija / atgriezts nobraukums: "odometer rollback" / "скрученный пробег".
- servisa vēsture / apkopes: "service history" / "servicing"; Russian "сервисная история" / "техническое обслуживание (ТО)".
- tehniskā apskate (CSDD TA): "technical inspection" / "техосмотр".
- negadījums: "accident" (insurance context: "claim"); Russian "ДТП" (insurance context: "страховой случай").
- bojāeja / pilnīga bojāeja / totāls: "total loss"; Russian "полная гибель (тотал)".
- OCTA: "MTPL insurance" / "ОСАГО". KASKO: "comprehensive insurance (KASKO)" / "КАСКО".
- īpašnieku skaits: "number of owners" / "количество владельцев". sludinājums: "listing" / "объявление".
- klātienes apskate: "in-person inspection" / "осмотр на месте". krāsas biezuma mērītājs: "paint thickness gauge" / "толщиномер".
- veiktas atsaukuma kampaņas: "completed recall campaigns" / "выполненные отзывные кампании". Translate recall facts exactly as recorded in the source; never add wording that PROVIN actively checks for open or outstanding recalls.`;

export type ClientReportTranslateResult = {
  texts: TranslatableFieldMap;
  /** 22.12: lauki, kuros skaitļi / datumi nesakrīt ar LV arī pēc viena atkārtojuma (brīdina panelis «PDF teksti»). */
  mismatchKeys: string[];
  /** Atslēgas, kuras modelis izlaida vai atgrieza tukšas, lai gan avotā bija saturs — fallback uz LV notiek izsaucēja pusē. */
  missingKeys: string[];
};

function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/** Tulko visus pasūtījuma brīvā teksta laukus vienā AI izsaukumā. Tukšs input = tukšs output, bez AI izsaukuma. */
export async function translateClientReportTexts(
  texts: TranslatableFieldMap,
  lang: ClientReportTargetLang,
  modelTier: AiAdminModelTier = "gemini-flash",
): Promise<ClientReportTranslateResult> {
  const entries = Object.entries(texts).filter(([, v]) => v.trim().length > 0);
  if (entries.length === 0) return { texts: {}, missingKeys: [], mismatchKeys: [] };

  const source = Object.fromEntries(entries);
  const first = await translateOnce(source, lang, modelTier);

  // Skaitļu / datumu nesakritība -> viens atkārtojums TIKAI šiem laukiem; paņem to variantu, kurā kļūdu mazāk.
  const mismatched = Object.keys(first.texts).filter((k) => mismatchCount(k, source, first.texts, lang) > 0);
  if (mismatched.length > 0) {
    try {
      const retry = await translateOnce(Object.fromEntries(mismatched.map((k) => [k, source[k]!])), lang, modelTier, RETRY_NOTE);
      for (const k of mismatched) {
        if (retry.texts[k] && mismatchCount(k, source, retry.texts, lang) < mismatchCount(k, source, first.texts, lang)) {
          first.texts[k] = retry.texts[k]!;
        }
      }
    } catch (e) {
      console.warn("[client-report-translate] atkārtojums neizdevās", e instanceof Error ? e.message.slice(0, 120) : "error");
    }
  }
  return { ...first, mismatchKeys: mismatched.filter((k) => mismatchCount(k, source, first.texts, lang) > 0) };
}

const RETRY_NOTE =
  "Your previous translation of these values changed, dropped or added a number or a date. Copy every number, mileage, amount and date from the source exactly, as digits.\n\n";

/** Cik skaitļu / datumu / skaitu nesakritību laukam ir (tā pati pārbaude, ko pēc tam rāda adminā). */
function mismatchCount(key: string, source: TranslatableFieldMap, texts: TranslatableFieldMap, lang: ClientReportTargetLang): number {
  return checkTranslatedPdfTexts({ lv: { [key]: source[key] ?? "" }, translated: { [key]: texts[key] ?? "" }, lang }).length;
}

async function translateOnce(
  source: TranslatableFieldMap,
  lang: ClientReportTargetLang,
  modelTier: AiAdminModelTier,
  note = "",
  opts: { mask?: boolean } = {},
): Promise<{ texts: TranslatableFieldMap; missingKeys: string[] }> {
  // 25.12: koda odometra teikumus tulko kods (viena formula visās valodās), modelim tos aizstāj zīme.
  const masks = Object.fromEntries(
    Object.entries(source).map(([k, v]) => [k, opts.mask === false ? { text: v, sentences: [] } : maskOdometerSentences(v, lang)]),
  );
  const masked = Object.fromEntries(Object.entries(masks).map(([k, m]) => [k, m.text]));
  const hasTokens = Object.values(masks).some((m) => m.sentences.length > 0);
  const langName = lang === "en" ? "English" : lang === "de" ? "German" : "Russian";
  const raw = await adminGenerateJsonText({
    modelTier,
    systemInstruction: REPORT_TRANSLATE_SYSTEM(langName) + (hasTokens ? `\n${ODOMETER_TOKEN_PROMPT_RULE}` : ""),
    userPrompt: `${note}Translate the values of this JSON object. Return JSON with identical keys.\n\n${JSON.stringify(masked, null, 2)}`,
    temperature: 0.2,
  });

  const parsed = safeJsonParse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("ai_invalid_json");
  }

  const record = parsed as Record<string, unknown>;
  const out: TranslatableFieldMap = {};
  const missingKeys: string[] = [];
  const lostToken: string[] = [];
  for (const key of Object.keys(source)) {
    const v = record[key];
    if (typeof v === "string" && v.trim()) {
      const restored = unmaskOdometerSentences(lang === "en" ? normalizeEnglishLitreDecimals(v) : v, masks[key]!.sentences);
      if (restored == null) lostToken.push(key);
      else out[key] = restored;
    } else {
      missingKeys.push(key);
    }
  }
  // Modelis zīmi pazaudēja vai dublēja - šos laukus vienreiz tulko parasti, lai teikums nepazustu.
  if (lostToken.length > 0) {
    const plain = await translateOnce(Object.fromEntries(lostToken.map((k) => [k, source[k]!])), lang, modelTier, note, { mask: false });
    Object.assign(out, plain.texts);
    missingKeys.push(...plain.missingKeys);
  }
  return { texts: out, missingKeys };
}
