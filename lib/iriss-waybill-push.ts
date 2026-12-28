/**
 * Paziņojums telefonā, kad pavadzīme izdota vai neizdevās (teksti: ~/pz-teksti.md 6. sadaļa).
 * Tīra loģika; sūta lib/iriss-waybill-requests-store.ts caur sendAdminPush tikai pieprasītāja ierīcēm.
 */
import type { AdminPushMessage } from "@/lib/admin-push-shared";
import { AUTO_WAYBILL_GRACE_MS } from "@/lib/iriss-waybill-auto";
import { waybillEndsLabel } from "@/lib/iriss-waybill-calendar";
import { compactDealerPlate, displayDealerPlate, formatRigaDateTimeComma } from "@/lib/iriss-waybill-plates";
import {
  WAYBILL_AUTO_STUCK_MS,
  inProgressIsStale,
  isStaleWaybillRequest,
  waybillPendingExpired,
  type WaybillRequest,
  type WaybillRequestStatus,
} from "@/lib/iriss-waybill-requests";

export const WAYBILL_PUSH_URL = "/admin/iriss/pavadzimes";

/** Kļūda pēc "Saglabāt": CSDD pavadzīme var jau būt izveidota (worker teksts "Pārbaudi CSDD"). */
export function waybillErrorNeedsCheck(errorReason: string): boolean {
  return /pārbaudi csdd/i.test(errorReason);
}

/** Vecā pavadzīme pārtraukta, jaunās nav: auto šobrīd bez derīgas pavadzīmes (worker teksts). */
export function waybillErrorUrgent(errorReason: string): boolean {
  return /^STEIDZAMI:/.test(errorReason.trim());
}

/** Pieprasītāja ierīces (tā pati atslēga kā adminPushUserKey). */
export function waybillPushUserKey(createdBy: string): string {
  return createdBy === "env-admin" ? "admin" : `staff:${createdBy}`;
}

/** Automātikas soļi pēc CSDD "Saglabāt" nospiešanas: pavadzīme CSDD var jau būt izveidota. */
export function waybillStageMaybeSaved(stage: string | undefined): boolean {
  return stage === "saving" || stage === "pdf";
}

/**
 * 14.11 (Nils): "varbūt jau saglabāta" gadījumos ziņa iet pieprasītājam UN Nilam (admin) - viena katram.
 * Citos gadījumos tikai pieprasītājam.
 */
export function waybillPushRecipients(createdBy: string, maybeSaved: boolean): string[] {
  const own = waybillPushUserKey(createdBy);
  return maybeSaved && own !== "admin" ? [own, "admin"] : [own];
}

/** Ziņa ir par "iespējams, CSDD jau ir" gadījumu (sūta arī Nilam). */
export function waybillPushIsMaybeSaved(
  before: Pick<WaybillRequest, "status">,
  after: Pick<WaybillRequest, "status" | "errorReason">,
): boolean {
  if (after.status === "issued" && before.status === "cancelled") return true;
  if (after.status === "error" && before.status !== "error" && waybillErrorUrgent(after.errorReason)) return true;
  return after.status === "error" && before.status !== "error" && waybillErrorNeedsCheck(after.errorReason.trim().slice(0, 120));
}

/** Atcelts, kad automātika jau bija pie "Saglabā CSDD" vai PDF - CSDD pavadzīme var jau būt. */
export function waybillCancelMaybeSavedMessage(
  current: Pick<WaybillRequest, "id" | "status" | "stage" | "vehicle">,
): AdminPushMessage | null {
  if (current.status !== "in_progress" || !waybillStageMaybeSaved(current.stage)) return null;
  const car = current.vehicle.brandModel.trim() || "Auto";
  const plate = displayDealerPlate(current.vehicle.plate) || current.vehicle.plate;
  return {
    url: WAYBILL_PUSH_URL,
    tag: `waybill-${current.id}`,
    audience: "iriss",
    title: "Atcelta, bet varbūt jau saglabāta",
    body: `${[car, plate].filter(Boolean).join(" · ")}: atcelts CSDD saglabāšanas brīdī. Pārbaudi CSDD - ja pavadzīme ir, to pārtrauc.`,
  };
}

