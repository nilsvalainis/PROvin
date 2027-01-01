/**
 * Avotu komentāri pēc AI: trīs kļūdas, ko Nils / galvenais 23.12.2026 laboja ar roku (BMW 530d, 540i, Golf).
 *
 * 1) CSDD: dūmainība no citas apskates; ievades kļūda nosaukta par korekciju;
 * 2) carVertical: remonta izmaksu aplēse nosaukta par «zaudējumu atlīdzību» (atlīdzība ir tikai OCTA / LTAB);
 * 4) sīks nobraukuma kritums (līdz 1 000 km) nosaukts par korekciju - jebkurā avotā;
 * 3) dīleris: «pēdējais servisa ieraksts 03.12.2025», kaut dīlera nobraukuma tabulā ir vēlāki ieraksti.
 *
 * `keep` - ar roku rakstīts teksts: tā teikumus kods nemaina. Tīrs fails.
 */
import { stripRecallText } from "@/lib/recall-text-law";
import { stripSmallDropCorrectionClaims, type SmallOdometerDrop } from "@/lib/odometer-small-drop";
import { collectUnifiedMileageRows, findSmallOdometerDropsInRows, type UnifiedMileageSourcePayload } from "@/lib/unified-mileage";
import { mergeSourceBlocksWithDefaults, toPdfManualVendorBlocks, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import { stripMisdatedSmoke } from "@/lib/csdd-inspection-emissions";
import { damageAmountFacts, type DamageAmountFact } from "@/lib/damage-severity";
import { splitIntoSentences } from "@/lib/lv-sentences";

function mapSentences(text: string, fix: (s: string) => string, keep: string): string {
  return text
    .split("\n")
    .map((line) =>
      splitIntoSentences(line)
        .map((s) => (keep && keep.includes(s.trim()) ? s : fix(s)))
        .join(""),
    )
    .join("\n");
}

/** «zaudējumu atlīdzības ierakstus», «atlīdzības gadījumi / prasījumi» - tikai, ja apdrošināšanas atlīdzību datos nav. */
const COMPENSATION_RECORD_RE = /(?:zaudējumu\s+)?atlīdzības\s+(?=(?:ierakst|gadījum|prasījum|notikum)\p{L}*)/giu;

export function fixRepairEstimateWording(text: string, kinds: readonly DamageAmountFact[], keep = ""): string {
  if (!kinds.some((k) => k.kind === "repair") || kinds.some((k) => k.kind === "insurance")) return text;
  return mapSentences(text, (s) => s.replace(COMPENSATION_RECORD_RE, "bojājumu "), keep);
}

/** Jaunākais datums dīlera nobraukuma tabulā un darbu sarakstā. */
export type DealerLatestRecord = { works: string; any: string; anyKm: string };

export function dealerLatestRecord(sourceBlocks: WorkspaceSourceBlocks): DealerLatestRecord {
  const ar = mergeSourceBlocksWithDefaults(sourceBlocks).auto_records;
  const latest = (rows: readonly { date: string; odometer: string }[]) =>
    rows.reduce<{ t: number; date: string; km: string }>(
      (m, r) => {
        const t = parseDotOrIsoDateToMs(r.date ?? "");
        return t > m.t ? { t, date: r.date.trim(), km: (r.odometer ?? "").replace(/\D/g, "") } : m;
      },
      { t: 0, date: "", km: "" },
    );
  const works = latest(ar.serviceWorks ?? []);
  const history = latest(ar.serviceHistory ?? []);
  const any = history.t > works.t ? history : works;
  return { works: works.date, any: any.date, anyKm: any.km };
}

const LAST_RECORD_RE =
  /Pēdējais\s+(?:oficiālā\s+)?(?:servisa|dīlera)\s+(?:servisa\s+)?ieraksts(?:\s+(?:ir\s+)?(?:fiksēts|veikts|datēts|reģistrēts))?/u;

export function fixLastDealerRecordWording(text: string, { works, any }: DealerLatestRecord, keep = ""): string {
  const tAny = parseDotOrIsoDateToMs(any);
  if (!works || !(tAny > parseDotOrIsoDateToMs(works))) return text;
  return mapSentences(
    text,
    (s) => {
      if (!LAST_RECORD_RE.test(s)) return s;
      const dates = (s.match(/\d{2}\.\d{2}\.\d{4}/g) ?? []).map((d) => parseDotOrIsoDateToMs(d));
      return dates.length > 0 && dates.every((t) => t < tAny) ? s.replace(LAST_RECORD_RE, "Pēdējā apkope ar norādītiem darbiem fiksēta") : s;
    },
    keep,
  );
}

export function applySourceCommentFactGuards(
  text: string,
  input: { blockKey: string; sourceBlocks: WorkspaceSourceBlocks; keep?: string | null },
): string {
  if (!text?.trim()) return text;
  const keep = input.keep ?? "";
  const fixed = fixByBlock(stripSmallDropCorrectionClaims(text, smallDropsOf(input.sourceBlocks), keep), input, keep);
  // 01.01.2027 (Nils): ražotāja atsaukumi tikai dīlera datos; citur paliek veikts servisa darbs ar datumu / km.
  return input.blockKey === "auto_records" || input.blockKey === "oneauto" ? fixed : stripRecallText(fixed, "third_party", keep);
}

function smallDropsOf(sourceBlocks: WorkspaceSourceBlocks): SmallOdometerDrop[] {
  return findSmallOdometerDropsInRows(collectUnifiedMileageRows(mileagePayloadFromBlocks(sourceBlocks)));
}

function mileagePayloadFromBlocks(sourceBlocks: WorkspaceSourceBlocks): UnifiedMileageSourcePayload {
  const b = mergeSourceBlocksWithDefaults(sourceBlocks);
  return {
    csddForm: b.csdd,
    autoRecordsBlock: b.auto_records,
    oneautoBlock: b.oneauto,
    ccVinBlock: b.cc_vin,
    asvBlock: b.asv,
    manualVendorBlocks: toPdfManualVendorBlocks(b),
    citiAvotiBlock: b.citi_avoti,
    tirgusForm: b.tirgus,
  };
}

function fixByBlock(text: string, input: { blockKey: string; sourceBlocks: WorkspaceSourceBlocks }, keep: string): string {
  if (input.blockKey === "csdd") return stripMisdatedSmoke(text, mergeSourceBlocksWithDefaults(input.sourceBlocks).csdd, keep);
  if (input.blockKey === "auto_records" || input.blockKey === "oneauto") return fixLastDealerRecordWording(text, dealerLatestRecord(input.sourceBlocks), keep);
  if (input.blockKey === "carvertical") return fixRepairEstimateWording(text, damageAmountFacts(input.sourceBlocks), keep);
  return text;
}
