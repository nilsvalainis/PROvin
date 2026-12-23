/**
 * Mācīšanās no Nila labojumiem (tīrs fails, bez AI): AI melnraksts pret tekstu, kas aizgāja klientam.
 *
 * Kandidāts ir VIENS teikums par agregāta mezglu, kas der arī citam auto ar to pašu agregātu. Teikumi par konkrēto auto
 * (datumi, km, «fiksēts», pārdevējs), klienta dati un viss, ko jau saka kods, izkrīt. Neviens kandidāts AI nenonāk bez
 * apstiprinājuma.
 */
import { codeProtectedSentencesIn } from "@/lib/code-protected-sentences";
import { newKnowledgeItemId, type KnowledgeItem, type KnowledgeOrigin } from "@/lib/admin-audit-knowledge-items-types";
import { claimKey, claimSimilarity } from "@/lib/training-claim-similarity";
import {
  TRAINING_CLAIM_MAX,
  trainingCodeConflict,
  trainingPrivacyIssue,
  trainingRestatesCode,
  type TrainingVehicle,
} from "@/lib/training-guards";
import { splitSentences } from "@/lib/unit-facts/check";

/** Lauki, kuros ir agregātu zināšanas (pārējie ir par konkrēto auto). */
export const TRAINING_FIELDS = ["technical_risks", "inspection"] as const;

export const TRAINING_MAX_PER_ORDER = 3;
const TRAINING_MAX_REMOVED = 2;

const NODE_RE =
  /ķēd|siksn|kārb|turb|(?<!\p{L})EGR|(?<!\p{L})DPF|mehatron|injektor|sprausl|iesmidzin|hidrotransform|sūkn|termostat|sadal|piekar|adblue|diferenci|haldex|divmas|spararat|reduktor|sajūg|dzesē|šāl|klaņ|gultn|gultņ|virzuļ|vārst|svec|aktuator|kompresor|amortizator|akumulator|baterij|ģenerator|starter|kolektor/iu;

/** Teikums par konkrēto auto vai cilvēku, nevis par agregātu. */
const THIS_CAR_RE =
  /(?<!\d)(?:19|20)\d{2}(?!\d)|\d\s*(?:km|tūkst)(?!\p{L})|\d{1,2}[./]\d{1,2}[./]\d{2,4}|(?<!\p{L})(?:šim|šis|šai|šī|šā|šajā|konkrēt\p{L}+)\s+(?:auto|automašīn|transportlīdzek|eksemplār)|(?<!\p{L})(?:pārdevēj|īpašniek|klient|sludinājum|fiksēt|konstatēt|reģistrēt|ierakst|dīler|csdd|autodna|carvertical|carfax|protokol|aplīm|plēv)/iu;

export type TrainingSkipReason = "garums" | "nav mezgla" | "par šo auto" | "privāts" | "kodā" | null;

export function trainingSentenceSkip(sentence: string, v: TrainingVehicle, identifiers: readonly string[]): TrainingSkipReason {
  const s = sentence.trim();
  if (s.length < 40 || s.length > TRAINING_CLAIM_MAX) return "garums";
  if (!NODE_RE.test(s)) return "nav mezgla";
  if (trainingPrivacyIssue(s, identifiers)) return "privāts";
  if (THIS_CAR_RE.test(s)) return "par šo auto";
  if (codeProtectedSentencesIn(s).length > 0 || trainingCodeConflict(s, v) || trainingRestatesCode(s, v)) return "kodā";
  return null;
}

const clean = (s: string) =>
  s
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/u, "")
    .replace(/\s+/g, " ")
    .trim();

const sentencesOf = (text: string) => splitSentences(text).map(clean).filter(Boolean);

export type FieldChange = { origin: Extract<KnowledgeOrigin, "correction" | "removed">; claim: string; before?: string };

