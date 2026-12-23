import { BG_JOB_STATUS_LV, type BgJobView } from "@/lib/admin-bg-jobs-core";
import { isSourceIngestJobType, SOURCE_INGEST_LABEL, type SourceIngestJobType } from "@/lib/admin-bg-jobs-source-ingest";
import {
  isOrderTaskJobType,
  orderTaskJobSourceLabel,
  orderTaskRunningTitle,
  type OrderTaskJobType,
} from "@/lib/admin-bg-jobs-order-task-types";
import { formatRigaDateTime } from "@/lib/order-client-marks";
import { FLASHMAX_CHAIN_JOB_TYPE, FLASHMAX_RESUME_CONFIRM, flashMaxBannerLine, flashMaxProgress } from "@/lib/admin-bg-jobs-flashmax";

type BannerJob = Pick<BgJobView, "type" | "status" | "attempts" | "maxAttempts" | "error" | "uncertain" | "result"> & { scope?: string };

/** Pasūtījuma uzdevumi (PDF, CSDD, VIN SCAN bildes, AI): «AutoDNA PDF: ielasīts», «AI komentārs (kopsavilkums): gatavs». */
function orderTaskBannerLine(type: OrderTaskJobType, job: BannerJob): { title: string; detail: string } {
  const src = orderTaskJobSourceLabel(type, job.scope);
  const title = typeof job.result?.title === "string" ? job.result.title : "";
  const detail = typeof job.result?.detail === "string" ? job.result.detail : "";
  switch (job.status) {
    case "queued":
      return { title: `${src}: rindā`, detail: "" };
    case "running":
    case "committing":
      return { title: orderTaskRunningTitle(type, job.scope), detail: "Vari pārslēgt lapu - rezultāts ierakstīsies pasūtījumā." };
    case "done":
      return { title: title || `${src}: gatavs`, detail };
    case "cancelled":
      return { title: `${src}: atcelts`, detail: "" };
    case "error":
      return { title: job.uncertain ? `${src}: nav zināms, vai nopirkts` : `${src}: kļūda`, detail: job.error ?? "" };
  }
}

function sourceIngestBannerLine(type: SourceIngestJobType, job: BannerJob): { title: string; detail: string } {
  const src = SOURCE_INGEST_LABEL[type];
  const title = typeof job.result?.title === "string" ? job.result.title : "";
  const detail = typeof job.result?.detail === "string" ? job.result.detail : "";
  switch (job.status) {
    case "queued":
      return { title: `${src}: rindā`, detail: "" };
    case "running":
    case "committing":
      return { title: `${src}: ielasa fonā`, detail: "Vari pārslēgt lapu - dati ierakstīsies pasūtījumā." };
    case "done":
      return { title: title || `${src}: dati ielasīti`, detail };
    case "cancelled":
      return { title: `${src}: atcelts`, detail: "" };
    case "error":
      return {
        title: job.uncertain ? `${src}: nav zināms, vai nopirkts` : `${src}: kļūda`,
        detail: job.error ?? "",
      };
  }
}

/** Apstiprinājumu teksti paziņojuma pogām (atkārtot pēc «nav zināms» / atcelt). */
export function bgJobConfirmTexts(job: Pick<BgJobView, "type"> & { scope?: string; result?: BgJobView["result"] }): {
  retryUncertain: string;
  cancel: string;
  /** Atkārtošana vienmēr ar apstiprinājumu (FlashMax - tērē AI tokenus). */
  retry?: string;
} {
  if (job.type === FLASHMAX_CHAIN_JOB_TYPE) {
    const p = flashMaxProgress({ result: job.result });
    const label = p?.steps[Math.min(p.current, Math.max(0, p.total - 1))]?.label ?? "apstāšanās vietas";
    return { retryUncertain: FLASHMAX_RESUME_CONFIRM(label), retry: FLASHMAX_RESUME_CONFIRM(label), cancel: "Apturēt FlashMax? Pašreizējais solis vēl pabeigsies, nākamie netiks sākti." };
  }
  if (isOrderTaskJobType(job.type)) {
    const src = orderTaskJobSourceLabel(job.type, job.scope);
    return {
      retryUncertain: `Nav zināms, vai ${src} jau iekasēja maksu. Pārbaudi pasūtījumu (vai dati jau ir). Ielādēt vēlreiz?`,
      cancel: `Atcelt (${src})?`,
    };
  }
  if (isSourceIngestJobType(job.type)) {
    const src = SOURCE_INGEST_LABEL[job.type];
    return {
      retryUncertain: `Nav zināms, vai ${src} jau iekasēja maksu. Pārbaudi pasūtījumu (vai dati jau ir). Ielādēt vēlreiz?`,
      cancel: `Atcelt ${src} ielādi?`,
    };
  }
  return {
    retryUncertain: "Nav zināms, vai e-pasts aizgāja. Pārbaudi pasūtījuma žurnālu. Sūtīt vēlreiz?",
    cancel: "Atcelt sūtīšanu?",
  };
}

