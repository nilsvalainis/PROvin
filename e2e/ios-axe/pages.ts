export type AuditPage = { path: string; label: string; skipLogin?: boolean };

/** Galvenās publiskās lapas (lv). */
export const PUBLIC_AUDIT_PAGES: AuditPage[] = [
  { path: "/lv", label: "Sākums" },
  { path: "/lv/pakalpojumi", label: "Pakalpojumi" },
  { path: "/lv/par-mums", label: "Par mums" },
  { path: "/lv/biezi-jautajumi", label: "BUJ" },
  { path: "/lv/partneriem", label: "Partneriem" },
  { path: "/lv/blogs", label: "Blogs saraksts" },
  { path: "/lv/vin-dekoders", label: "VIN dekodētājs" },
  { path: "/lv/vin-koda-parbaude", label: "VIN koda pārbaude" },
  { path: "/lv/lietosanas-noteikumi", label: "Lietošanas noteikumi" },
  { path: "/lv/privatuma-politika", label: "Privātuma politika" },
];

export const ADMIN_AUDIT_PAGES: AuditPage[] = [
  { path: "/admin/login", label: "Admin pieteikšanās", skipLogin: true },
  { path: "/admin/dashboard", label: "Admin pasūtījumi" },
  { path: "/admin/pro", label: "Admin PRO" },
  { path: "/admin/kopsavilkums", label: "Admin kopsavilkums" },
  { path: "/admin/statistika", label: "Admin statistika" },
];