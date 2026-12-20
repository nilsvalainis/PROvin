import {
  oneautoPayloadIsApiUnavailable,
  oneautoPayloadIsNoData,
  oneautoPayloadIsPending,
  oneautoPayloadIsServiceNotEnabled,
  oneautoPayloadPrimaryMessage,
} from "@/lib/oneauto-catalog";
import type { OneautoProductResult } from "@/lib/oneauto-block";

function payloadErrText(payload: unknown): string {
  if (payload == null) return "";
  if (typeof payload === "string") return payload.slice(0, 400);
  try {
    return JSON.stringify(payload).slice(0, 400);
  } catch {
    return "";
  }
}

export function classifyOneautoError(status: number, bodyText: string): string {
  const t = bodyText.toLowerCase();
  if (oneautoPayloadIsNoData(null, bodyText)) return "no_data";
  if (oneautoPayloadIsApiUnavailable(null, bodyText)) return "api_unavailable";
  if (status === 402 || /insufficient|balance|credit|quota/.test(t)) return "insufficient_balance";
  // 5xx ir pārejoša servera kļūme (arī ja teksts min «OutVIN»), nekad «nederīgs VIN».
  if (status >= 500) return "upstream_error";
  // «invalid_vin» tikai 400 vai skaidrs teksts. Vārds «OutVIN» (avots) nav VIN kļūda.
  const tNoOutvin = t.replace(/outvin/g, "");
  if (status === 400 || /invalid.?vin|vin\b.{0,30}(invalid|not (valid|supported|recognized))/.test(tNoOutvin)) {
    return "invalid_vin";
  }
  if (status === 401 || status === 403) return "unauthorized_upstream";
  return bodyText.trim().slice(0, 240) || `http_${status}`;
}

function successFlag(payload: unknown): boolean | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const flag = (payload as { success?: unknown }).success;
  return typeof flag === "boolean" ? flag : undefined;
}

/** Vienota OneAuto produkta iznākuma klasifikācija. no_data / kļūda = ok:false. */
export function buildOneautoProductResult(fetched: {
  ok: boolean;
  status: number;
  payload: unknown;
}): OneautoProductResult {
  const errText = payloadErrText(fetched.payload);
  const message = oneautoPayloadPrimaryMessage(fetched.payload, errText);
  const httpStatus = fetched.status;
  const base = {
    payload: fetched.payload,
    httpStatus,
    ...(message ? { message } : {}),
  };

  if (oneautoPayloadIsPending(fetched.status, fetched.payload)) {
    return { ok: false, error: "pending", ...base };
  }
  // 206: Response.ok ir true (200-299), bet OEM nav devis datus un nav iekasējis.
  // Tukšs ≠ vēstures nav - nedrīkst kļūt par no_data / ok.
  if (fetched.status === 206) {
    return { ok: false, error: "http_206", ...base };
  }
  // 204 No Content: OneAuto iekasē tikai «200 OK» atbildes (docs.oneautoapi.com «Utilisations») - nav datu, nav maksas.
  if (fetched.status === 204) {
    return { ok: false, error: "no_data", ...base };
  }
  if (oneautoPayloadIsNoData(fetched.payload, errText)) {
    return { ok: false, error: "no_data", ...base };
  }
  if (oneautoPayloadIsApiUnavailable(fetched.payload, errText)) {
    return { ok: false, error: "api_unavailable", ...base };
  }
  if (oneautoPayloadIsServiceNotEnabled(fetched.payload, errText)) {
    return { ok: false, error: "service_not_enabled", ...base };
  }
  if (!fetched.ok || successFlag(fetched.payload) === false) {
    return { ok: false, error: classifyOneautoError(fetched.status, errText), ...base };
  }
  return { ok: true, ...base };
}

/**
 * Žurnālam: tikai atbildes forma un ierakstu skaits (bez satura - tajā var būt servisa teksti).
 * Kļūdas teksts (string) tiek īsināts līdz 120 zīmēm.
 */
export function oneautoResponseLogSummary(payload: unknown): string {
  if (payload == null) return "empty";
  if (typeof payload === "string") return `text:${payload.slice(0, 120)}`;
  if (Array.isArray(payload)) return `records:${payload.length}`;
  if (typeof payload === "object") {
    let records = 0;
    for (const v of Object.values(payload as Record<string, unknown>)) {
      if (Array.isArray(v)) records += v.length;
      else if (v && typeof v === "object") {
        for (const w of Object.values(v as Record<string, unknown>)) if (Array.isArray(w)) records += w.length;
      }
    }
    return `keys:${Object.keys(payload as object).length} records:${records}`;
  }
  return typeof payload;
}

export function oneautoResponsePreview(payload: unknown, max = 300): string {
  if (payload == null) return "";
  if (typeof payload === "string") return payload.slice(0, max);
  try {
    return JSON.stringify(payload).slice(0, max);
  } catch {
    return "";
  }
}