/** Ziņa tikai, kad statuss tikko kļuva par Izdota vai Kļūda. */
export function waybillPushMessage(
  before: Pick<WaybillRequest, "status">,
  after: Pick<WaybillRequest, "id" | "status" | "vehicle" | "validUntil" | "errorReason"> &
    Partial<Pick<WaybillRequest, "kind">>,
): AdminPushMessage | null {
  const changed = (s: WaybillRequestStatus) => after.status === s && before.status !== s;
  const car = after.vehicle.brandModel.trim() || "Auto";
  const plate = displayDealerPlate(after.vehicle.plate) || after.vehicle.plate;
  const head = [car, plate].filter(Boolean).join(" · ");
  const base = { url: WAYBILL_PUSH_URL, tag: `waybill-${after.id}`, audience: "iriss" as const };
  if (changed("issued") && before.status === "cancelled" && after.kind !== "stop") {
    return {
      ...base,
      title: "Atcelta pavadzīme tomēr izdota",
      body: `${head}: CSDD paspēja saglabāt pirms atcelšanas. Ja nevajag - pārtrauc to.`,
    };
  }
  if (changed("issued") && after.kind === "stop") {
    return { ...base, title: "Pavadzīme pārtraukta", body: `${head}. Numurs atbrīvots.` };
  }
  if (changed("issued")) {
    const until = formatRigaDateTimeComma(after.validUntil);
    return {
      ...base,
      title: "Pavadzīme izdota",
      body: `${head}${until ? ` · derīga līdz ${until}` : ""}. Atver PDF.`,
    };
  }
  if (changed("error")) {
    const reason = after.errorReason.trim().slice(0, 120);
    if (waybillErrorUrgent(reason)) {
      return { ...base, title: "STEIDZAMI: auto bez pavadzīmes", body: `${head}: ${after.errorReason.trim().replace(/^STEIDZAMI:\s*/, "").slice(0, 160)}` };
    }
    if (/ir pārtraukta\. pārbaudi csdd/i.test(reason)) {
      return { ...base, title: "Pārbaudi pavadzīmi", body: `${head}: ${reason}` };
    }
    if (after.kind === "stop") return { ...base, title: "Pavadzīme nav pārtraukta", body: `${head}${reason ? `: ${reason}` : ""}` };
    if (waybillErrorNeedsCheck(reason)) {
      return { ...base, title: "Pārbaudi pavadzīmi", body: `${head}: iespējams, CSDD jau ir izveidota. Pārbaudi, pirms atkārto.` };
    }
    return {
      ...base,
      title: "Pavadzīme nav izdota",
      body: `${head}${reason ? `: ${reason}` : ""}. Atver un spied "Atkārtot".`,
    };
  }
  return null;
}

/** Rindā, bet automātika to nedara (22.12): jāizdara cilvēkam CSDD. Pieprasītājam un Nilam. */
export function waybillNeedsHumanMessage(r: Pick<WaybillRequest, "id" | "vehicle" | "kind" | "stopWaybillNo">, reason: string): AdminPushMessage {
  const plate = displayDealerPlate(r.vehicle.plate) || r.vehicle.plate;
  const head = [r.kind === "stop" ? (r.stopWaybillNo ?? "") : r.vehicle.brandModel.trim() || "Auto", plate].filter(Boolean).join(" · ");
  return {
    url: WAYBILL_PUSH_URL,
    tag: `waybill-${r.id}`,
    audience: "iriss",
    title: r.kind === "stop" ? "Pavadzīme jāpārtrauc ar roku" : "Pavadzīme jāizraksta ar roku",
    body: `${head}: automātika to nedara (${reason}). Izdari CSDD, tad pieprasījumu atcel.`,
  };
}

