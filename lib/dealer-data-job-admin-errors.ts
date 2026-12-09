const JOB_FAILED_LV: Record<string, string> = {
  insufficient_balance: "Nepietiekams OneAuto konta atlikums",
  invalid_vin: "Nav derīga VIN",
  unauthorized_upstream: "OneAuto autorizācija neizdevās",
  service_not_enabled: "OneAuto serviss nav ieslēgts",
  pending: "OneAuto apstrādā - atkārtos pēc dažām min",
  http_202: "OneAuto apstrādā - atkārtos pēc dažām min",
  upstream_error: "OneAuto serveris neatbild - gaida atkārtotu mēģinājumu",
  api_unavailable: "OneAuto API īslaicīgi nav pieejams",
};

export function describeDealerDataJobFailedError(error: string | undefined): string {
  const e = (error ?? "").trim();
  if (!e) return "Ielāde neizdevās - mēģini vēlreiz";
  const mapped = JOB_FAILED_LV[e];
  if (mapped) return mapped;
  if (/^http_5\d\d$/.test(e)) return "OneAuto servera kļūda - mēģini vēlreiz";
  if (/^http_\d+$/.test(e)) return "OneAuto atbilde neizdevās - mēģini vēlreiz";
  if (/^[a-z][a-z0-9_]{0,60}$/.test(e)) {
    return `Ielāde neizdevās (${e.replaceAll("_", " ")})`;
  }
  return "Ielāde neizdevās - mēģini vēlreiz";
}