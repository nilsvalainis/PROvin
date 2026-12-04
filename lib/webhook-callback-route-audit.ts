/** Statiskie signāli maršruta avota drošībai (tikai teksta analīze). */

export type RouteSecuritySignals = {
  hasExplicitVerify: boolean;
  verifyBeforeFirstJsonParse: boolean;
  usesReqTextForBody: boolean;
  usesStripeConstructEvent: boolean;
  usesStripeReqJsonBeforeConstruct: boolean;
  mentionsTimingSafeEqual: boolean;
  mentionsCronSecretGate: boolean;
  mentionsBearerMatches: boolean;
  mentionsDedupeOrIdempotence: boolean;
  failClosedWhenSecretMissing: boolean;
};

function firstIndex(src: string, pattern: RegExp): number {
  const m = pattern.exec(src);
  return m ? m.index : -1;
}

/** Vai `verify*` izsaukums ir pirms pirmā `req.json(` maršrutā. */
export function verifyBeforeJsonParse(routeSource: string): boolean {
  const verifyIdx = firstIndex(
    routeSource,
    /\bverify(?:[A-Za-z]+(?:Token|Secret|Signature|Key)|Token)\s*\(/,
  );
  const jsonIdx = firstIndex(routeSource, /\breq\.json\s*\(/);
  if (jsonIdx < 0) return verifyIdx >= 0;
  if (verifyIdx < 0) return false;
  return verifyIdx < jsonIdx;
}

export function analyzeRouteSecurity(routeSource: string): RouteSecuritySignals {
  const hasExplicitVerify =
    /\bverify[A-Za-z]+(?:Token|Secret|Signature|Key)\s*\(/.test(routeSource) ||
    /\bverifyToken\s*\(/.test(routeSource) ||
    /\bconstructEvent\s*\(/.test(routeSource) ||
    /\bcronSecretGate\s*\(/.test(routeSource) ||
    /\borderAutoIntakeRouteGate\s*\(/.test(routeSource) ||
    /\bauthorize[A-Za-z]+Cron\s*\(/.test(routeSource) ||
    /\bisAuthorized\s*\(/.test(routeSource) ||
    /\bverifyDropboxWebhookSignature\s*\(/.test(routeSource) ||
    /\bgetAdminSession\s*\(/.test(routeSource);

  const usesReqTextForBody = /\breq\.text\s*\(/.test(routeSource);
  const usesStripeConstructEvent = /\bconstructEvent\s*\(/.test(routeSource);
  const jsonBeforeConstruct =
    firstIndex(routeSource, /\breq\.json\s*\(/) >= 0 &&
    firstIndex(routeSource, /\bconstructEvent\s*\(/) >= 0 &&
    firstIndex(routeSource, /\breq\.json\s*\(/) < firstIndex(routeSource, /\bconstructEvent\s*\(/);

  return {
    hasExplicitVerify,
    verifyBeforeFirstJsonParse: verifyBeforeJsonParse(routeSource),
    usesReqTextForBody,
    usesStripeConstructEvent,
    usesStripeReqJsonBeforeConstruct: jsonBeforeConstruct,
    mentionsTimingSafeEqual: /timingSafeEqual/.test(routeSource),
    mentionsCronSecretGate: /cronSecretGate/.test(routeSource),
    mentionsBearerMatches: /bearerMatchesAnySecret/.test(routeSource),
    mentionsDedupeOrIdempotence: /tryBeginStripeEvent|duplicate|idempot|alreadyIssued|already_ran/.test(routeSource),
    failClosedWhenSecretMissing:
      /missing_cron_secret|not_configured|dropbox_not_configured|unauthorized|forbidden|invalid_signature|nav iestatīts/.test(
        routeSource,
      ),
  };
}

export type WebhookSecurityDebt = {
  id: string;
  priority: "P1" | "P2";
  routeFile: string;
  summary: string;
};

/** Reģistrētie zināmi trūkumi (neizlabo audita PR - tikai it.todo + skaits). */
export const WEBHOOK_SECURITY_KNOWN_DEBTS: readonly WebhookSecurityDebt[] = [
  {
    id: "stripe-webhook-signature-error-detail",
    priority: "P2",
    routeFile: "app/api/webhooks/stripe/route.ts",
    summary:
      "Nederīgs Stripe paraksts atgriež 400 ar constructEvent kļūdas tekstu, nevis vispārīgu atteikumu bez detaļām.",
  },
  {
    id: "stripe-webhook-missing-secret-body",
    priority: "P2",
    routeFile: "app/api/webhooks/stripe/route.ts",
    summary: "Trūkst STRIPE_WEBHOOK_SECRET: atbilde 500 ar konfigurācijas ziņu, nevis vienots 503/401 bez detaļām.",
  },
  {
    id: "csp-report-no-auth",
    priority: "P2",
    routeFile: "app/api/csp-report/route.ts",
    summary: "CSP Report-Only ziņojumi bez paraksta; tikai izmēra limits, nav rate limit.",
  },
  {
    id: "vin-dekoders-event-no-shared-secret",
    priority: "P2",
    routeFile: "app/api/vin-dekoders/event/route.ts",
    summary: "Publisks CTA skaitītājs bez kopīga noslēpuma; tikai IP rate limit.",
  },
  {
    id: "operator-order-json-before-verify",
    priority: "P2",
    routeFile: "app/api/operator-order/route.ts",
    summary: "req.json() pirms operator atslēgas pārbaudes - liela ķermenis pirms auth.",
  },
  {
    id: "iriss-marketplace-ttl-cron-timing",
    priority: "P2",
    routeFile: "app/api/cron/iriss-marketplace-ttl/route.ts",
    summary: "Cron Bearer salīdzinājums ar ===, nevis timingSafeEqual.",
  },
  {
    id: "dropbox-webhook-no-event-dedupe",
    priority: "P2",
    routeFile: "app/api/webhooks/dropbox-pavadzimes/route.ts",
    summary: "Dropbox webhook atkārtojums var vēlreiz palaist sinhronizāciju (nav event id idempotences).",
  },
  {
    id: "relay-callback-no-global-event-dedupe",
    priority: "P2",
    routeFile: "app/api/ecsdd/relay-callback/route.ts",
    summary: "Releja atzvani ar derīgu tokenu nav globāla event-id dedupe (atkārtojums atkarīgs no handlera).",
  },
];

/** CI: ja pievieno jaunu it.todo, atjauno šo skaitli. */
export const WEBHOOK_SECURITY_KNOWN_DEBT_COUNT = WEBHOOK_SECURITY_KNOWN_DEBTS.length;