import { isValidVin } from "@/lib/order-field-validation";

/** «Jauns auto»: VIN un gads drīkst būt tukši, bet ne nepareizi. Tie paši noteikumi formā un serverī (kā labošanā). */
export function autoparksNewCarErrors(form: { vin: string; year: string }): { vin?: string; year?: string } {
  const vin = form.vin.replace(/[\s-]/g, "");
  const year = form.year.trim();
  return {
    ...(vin && !isValidVin(vin) ? { vin: "VIN: 17 zīmes, bez I, O, Q" } : {}),
    ...(year && !/^(19|20)\d{2}$/.test(year) ? { year: "Gads: 4 cipari, piem., 2018" } : {}),
  };
}
