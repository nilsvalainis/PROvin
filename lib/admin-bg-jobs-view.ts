import { BG_JOB_STATUS_LV, type BgJobView } from "@/lib/admin-bg-jobs-core";
import { formatRigaDateTime } from "@/lib/order-client-marks";

/** Paziņojuma teksts (stūrī) pēc darba veida un statusa. */
export function bgJobBannerLine(job: Pick<BgJobView, "type" | "status" | "attempts" | "maxAttempts" | "error" | "uncertain" | "result">): {
  title: string;
  detail: string;
} {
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