/** Paziņojuma teksts (stūrī) pēc darba veida un statusa. */
export function bgJobBannerLine(job: BannerJob): {
  title: string;
  detail: string;
} {
  if (job.type === FLASHMAX_CHAIN_JOB_TYPE) return flashMaxBannerLine(job);
  if (isSourceIngestJobType(job.type)) return sourceIngestBannerLine(job.type, job);
  if (isOrderTaskJobType(job.type)) return orderTaskBannerLine(job.type, job);
  const report = job.type === "report_send";
  const sentTo = typeof job.result?.sentTo === "string" ? job.result.sentTo : "";
  switch (job.status) {
    case "queued":
      return { title: report ? "PDF sūtīšana rindā" : "Darbs rindā", detail: "" };
    case "running":
      return {
        title: report ? "Gatavo PDF fonā" : "Darbs notiek fonā",
        detail: job.attempts > 0 ? `${job.attempts + 1}. mēģinājums no ${job.maxAttempts}` : "",
      };
    case "committing":
      return { title: report ? "Sūta e-pastu" : "Pabeidz", detail: "" };
    case "done":
      return { title: report ? "PDF nosūtīts" : "Gatavs", detail: sentTo ? `Uz ${sentTo}` : "" };
    case "cancelled":
      return { title: report ? "Sūtīšana atcelta" : "Atcelts", detail: "" };
    case "error":
      return {
        title: job.uncertain ? "Nav zināms, vai aizgāja" : report ? "PDF nav nosūtīts - kļūda" : "Kļūda",
        detail: job.error ?? "",
      };
  }
}

/** Žurnāla rinda pasūtījumā: «02.12.2026 10:41 · Gatavs · piezīme». */
export function bgJobLogLines(job: Pick<BgJobView, "log">): string[] {
  return job.log.map((l) => [formatRigaDateTime(l.at), BG_JOB_STATUS_LV[l.status], l.note ?? ""].filter(Boolean).join(" · "));
}

/** Joslas kļūdas teksts pēc fona ielādes (`null` - viss kārtībā). Avota kodus pārtulko josla kā līdz šim. */
export function bgSourceJobErrorText(
  job: Pick<BgJobView, "status" | "error" | "uncertain" | "result">,
  mapCode: (code: string) => string,
): string | null {
  if (job.status === "error") {
    return job.uncertain ? "Nav zināms, vai ielāde notika - pārbaudi datus pirms jaunas ielādes." : job.error || mapCode("upstream_error");
  }
  if (job.status === "cancelled") return "Ielāde atcelta.";
  const code = job.result?.errorCode;
  if (typeof code === "string" && code) return mapCode(code);
  if (typeof job.result?.draftError === "string" && typeof job.result?.detail === "string") return job.result.detail;
  return null;
}

/** Kļūdas pogas teksts paziņojumā. */
export function bgJobRetryLabel(job: Pick<BgJobView, "type">): string {
  return job.type === FLASHMAX_CHAIN_JOB_TYPE ? "Turpināt no šī soļa" : "Mēģināt vēlreiz";
}

/**
 * 03.12: viens solis avota joslas sekošanai serverī notiekošam darbam (`useActiveBgJob`): `running` - šī veida
 * darbs notiek (josla «notiek»); `finished` - darbs, kam sekojām, ir beidzies (ielādēt servera versiju / rādīt kļūdu).
 */
export function followActiveBgJobStep<J extends { id: string; type: string; status: string }>(
  jobs: readonly J[],
  type: string,
  followedId: string | null,
  isActive: (status: string) => boolean,
): { running: J | null; finished: J | null } {
  const running = jobs.find((j) => j.type === type && isActive(j.status)) ?? null;
  if (running) return { running, finished: null };
  const finished = followedId ? (jobs.find((j) => j.id === followedId) ?? null) : null;
  return { running: null, finished };
}