/** E-pasts Nilam (28.12: «es neko nesaprotu»): kas pieprasīja, kāpēc automātika to nedara un vai vispār kaut kas jādara. */
export function waybillNeedsHumanEmailLines(
  r: Pick<WaybillRequest, "vehicle" | "kind" | "stopWaybillNo" | "createdByName">,
  reason: string,
): { label: string; value: string }[] {
  const plate = displayDealerPlate(r.vehicle.plate) || r.vehicle.plate;
  const who = r.createdByName.trim() || "Pieprasītājs";
  const byComment = reason === "komentārs";
  const why = byComment
    ? "Pieprasījumā ir brīvs komentārs, un ar komentāru automātika pavadzīmi pati neraksta."
    : /^B192/.test(reason)
      ? "B192-7 ir Dzintarzeme Auto numurs. Tā pavadzīmes pagaidām raksta tikai ar roku."
      : `${reason.charAt(0).toUpperCase()}${reason.slice(1)}.`;
  const manual = r.kind === "stop" ? "Pavadzīmi pārtrauc CSDD ar roku, tad pieprasījumu atcel." : "Pavadzīmi izraksti CSDD ar roku, tad pieprasījumu atcel.";
  const todo = byComment
    ? `Vienkāršākais: ${who} pieprasījumu atceļ un izveido vēlreiz bez komentāra, tad automātika izraksta pati. Ja komentārs vajadzīgs: ${manual.charAt(0).toLowerCase()}${manual.slice(1)}`
    : manual;
  return [
    { label: "Auto", value: [r.kind === "stop" ? (r.stopWaybillNo ?? "") : r.vehicle.brandModel.trim(), plate].filter(Boolean).join(" · ") },
    { label: "Pieprasīja", value: who },
    { label: "Kāpēc", value: why },
    { label: "Ko darīt", value: `${todo} Ja pieprasījums sarakstā jau ir atcelts vai izdots, nekas nav jādara.` },
  ];
}

/** Viena paziņojuma atslēga uz mēģinājumu (cron un tūlītējais paziņojums lieto to pašu). */
export function waybillNeedsHumanKey(r: Pick<WaybillRequest, "id" | "attempts" | "status" | "pickedAt"> & Partial<Pick<WaybillRequest, "handoffAt">>): string {
  return r.status === "in_progress" ? `handoff:${r.id}:${r.pickedAt}` : `handoff:${r.id}:${r.attempts}${r.handoffAt ? `:${r.handoffAt}` : ""}`;
}

/** PN-SOON: atlikušas 24 h vai mazāk (tikai pavadzīmēm, kas izdotas ilgāk par 24 h - citādi ziņa nāktu uzreiz). */
export const WAYBILL_PUSH_SOON_MS = 24 * 60 * 60 * 1000;
/** PN-LONGWAIT: Gaida ilgāk par 15 min (tas pats slieksnis kā "Gaida ilgāk nekā parasti" telefona sarakstā). */
export const WAYBILL_PUSH_LONG_WAIT_MS = 15 * 60 * 1000;
/** PN-EXPIRED sūta tikai svaigi beigušām (pēc ilgāka pārtraukuma vecas ziņas vairs nesūta). */
export const WAYBILL_PUSH_EXPIRED_WINDOW_MS = 6 * 60 * 60 * 1000;

export type WaybillReminderKind = "soon" | "expired" | "longwait" | "maybesaved";

export type WaybillReminder = {
  /** Dedupe atslēga (viena ziņa katram gadījumam). */
  key: string;
  kind: WaybillReminderKind;
  requestId: string;
  userKey: string;
  message: AdminPushMessage;
};

/**
 * Atgādinājumi pieprasītājam (cron ik 15 min, lib/iriss-waybill-reminders.ts): drīz beigsies, beigusies, ilgi gaida.
 * Tīra loģika: `sent` = jau nosūtīto atslēgas. Dati netiek mainīti.
 */
