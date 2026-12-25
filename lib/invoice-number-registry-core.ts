import { formatPrvInvoiceNumber, parsePrvInvoiceNumber } from "@/lib/invoice-number-format";

/**
 * Rēķinu numuru reģistrs (tikai PRV sērija): numurs -> pasūtījums.
 * Viens pasūtījums = viens numurs; viens numurs = viens pasūtījums. Vairāki īpašnieki iespējami tikai
 * vēsturiskiem gadījumiem, kas reģistrā ierakstīti pirmajā aizpildē.
 */
export type InvoiceNumberRegistry = {
  v: 1;
  /** `null` = vēsturiskie numuri vēl nav ielasīti. */
  seededAt: string | null;
  numbers: Record<string, string[]>;
  /** Vēsturiskie caurumi: nevienam nepiešķir un dienas pārbaudē nerāda. */
  reserved: string[];
  /** Vecie apmaksātie pasūtījumi, kam numura sistēmā nav: jaunu nepiešķir. */
  withoutNumber: string[];
};

/**
 * Stripe pasūtījumam numuru piešķir apmaksas brīdī (Stripe kļūdu atkārto līdz 3 dienām). Vecākam bez numura
 * lejupielāde vai admina poga jaunu nepiešķir - klientam jau var būt rēķins ar citu numuru.
 */
export const INVOICE_NUMBER_GRACE_SEC = 4 * 24 * 60 * 60;

export type InvoiceNumberRefusal = "known_without_number" | "too_old" | "counter_missing";

/** Numura nav, un to nedrīkst klusi izdomāt no jauna. */
export class InvoiceNumberRefusedError extends Error {
  constructor(readonly reason: InvoiceNumberRefusal) {
    super(`invoice_number_refused:${reason}`);
    this.name = "InvoiceNumberRefusedError";
  }
}

export function emptyInvoiceRegistry(): InvoiceNumberRegistry {
  return { v: 1, seededAt: null, numbers: {}, reserved: [], withoutNumber: [] };
}

const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/** `null` = reģistra vēl nav. Nepazīstama forma tiek mesta, nevis uzskatīta par tukšu. */
export function parseInvoiceRegistry(raw: unknown | null): InvoiceNumberRegistry {
  if (raw === null) return emptyInvoiceRegistry();
  const o = raw as Partial<InvoiceNumberRegistry>;
  const numbers = o.numbers;
  if (
    o.v !== 1 ||
    !numbers ||
    typeof numbers !== "object" ||
    Array.isArray(numbers) ||
    !Object.values(numbers).every((x) => isStringArray(x) && x.length > 0) ||
    !isStringArray(o.reserved) ||
    !isStringArray(o.withoutNumber) ||
    !(o.seededAt === null || typeof o.seededAt === "string")
  ) {
    throw new Error("invoice_registry_shape");
  }
  return { v: 1, seededAt: o.seededAt, numbers, reserved: o.reserved, withoutNumber: o.withoutNumber };
}

export function invoiceNumberOfOrder(reg: InvoiceNumberRegistry, sessionId: string): string | null {
  for (const [number, owners] of Object.entries(reg.numbers)) if (owners.includes(sessionId)) return number;
  return null;
}

function maxSeq(numbers: Iterable<string>, year: number): number {
  let max = 0;
  for (const n of numbers) {
    const p = parsePrvInvoiceNumber(n);
    if (p?.year === year && p.seq > max) max = p.seq;
  }
  return max;
}

export type ClaimInput = {
  sessionId: string;
  year: number;
  createdUnix: number;
  nowUnix: number;
  /** `null` = skaitītāja faila nav. */
  counter: number | null;
  /** Piešķir apmaksas apstrāde (webhook), nevis lejupielāde. */
  fromPayment: boolean;
  /** Produkcijā tukša krātuve nav «sākam no 1», bet pazuduši dati. */
  requireCounter: boolean;
};

export type ClaimDecision = { number: string; seq: number; next: InvoiceNumberRegistry | null };

/** Tīra izvēle vienam CAS mēģinājumam. Atteikums tiek mests. */
export function claimInRegistry(reg: InvoiceNumberRegistry, input: ClaimInput): ClaimDecision {
  const own = invoiceNumberOfOrder(reg, input.sessionId);
  if (own) return { number: own, seq: parsePrvInvoiceNumber(own)?.seq ?? 0, next: null };
  if (reg.withoutNumber.includes(input.sessionId)) throw new InvoiceNumberRefusedError("known_without_number");
  const old = input.nowUnix - input.createdUnix > INVOICE_NUMBER_GRACE_SEC;
  if (old && !input.fromPayment && input.sessionId.startsWith("cs_")) throw new InvoiceNumberRefusedError("too_old");
  if (input.requireCounter && input.counter === null && Object.keys(reg.numbers).length === 0) {
    throw new InvoiceNumberRefusedError("counter_missing");
  }
  const seq = Math.max(input.counter ?? 0, maxSeq([...Object.keys(reg.numbers), ...reg.reserved], input.year)) + 1;
  const number = formatPrvInvoiceNumber(input.year, seq);
  return { number, seq, next: { ...reg, numbers: { ...reg.numbers, [number]: [input.sessionId] } } };
}

