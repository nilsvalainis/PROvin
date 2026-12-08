import type { HeroInvoiceCopy } from "@/lib/home-hero-v6-copy";

/** Pasūtīšanas formas rēķina saņēmējs (Nils 09.12, makets 7A): noklusēti privātpersona, papildu lauku nav. */
export type HeroBuyerType = "person" | "company";

export type HeroCompanyFields = {
  name: string;
  reg: string;
  address: string;
  vat: string;
};

export type HeroCompanyErrors = Partial<Record<"name" | "reg" | "address", string>>;

export const EMPTY_HERO_COMPANY: HeroCompanyFields = { name: "", reg: "", address: "", vat: "" };

/** Privātpersonai - tukšs `{}`: uzņēmuma lauki netiek sūtīti. */
export function validateHeroCompany(
  type: HeroBuyerType,
  fields: HeroCompanyFields,
  copy: Pick<HeroInvoiceCopy, "errName" | "errReg" | "errAddress">,
): { ok: true } | { ok: false; errors: HeroCompanyErrors } {
  if (type !== "company") return { ok: true };
  const errors: HeroCompanyErrors = {};
  if (!fields.name.trim()) errors.name = copy.errName;
  if (!fields.reg.trim()) errors.reg = copy.errReg;
  if (!fields.address.trim()) errors.address = copy.errAddress;
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true };
}

/** Papildinājums `/api/checkout/test-pricing` ķermenim. Privātpersonai - tukšs objekts. */
export function heroCompanyCheckoutBody(
  type: HeroBuyerType,
  fields: HeroCompanyFields,
): { companyName?: string; companyReg?: string; companyAddress?: string; companyVat?: string } {
  if (type !== "company") return {};
  const vat = fields.vat.trim();
  return {
    companyName: fields.name.trim(),
    companyReg: fields.reg.trim(),
    companyAddress: fields.address.trim(),
    ...(vat ? { companyVat: vat } : {}),
  };
}
