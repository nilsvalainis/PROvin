import { APP_LOCALES } from "../../i18n/locales";

export type AuditPage = { path: string; label: string; skipLogin?: boolean };

const PUBLIC_PATH_SUFFIXES: Array<{ suffix: string; label: string }> = [
  { suffix: "", label: "Sākums" },
  { suffix: "/pakalpojumi", label: "Pakalpojumi" },
  { suffix: "/par-mums", label: "Par mums" },
  { suffix: "/biezi-jautajumi", label: "BUJ" },
  { suffix: "/partneriem", label: "Partneriem" },
  { suffix: "/blogs", label: "Blogs saraksts" },
  { suffix: "/vin-dekoders", label: "VIN dekodētājs" },
  { suffix: "/vin-koda-parbaude", label: "VIN koda pārbaude" },
  { suffix: "/lietosanas-noteikumi", label: "Lietošanas noteikumi" },
  { suffix: "/privatuma-politika", label: "Privātuma politika" },
];

/** Galvenās publiskās lapas (lv, en, de, ru). */
export const PUBLIC_AUDIT_PAGES: AuditPage[] = APP_LOCALES.flatMap((locale) =>
  PUBLIC_PATH_SUFFIXES.map((entry) => ({
    path: `/${locale}${entry.suffix}`,
    label: `${locale.toUpperCase()} ${entry.label}`,
  })),
);

export const ADMIN_AUDIT_PAGES: AuditPage[] = [
  { path: "/admin/login", label: "Admin pieteikšanās", skipLogin: true },
  { path: "/admin/dashboard", label: "Admin pasūtījumi" },
  { path: "/admin/pro", label: "Admin PRO" },
  { path: "/admin/kopsavilkums", label: "Admin kopsavilkums" },
  { path: "/admin/statistika", label: "Admin statistika" },
];