/** Numuri no 1 līdz gada lielākajam, kuru `numbers` nav. */
export function missingInvoiceNumbers(numbers: Iterable<string>): string[] {
  const byYear = new Map<number, Set<number>>();
  for (const n of numbers) {
    const p = parsePrvInvoiceNumber(n);
    if (p) byYear.set(p.year, (byYear.get(p.year) ?? new Set()).add(p.seq));
  }
  const out: string[] = [];
  for (const [year, seqs] of [...byYear].sort((a, b) => a[0] - b[0])) {
    for (let i = 1; i < Math.max(...seqs); i++) if (!seqs.has(i)) out.push(formatPrvInvoiceNumber(year, i));
  }
  return out;
}

export type SeedSnapshot = {
  /** Katrs melnraksts ar PRV numuru. */
  drafts: { sessionId: string; number: string }[];
  /** Apmaksātie PRV sērijas pasūtījumi, kas vecāki par piešķiršanas termiņu. */
  oldPaidIds: string[];
};

export type SeedResult = {
  next: InvoiceNumberRegistry;
  changed: boolean;
  firstRun: boolean;
  /** Numuri ar vairākiem pasūtījumiem. Pirmajā reizē tie kļūst par zināmiem izņēmumiem. */
  duplicates: string[];
  gaps: string[];
  withoutNumber: number;
  /** Atkārtojumā atrasts, bet reģistrā NEpieņemts - jāizskata cilvēkam. */
  conflicts: string[];
};

/**
 * Vēsturisko numuru ielasīšana. Neko nepārnumurē un melnrakstus neskar. Atkārtota palaišana jaunus dublikātus,
 * caurumus vai pasūtījumus bez numura klusi par «zināmiem» nepadara - tikai ziņo.
 */
export function mergeInvoiceRegistrySeed(reg: InvoiceNumberRegistry, snap: SeedSnapshot, nowIso: string): SeedResult {
  const firstRun = !reg.seededAt;
  const numbers = Object.fromEntries(Object.entries(reg.numbers).map(([n, o]) => [n, [...o]]));
  const byNumber = new Map<string, string[]>();
  for (const d of snap.drafts) byNumber.set(d.number, [...(byNumber.get(d.number) ?? []), d.sessionId]);

  const conflicts: string[] = [];
  for (const [number, ids] of byNumber) {
    const owners = numbers[number] ?? [];
    const added = [...new Set(ids)].filter((id) => !owners.includes(id));
    if (added.length === 0) continue;
    if (!firstRun && owners.length + added.length > 1) conflicts.push(number);
    else numbers[number] = [...owners, ...added];
  }

  const allGaps = missingInvoiceNumbers(Object.keys(numbers));
  const owned = new Set(Object.values(numbers).flat());
  const reserved = firstRun ? allGaps : reg.reserved.filter((n) => !numbers[n]);
  const withoutNumber = firstRun
    ? [...new Set([...reg.withoutNumber, ...snap.oldPaidIds])].filter((id) => !owned.has(id)).sort()
    : reg.withoutNumber;
  const next: InvoiceNumberRegistry = { v: 1, seededAt: reg.seededAt ?? nowIso, numbers, reserved, withoutNumber };
  return {
    next,
    changed: JSON.stringify(next) !== JSON.stringify(reg),
    firstRun,
    duplicates: Object.keys(numbers).filter((n) => numbers[n]!.length > 1).sort(),
    gaps: allGaps,
    withoutNumber: withoutNumber.length,
    conflicts: conflicts.sort(),
  };
}

export type InvoiceNumberIssues = { duplicates: string[]; gaps: string[]; paidWithoutNumber: string[] };

/** Dienas pārbaude: tikai tas, kas reģistrā nav atzīmēts kā zināms. */
export function findInvoiceNumberIssues(input: {
  registry: InvoiceNumberRegistry;
  /** Numuri melnrakstu indeksā. */
  indexed: { sessionId: string; number: string }[];
  /** Apmaksātie PRV sērijas pasūtījumi, kuriem numuram jau jābūt. */
  paidIds: string[];
}): InvoiceNumberIssues {
  const { registry, indexed } = input;
  const extra = new Map<string, Set<string>>();
  for (const { sessionId, number } of indexed) {
    if (!parsePrvInvoiceNumber(number) || registry.numbers[number]?.includes(sessionId)) continue;
    extra.set(number, (extra.get(number) ?? new Set()).add(sessionId));
  }
  const reserved = new Set(registry.reserved);
  const numbered = new Set([...Object.values(registry.numbers).flat(), ...indexed.map((x) => x.sessionId)]);
  const known = new Set(registry.withoutNumber);
  return {
    duplicates: [...extra].filter(([n, ids]) => ids.size + (registry.numbers[n]?.length ?? 0) > 1).map(([n]) => n).sort(),
    gaps: missingInvoiceNumbers([...Object.keys(registry.numbers), ...extra.keys()]).filter((n) => !reserved.has(n)),
    paidWithoutNumber: input.paidIds.filter((id) => !numbered.has(id) && !known.has(id)),
  };
}
