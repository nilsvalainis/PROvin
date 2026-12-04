/**
 * Serverless „pazaudēta darba” audits (Vercel / Next.js).
 * Šeit ir tikai dokumentēta tehniskā parāda saraksts - labojumi nākamajos PR.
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
  /** Ja nav, statiskais tests negaida fragmentu failā (tikai dokumentācija). */
  anchor?: string;
};

export const LOST_WORK_KNOWN_DEBT: LostWorkDebtItem[] = [
  {
    id: "stripe-meta-purchase-void",
    priority: "P1",
    file: "app/api/webhooks/stripe/route.ts",
    symbol: "fulfillPaidCheckoutSession",
    lost: "Meta Purchase CAPI notikums pēc apmaksas (nav await un nav after).",
    fix: "after(() => notifyMetaPurchaseFromStripeSession(session)) vai await pirms completeStripeEvent.",
    anchor: "void notifyMetaPurchaseFromStripeSession(session)",
  },
  {
    id: "stripe-consultation-seed-void",
    priority: "P1",
    file: "app/api/webhooks/stripe/route.ts",
    symbol: "startPaidOrderDownstream",
    lost: "PROVIN Select konsultācijas melnraksta sēkla var nepabeigties pirms instances apstāšanās.",
    fix: "after(async () => ensureConsultationDraftSeed(...)) kā pārējai ielasei.",
    anchor: "void ensureConsultationDraftSeed(session.id)",
  },
  {
    id: "copilot-chat-persist-void",
    priority: "P1",
    file: "app/api/admin/copilot/route.ts",
    symbol: "POST / PUT handlers",
    lost: "Copilot sarunas vēsture uz servera (appendCopilotChatMessages) - atbilde aiziet pirms Blob rakstīšanas.",
    fix: "await appendCopilotChatMessages(...) vai after() ar .catch žurnalēšanu.",
    anchor: "void appendCopilotChatMessages(",
  },
  {
    id: "admin-orders-paid-index-void",
    priority: "P1",
    file: "lib/admin-orders.ts",
    symbol: "getCheckoutSessionDetailFromStripe",
    lost: "Apmaksāta pasūtījuma indeksa ensurePaidIndexHasSession var nenotikt (lasīšanas ceļš).",
    fix: "await vai after(); Stripe webhook jau upsert - šeit vajag tādu pašu garantiju.",
    anchor: "void ensurePaidIndexHasSession(session)",
  },
  {
    id: "ecsdd-pdf-inbox-push-floating",
    priority: "P1",
    file: "app/api/ecsdd/pdf-inbox/route.ts",
    symbol: "POST",
    lost: "Admin push „CSDD PDF bez pasūtījuma” - Promise.then bez await/after pirms 200 atbildes.",
    fix: "await sendAdminPush(...) vai after(() => ...).catch(...).",
    anchor: "sendAdminPush({",
  },
  {
    id: "stripe-paid-index-upsert-warn",
    priority: "P1",
    file: "app/api/webhooks/stripe/route.ts",
    symbol: "fulfillPaidCheckoutSession",
    lost: "Ja upsertPaidCheckoutSessionFromStripe krīt, fulfillment turpinās (admin saraksts / nav vienota atomitāte).",
    fix: "Atkārtot ar Stripe webhook vai failēt fulfillment; šobrīd tikai console.warn.",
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
    id: "checkout-meta-initiate-void",
    priority: "P2",
    file: "app/api/checkout/route.ts",
    symbol: "POST",
    lost: "Meta InitiateCheckout (CAPI) pēc Checkout sesijas izveides - void bez after.",
    fix: "after(() => notifyMetaInitiateCheckout(...)) vai await, ja jāgarantē pirms atbildes.",
    anchor: "void notifyMetaInitiateCheckout({ req, eventId, value, email, phone })",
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
    id: "dealer-send-pdf-dropbox-after-only",
    priority: "P2",
    file: "app/api/admin/dealer-data/send-pdf/route.ts",
    symbol: "POST",
    lost: "E-pasts ir await, bet saveOrderDocumentToDropboxSafe tikai after() - ja after nepaspēj, PDF nav mapē.",
    fix: "Pārbaudīt after kļūdas žurnālu; cron/admin „sync Dropbox” jau eksistē daļēji citur.",
    anchor: "after(() => saveOrderDocumentToDropboxSafe(sessionId, filename",
  },
  {
    id: "vin-scan-monitor-after-fallback",
    priority: "P2",
    file: "lib/vin-scan/monitor-store.ts",
    symbol: "trackVinScanBrowserImport",
    lost: "Ja after() nav pieejams, recordVinScanBrowserUsage iet uz void (reti, bet iespējams).",
    fix: "await recordVinScanBrowserUsage vai vienots after fallback ar žurnālu.",
    anchor: "void recordVinScanBrowserUsage(event)",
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