export function dueWaybillReminders(
  requests: ReadonlyArray<WaybillRequest>,
  sent: Readonly<Record<string, string>>,
  nowMs = Date.now(),
): WaybillReminder[] {
  const out: WaybillReminder[] = [];
  for (const r of requests) {
    const car = r.vehicle.brandModel.trim() || "Auto";
    const plate = displayDealerPlate(r.vehicle.plate) || r.vehicle.plate;
    const base = { url: WAYBILL_PUSH_URL, tag: `waybill-${r.id}`, audience: "iriss" as const };
    const push = (kind: WaybillReminderKind, key: string, title: string, body: string) => {
      if (!sent[key]) out.push({ key, kind, requestId: r.id, userKey: waybillPushUserKey(r.createdBy), message: { ...base, title, body } });
    };
    if (r.status === "issued") {
      const until = Date.parse(r.validUntil);
      if (!Number.isFinite(until)) continue;
      // Tam pašam numuram izdota jaunāka pavadzīme (pagarināta vai aizstāta) - par veco neziņo.
      const superseded = requests.some(
        (o) =>
          o.id !== r.id &&
          o.status === "issued" &&
          o.createdAt > r.createdAt &&
          compactDealerPlate(o.vehicle.plate) === compactDealerPlate(r.vehicle.plate),
      );
      if (superseded) continue;
      const from = Date.parse(r.validFrom || r.createdAt);
      const total = Number.isFinite(from) ? until - from : (r.validHours ?? 0) * 3_600_000;
      if (until > nowMs && until - nowMs <= WAYBILL_PUSH_SOON_MS && total > WAYBILL_PUSH_SOON_MS) {
        push("soon", `soon:${r.id}`, "Pavadzīme drīz beigsies", `${plate} · ${car}: beidzas ${waybillEndsLabel(until, nowMs)}. Pagarini, ja vajag.`);
      } else if (until <= nowMs && nowMs - until <= WAYBILL_PUSH_EXPIRED_WINDOW_MS) {
        push("expired", `expired:${r.id}`, "Pavadzīme beigusies", `${plate} · ${car}: vairs nav derīga. Numurs atkal ir brīvs.`);
      }
      continue;
    }
    // 14.11: automātika iestrēga pēc CSDD "Saglabāt" (nav ziņojusi ilgāk par WAYBILL_AUTO_STUCK_MS) - pieprasītājam un Nilam.
    if (r.status === "in_progress" && waybillStageMaybeSaved(r.stage)) {
      const at = Date.parse(r.stageAt);
      if (Number.isFinite(at) && nowMs - at > WAYBILL_AUTO_STUCK_MS) {
        for (const userKey of waybillPushRecipients(r.createdBy, true)) {
          const key = `maybesaved:${r.id}:${r.stageAt}:${userKey}`;
          if (!sent[key]) {
            out.push({
              key,
              kind: "maybesaved",
              requestId: r.id,
              userKey,
              message: {
                ...base,
                title: "Pārbaudi pavadzīmi",
                body: `${car} · ${plate}: automātika apstājās CSDD saglabāšanas solī. Iespējams, pavadzīme jau ir - pārbaudi, pirms atkārto.`,
              },
            });
          }
        }
      }
      continue;
    }
    if (r.status === "queued" && !isStaleWaybillRequest(r, nowMs) && !waybillPendingExpired(r, nowMs)) {
      const since = Date.parse(r.updatedAt || r.createdAt);
      if (Number.isFinite(since) && nowMs - since > WAYBILL_PUSH_LONG_WAIT_MS) {
        // Atkārtots pieprasījums (jauns mēģinājums) var ziņot vēlreiz.
        push("longwait", `longwait:${r.id}:${r.attempts}`, "Pavadzīme vēl gaida", `${car} · ${plate}: darbs vēl nav sākts. Atver un pārbaudi statusu.`);
      }
    }
  }
  return out;
}

/**
 * j31: droša rezerve ("iestrēga gaidīšanā"). Pie izveides automātikas standarta darbus Aivars neredz uzreiz -
 * sagaida, ka worker tos paņems ~2 min laikā (AUTO_WAYBILL_GRACE_MS). Ja worker to nedara (piem. nestrādā konkrētam
 * kontekstam) vai nokrīt darba vidū (pieprasījums paliek "Izveido" bez virzības), neviens to neuzzina -
 * pavadzīme var palikt neizrakstīta. Cron (ik 15 min) tāpēc meklē šādus gadījumus un paziņo cilvēkam (22.12; agrāk Aivaram).
 * Sūta vienreiz uz gadījumu (jauns mēģinājums vai jauns "paņemts darbā" laiks drīkst ziņot atkal).
 */
export type WaybillStuckHandoff = { key: string; requestId: string };

export function dueWaybillStuckHandoffs(
  requests: ReadonlyArray<WaybillRequest>,
  sent: Readonly<Record<string, string>>,
  nowMs = Date.now(),
): WaybillStuckHandoff[] {
  const out: WaybillStuckHandoff[] = [];
  for (const r of requests) {
    if (isStaleWaybillRequest(r, nowMs)) continue;
    if (r.status === "queued" && !r.pickedAt && !waybillPendingExpired(r, nowMs)) {
      const since = Date.parse(r.createdAt);
      if (!Number.isFinite(since) || nowMs - since <= AUTO_WAYBILL_GRACE_MS) continue;
      const key = waybillNeedsHumanKey(r);
      if (!sent[key]) out.push({ key, requestId: r.id });
      continue;
    }
    if (r.status === "in_progress" && inProgressIsStale(r, nowMs)) {
      const key = waybillNeedsHumanKey(r);
      if (!sent[key]) out.push({ key, requestId: r.id });
    }
  }
  return out;
}
