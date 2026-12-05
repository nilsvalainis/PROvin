/**
 * Serverless „pazaudēta darba” audits (Vercel / Next.js).
 * Atjaunini `LOST_WORK_KNOWN_DEBT_COUNT` un `docs/pazaudeta-darba-audits.md`, mainot sarakstu.
 */

export type LostWorkDebtPriority = "P1" | "P2";

export type LostWorkDebtItem = {
  id: string;
  priority: LostWorkDebtPriority;
  /** Ceļš no repozitorija saknes */
  file: string;
  /** Funkcija vai maršruta handlers */
  symbol: string;
  /** Īss apraksts: kas var pazust pēc atbildes */
  lost: string;
  /** Ieteicamais virziens (await / after / kompensācija) */
  fix: string;
  /**
   * Unikāls fragments avotā; statiskais tests pārbauda, ka parāds vēl ir reģistrēts.
   * Noņem, kad labots, un izdzēs ierakstu no masīva.
   */
  anchor?: string;
};

export const LOST_WORK_KNOWN_DEBT: LostWorkDebtItem[] = [
  {
    id: "stripe-paid-index-upsert-continue",
    priority: "P1",
    file: "app/api/webhooks/stripe/route.ts",
    symbol: "fulfillPaidCheckoutSession",
    lost: "Pēc retry paid index upsert joprojām turpinās fulfillment (admin saraksts var kavēties).",
    fix: "lēmums Claude: vai apturēt fulfillment, ja indekss nav uzticams.",
    anchor: "paid index upsert failed",
  },
  {
    id: "stripe-link-consume-warn",
    priority: "P2",
    file: "app/api/webhooks/stripe/route.ts",
    symbol: "fulfillPaidCheckoutSession",
    lost: "Business / client link consume kļūda netraucē pārējo fulfillment (daļējs stāvoklis).",
    fix: "Idempotents consume + atkārtots webhook vai atsevišķs after solis ar retry.",
    anchor: "client link consume failed",
  },
  {
    id: "auto-source-outcomes-void",
    priority: "P2",
    file: "lib/ltab-auto.ts",
    symbol: "LTAB auto plūsma",
    lost: "recordSourceOutcomes veselības statistika (void + catch) - nav kritiska biznesa darba, bet pazūd metrikas.",
    fix: "after() vai await pirms atgriešanās no fona soļa.",
    anchor: 'void recordSourceOutcomes([{ id: "ltab_auto"',
  },
  {
    id: "no-unhandled-rejection-handler",
    priority: "P2",
    file: "(globāli)",
    symbol: "process",
    lost: "Globāla unhandledRejection / uncaughtException apstrāde repozitorijā nav - klusi brīvi nesaglabātie reject.",
    fix: "instrumentation.ts ar process.on + strukturēts žurnāls (bez PII).",
  },
];

export const LOST_WORK_KNOWN_DEBT_COUNT = LOST_WORK_KNOWN_DEBT.length;