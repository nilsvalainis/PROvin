/**
 * Pavadzīmes pieprasījuma izvēles no CSDD kataloga: modelis, maršruta sākuma adrese un CSDD nodaļa. Pārbauda PIRMS pieprasījuma
 * izveides un tātad pirms vecās pavadzīmes pārtraukšanas. Klients sūta tikai id un māju; nosaukumus ņem no kataloga.
 * Bez izvēlēm vai kamēr katalogs nav nolasīts - kā līdz šim: teksts un noklusējuma maršruts.
 */

import type { CreateWaybillInput } from "@/lib/iriss-waybill-create";
import { displayDealerPlate } from "@/lib/iriss-waybill-plates";
import {
  catalogAddress,
  catalogModelChoice,
  catalogOffice,
  csddModelText,
  matchWaybillModel,
  waybillAddressText,
  type CsddCatalog,
  type CsddLearned,
  type CsddModelChoice,
  type CsddOption,
} from "@/lib/iriss-csdd-catalog";

export const WAYBILL_ADDRESS_TEXT_MAX = 160;

export type WaybillNeedsModel = {
  needsModel: true;
  error: string;
  /** Zināmā marka (modeļu sarakstam formā) vai null, ja arī marka jāizvēlas. */
  make: CsddOption | null;
  candidates: CsddModelChoice[];
};

export type WaybillSelectionResult =
  | { ok: true; value: CreateWaybillInput }
  | ({ ok: false; status: 422 } & WaybillNeedsModel)
  | { ok: false; status: 400; error: string };

type Body = Record<string, unknown>;
const bodyOf = (raw: unknown): Body => (raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Body) : {});

/** Izvēlēts modelis bez teksta: auto nosaukums pieprasījumā ir CSDD nosaukums. */
export function withChosenBrandModel(raw: unknown, catalog: CsddCatalog): unknown {
  const body = bodyOf(raw);
  if (typeof body.brandModel === "string" && body.brandModel.trim()) return raw;
  const choice = catalogModelChoice(catalog, body.csddModel);
  return choice ? { ...body, brandModel: csddModelText(choice).replace(/[^\p{L}\p{N} ./\-+]/gu, " ") } : raw;
}

export function applyWaybillSelection(
  value: CreateWaybillInput,
  raw: unknown,
  ctx: { catalog: CsddCatalog; learned: CsddLearned; registryText?: string },
): WaybillSelectionResult {
  const { catalog } = ctx;
  const body = bodyOf(raw);
  const next: CreateWaybillInput = { ...value };
  if (body.csddRepresentativeId != null) {
    const rep = catalog.representatives.find((r) => r.id === String(body.csddRepresentativeId));
    if (!rep) return { ok: false, status: 400, error: "Pārstāvis CSDD sarakstā nav atrasts." };
    if (displayDealerPlate(value.plate) === "B192-7") return { ok: false, status: 400, error: "Šim numuram pārstāvi izvēlēties nevar." };
    next.csddRepresentative = rep;
    next.representative = rep.name;
  }
  // Akta pavadzīmei auto un maršrutu CSDD ņem no akta.
  if (value.tradeAct) return { ok: true, value: next };

  if (body.address != null) {
    const address = catalogAddress(catalog, body.address);
    const text = address ? waybillAddressText(address) : "";
    if (!address || text.length > WAYBILL_ADDRESS_TEXT_MAX) return { ok: false, status: 400, error: "Adrese nav derīga. Izvēlies pilsētu un ielu no saraksta." };
    if (body.csddOfficeId === undefined) return { ok: false, status: 400, error: "Izvēlies CSDD nodaļu vai atstāj to tukšu." };
    next.address = address;
    next.routeFrom = text;
  }
  if (body.csddOfficeId !== undefined) {
    const office = catalogOffice(catalog, body.csddOfficeId);
    if (!office) return { ok: false, status: 400, error: "CSDD nodaļa nav sarakstā." };
    next.office = office;
    next.routeTo = office.name;
  }

  if (body.csddModel != null) {
    const choice = catalogModelChoice(catalog, body.csddModel);
    if (!choice) return { ok: false, status: 400, error: "Šāda modeļa CSDD sarakstā nav. Izvēlies vēlreiz." };
    next.csddModel = choice;
    return { ok: true, value: next };
  }
  const match = matchWaybillModel(catalog, ctx.learned, { text: value.brandModel, vin: value.vin, registryText: ctx.registryText });
  // Katalogs vai šī marka vēl nav nolasīta: modeli atrod worker CSDD formā (arī pirms vecās pārtraukšanas).
  if (!match) return { ok: true, value: next };
  if (match.status === "sure" && match.choice) {
    next.csddModel = match.choice;
    return { ok: true, value: next };
  }
  const names = match.candidates.map(csddModelText);
  return {
    ok: false,
    status: 422,
    needsModel: true,
    error: names.length
      ? `Izvēlies CSDD modeli: ${names.join(", ")}. Nekas nav izveidots un nekas nav pārtraukts.`
      : match.make
        ? `CSDD sarakstā nav modeļa «${value.brandModel}». Izvēlies ${match.make.name} modeli no saraksta.`
        : `CSDD sarakstā nav markas «${value.brandModel}». Izvēlies marku un modeli no saraksta.`,
    make: match.make,
    candidates: match.candidates,
  };
}