/** Teikumi, ko cilvēks mainīja, pierakstīja vai izdzēsa. Tikai locījuma / pieturzīmju labojums nav zināšana. */
export function diffAiAndFinal(ai: string, final: string): FieldChange[] {
  const a = sentencesOf(ai);
  const f = sentencesOf(final);
  if (a.length === 0 || f.length === 0) return [];
  const aKeys = new Set(a.map(claimKey));
  const fKeys = new Set(f.map(claimKey));
  const gone = a.filter((s) => !fKeys.has(claimKey(s)));
  const out: FieldChange[] = [];
  for (const s of f) {
    if (aKeys.has(claimKey(s))) continue;
    let best = -1;
    let score = 0;
    gone.forEach((g, i) => {
      const sim = claimSimilarity(g, s);
      if (sim > score) {
        score = sim;
        best = i;
      }
    });
    if (score >= 0.25) {
      const [before] = gone.splice(best, 1);
      if (score < 1) out.push({ origin: "correction", claim: s, before });
    } else {
      out.push({ origin: "correction", claim: s });
    }
  }
  // Ja pazudusi lielākā daļa teksta, lauks ir pārrakstīts - dzēstais neko nenozīmē.
  if (gone.length <= a.length / 2) for (const g of gone) out.push({ origin: "removed", claim: g });
  return out;
}

export type TrainingSourceInput = {
  sessionId: string;
  vehicle: TrainingVehicle;
  /** Klienta vārds, numurzīme, VIN u.c. (`trainingIdentifiers`). */
  identifiers: readonly string[];
  /** Pēdējais AI teksts pa laukiem (tukšs - nav saglabāts). */
  drafts: Readonly<Record<string, string | undefined>>;
  /** Teksts, kas aizgāja klientam. */
  finals: Readonly<Record<string, string | undefined>>;
  now?: string;
};

export function candidatesFromSentReport(input: TrainingSourceInput): KnowledgeItem[] {
  const { vehicle, identifiers } = input;
  if (!vehicle.aggregate || vehicle.aggregate === "UNKNOWN") return [];
  const ok = (s: string) => trainingSentenceSkip(s, vehicle, identifiers) === null;
  const seen = new Set<string>();
  const kept: Array<{ origin: KnowledgeOrigin; claim: string; before?: string }> = [];
  let removed = 0;
  for (const field of TRAINING_FIELDS) {
    const final = input.finals[field]?.trim() ?? "";
    if (!final) continue;
    const draft = input.drafts[field]?.trim() ?? "";
    const changes: Array<{ origin: KnowledgeOrigin; claim: string; before?: string }> = draft
      ? diffAiAndFinal(draft, final)
      : field === "technical_risks"
        ? sentencesOf(final).map((claim) => ({ origin: "report" as const, claim }))
        : [];
    for (const c of changes) {
      const key = claimKey(c.claim);
      if (seen.has(key) || !ok(c.claim)) continue;
      if (c.origin === "removed" && ++removed > TRAINING_MAX_REMOVED) continue;
      seen.add(key);
      kept.push(c);
    }
  }
  // Labojumi vispirms, dzēstie pēc tiem.
  kept.sort((x, y) => Number(x.origin === "removed") - Number(y.origin === "removed"));
  const now = input.now ?? new Date().toISOString();
  return kept.slice(0, TRAINING_MAX_PER_ORDER).map((c) => ({
    id: newKnowledgeItemId(),
    aggregate: vehicle.aggregate,
    claim: c.claim,
    origin: c.origin,
    // AI vecais teikums var būt par konkrēto auto - rāda tikai, ja tajā nav klienta datu.
    ...(c.before && !trainingPrivacyIssue(c.before, identifiers) ? { before: c.before.slice(0, 500) } : {}),
    status: "candidate" as const,
    sources: [{ type: "report" as const, ref: input.sessionId }],
    fromOrders: [input.sessionId],
    seenCount: 1,
    createdAt: now,
    updatedAt: now,
    history: [{ at: now, action: "create" as const, claim: c.claim }],
  }));
}
