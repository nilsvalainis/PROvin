/**
 * Datu noturības audits (2026-12): zināmais tehniskais parāds, ko repo vēl neapstrādā.
 * Tikai inventarizācija dokumentācijai un testu `it.todo` - produkcijas uzvedību nemaina.
 */

export type DurabilityDebtPriority = "P1" | "P2";

export type DurabilityDebtItem = {
  id: string;
  priority: DurabilityDebtPriority;
  /** Īss virsraksts latviski. */
  title: string;
  summary: string;
  locations: string[];
};

export const DATA_DURABILITY_KNOWN_DEBT: readonly DurabilityDebtItem[] = [
  {
    id: "p1-no-relational-db",
    priority: "P1",
    title: "Nav SQL/Neon primārās krātuves",
    summary:
      "PRO un IRISS biznesa dati (pasūtījumi, pavadzīmes, partneri) dzīvo Vercel Blob un daļēji Stripe. Blob konta zudums bez ārpus-Vercel kopijas nozīmē masīvu datu zudumu.",
    locations: ["lib/admin-order-draft-store.ts", "lib/iriss-pasutijumi-store.ts", "docs/backup-restore.md"],
  },
  {
    id: "p1-backup-colocation",
    priority: "P1",
    title: "Nakts snapshot tajā pašā Blob store",
    summary:
      "admin-daily-backups/ glabājas kopā ar dzīvajiem datiem. Vercel projekta vai Blob store dzēšana satricina arī backup failus.",
    locations: ["lib/admin-drafts-daily-backup.ts", "docs/backup-restore.md"],
  },
  {
    id: "p1-daily-backup-blob-default-off",
    priority: "P1",
    title: "Nakts Blob upload pēc noklusējuma izslēgts",
    summary:
      "ADMIN_DRAFT_DAILY_BACKUP_TO_BLOB noklusējums ir false; Vercel bez rakstāmas FS var palikt bez noturīga snapshot (persisted: false).",
    locations: ["lib/admin-drafts-daily-backup.ts", "lib/admin-drafts-daily-backup-restore.test.ts"],
  },
  {
    id: "p1-consultation-ephemeral-vercel",
    priority: "P1",
    title: "Konsultāciju melnraksti Vercel /tmp",
    summary:
      "admin-consultation-drafts uz serverless bieži ir tikai uz pagaidu diska; aukstais starts dzēš melnrakstus. Nav iekļauts nakts JSON snapshot prioritātē.",
    locations: ["lib/admin-consultation-draft-store.ts", "docs/backup-restore.md"],
  },
  {
    id: "p1-invoice-counter-rmw",
    priority: "P1",
    title: "Rēķinu skaitītājs bez ifMatch",
    summary:
      "invoice-year-sequence.json tiek lasīts, inkrementēts un rakstīts ar allowOverwrite bez optimistiskas bloķēšanas. Vienlaicīgi izsniegumi var dublēt numurus.",
    locations: ["lib/invoice-counter.ts"],
  },
  {
    id: "p1-iriss-pasutijumi-lww",
    priority: "P1",
    title: "IRISS pasūtījumu Blob last-write-wins",
    summary:
      "iriss-pasutijumi ieraksta JSON ar allowOverwrite bez ifMatch. Divi operatori var pārrakstīt viens otra izmaiņas (ir atsevišķi per-id backupi, bet nav CAS).",
    locations: ["lib/iriss-pasutijumi-store.ts"],
  },
  {
    id: "p1-nightly-json-only",
    priority: "P1",
    title: "Nakts backup bez binārajiem",
    summary:
      "Dienas snapshot nesatur rēķinu PDF, avotu PDF, admin foto. Pilnai atjaunošanai vajag admin:backup-full vai manuālu Blob lejupielādi.",
    locations: ["lib/admin-drafts-daily-backup.ts", "docs/backup-restore.md"],
  },
  {
    id: "p1-csp-stats-rmw",
    priority: "P1",
    title: "CSP Blob skaitītājs bez CAS",
    summary:
      "Kad nav Redis, CSP pārskati glabājas dienas JSON ar read-modify-write un allowOverwrite. Kods atzīst, ka skaits var būt aptuvens.",
    locations: ["lib/csp-report-store.ts"],
  },
  {
    id: "p2-site-stats-rmw",
    priority: "P2",
    title: "Mājas lapas statistika bez CAS",
    summary:
      "site-stats (VIN pārbaudes, Business poga, reklāmas) dienas JSON: lasīt-pieskaitīt-rakstīt. Pie plūsmas var pazust atsevišķi +1; nav pirkuma patiesība.",
    locations: ["lib/vin-check-stats-store.ts", "lib/business-poga-stats-store.ts", "lib/admin-ad-spend-store.ts"],
  },
  {
    id: "p2-blog-stats-rmw",
    priority: "P2",
    title: "Blogs un skatījumi bez CAS",
    summary:
      "blog-posts, blog-comments, blog-views Blob JSON ar allowOverwrite. Konkurējoši admini reti, bet nav compare-and-swap.",
    locations: ["lib/blog/post-store.ts", "lib/blog/comment-store.ts", "lib/blog/view-store.ts"],
  },
  {
    id: "p2-dealer-kb-rmw",
    priority: "P2",
    title: "Dīlera KB observations bez CAS",
    summary:
      "dealer_coverage/observations.json un kb.json tiek pārrakstīti bez ifMatch. Zināšanu bāze atjaunojama no repo baseline un pasūtījumiem, bet live novērojumi var tikt zaudēti konfliktā.",
    locations: ["lib/dealer-coverage-kb-store.ts"],
  },
  {
    id: "p2-vin-scan-cache-ttl",
    priority: "P2",
    title: "VIN SCAN kešs ar TTL",
    summary:
      "vin-scans Blob/faili ir kešs, ne pasūtījumu avots. TTL un pārrakstīšana ir apzināta; zudums tikai palielina API izmaksas.",
    locations: ["lib/vin-scan/store.ts", "lib/vin-scan/source-ttl.ts"],
  },
  {
    id: "p2-redis-ephemeral",
    priority: "P2",
    title: "Redis/KV nav biznesa avots",
    summary:
      "Upstash/Vercel KV: rate limit skaitītāji un CSP (ja ieslēgts). Tukšošana atjauno limitus un CSP statistikui; pasūtījumi neiet cauri KV.",
    locations: ["lib/rate-limit.ts", "lib/csp-report-store.ts"],
  },
  {
    id: "p2-dropbox-optional",
    priority: "P2",
    title: "Dropbox nav automātiska visu datu spogulis",
    summary:
      "Dropbox: admin:backup-full (manuāli), pasūtījumu mapes, autoparka STOCK doc. Bez Nila rutīnas PRO dati var palikt tikai Blob.",
    locations: ["scripts/admin-full-backup.mjs", "lib/order-dropbox.ts", "docs/backup-restore.md"],
  },
  {
    id: "p2-client-localstorage",
    priority: "P2",
    title: "Admin localStorage nav servera patiesība",
    summary:
      "Darba vieta glabā rezerves kopijas pārlūkā; servera Blob ir autoritatīvs. localStorage dzēšana neaizstāj backup, bet palīdz incidentos.",
    locations: ["lib/admin-workspace-local-restore.ts"],
  },
  {
    id: "p2-presence-ttl",
    priority: "P2",
    title: "Klātbūtne un īslaicīgi Blob indeksi",
    summary:
      "admin-order-presence, cron dedupe, webhook dedupe u.c. ir īslaicīgi vai atjaunojami. Zudums ir operatīvs, ne vēsturējs.",
    locations: ["lib/admin-order-presence-store.ts", "lib/cron-notify-dedupe-store.ts", "lib/stripe-webhook-dedupe-store.ts"],
  },
  {
    id: "p2-hard-delete-blob",
    priority: "P2",
    title: "Blob del bez soft delete",
    summary:
      "Daudzās vietās @vercel/blob del dzēš neatgriezeniski (foto, keši, quick-eval). Nav globāla atkritnes; atjaunošana tikai no backup.",
    locations: ["lib/admin-source-block-photo-store.ts", "lib/quick-eval-store.ts", "lib/iriss-pavadzimes-store.ts"],
  },
  {
    id: "p2-flags-index-stale-ok",
    priority: "P2",
    title: "Kešoti indeksi drīkst novecot",
    summary:
      "orders_flags_index un līdzīgi faili dokumentēti kā atjaunojami keši. Zudums palēnina admin, bet melnraksti paliek avotā.",
    locations: ["lib/admin-orders-flags-index-store.ts", "lib/admin-dashboard-draft-index.ts"],
  },
] as const;

export const DATA_DURABILITY_KNOWN_DEBT_COUNT = DATA_DURABILITY_KNOWN_DEBT.length;

export const DATA_DURABILITY_P1_COUNT = DATA_DURABILITY_KNOWN_DEBT.filter((d) => d.priority === "P1").length;

export const DATA_DURABILITY_P2_COUNT = DATA_DURABILITY_KNOWN_DEBT.filter((d) => d.priority === "P2").length;