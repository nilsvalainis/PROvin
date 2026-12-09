# Web push / service worker un klienta krātuves drošības audits

Datums: 2026-12-04. Atjaunināts pēc P1/P2 labojumiem PR #1686.

## Kopsavilkums

| Joma | Testu faili | Parādu reģistrs | Statuss |
|------|-------------|-----------------|--------|
| A) Web push un service worker | `lib/push-sw-security-audit.test.ts`, `lib/admin-push-endpoint-allowlist.test.ts`, `lib/iriss-pwa.test.ts` | `PUSH_SW_KNOWN_DEBT_COUNT = 0` | Allowlist + sūtīšanas filtrs; IRISS HTML netiek kešots |
| B) localStorage / IDB | `lib/client-storage-security-audit.test.ts`, `lib/admin-logout-browser-storage.test.ts` | `CLIENT_STORAGE_KNOWN_DEBT_COUNT = 0` | `adminClientLogout` tīra sensitīvās atslēgas |

Ja mainās `it.todo` skaits, CI liek atjaunināt atbilstošo konstanti.

## A) Web push un service worker

| Kontroles punkts | Rezultāts | Implementācija |
|------------------|-----------|----------------|
| Endpoint allowlist | Obligāts POST | `lib/admin-push-endpoint-allowlist.ts`, `app/api/admin/push/route.ts` |
| Sūtīšana | Izlaiž neatļautos, noņem no krātuves | `lib/admin-push.ts` |
| VAPID privātā atslēga | Tikai serverī | Nemainīts |
| `/admin/sw.js` | Bez fetch keša | Nemainīts |
| IRISS admin HTML | Network-first, **bez** HTML `cache.put` | `public/admin/iriss/sw-core.js` |

Atļautie hosti: `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.notify.windows.com`, `web.push.apple.com`, `*.push.apple.com`.

## B) Klienta krātuve

| Kontroles punkts | Rezultāts | Implementācija |
|------------------|-----------|----------------|
| Logout tīrīšana | Jā | `lib/admin-logout-browser-storage.ts` |
| Logout ceļi | 4 čaulas | `AdminSidebar`, `IrissStaffAppShell`, `IrissLogisticsAppShell`, `IrissMobileMenuHome` |

Tīrāmās localStorage atslēgas (prefiksi): `provin-admin-workspace-v3-`, `provin-admin-workspace-backup-v1-`, `provin-admin-workspace-v2-`, `provin-admin-order-edits-v1-`, `provin-vin-scan-`, `provin-admin-search-recent`, `provin-admin-copilot-chat-v1:`; IndexedDB `provin-admin`.

## Palaišana

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit
npx eslint lib/admin-push-endpoint-allowlist.ts lib/admin-logout-browser-storage.ts lib/push-sw-security-audit.ts lib/push-sw-security-audit.test.ts lib/client-storage-security-audit.ts lib/client-storage-security-audit.test.ts lib/admin-push.ts lib/admin-push-store.ts app/api/admin/push/route.ts
npx vitest run lib/push-sw-security-audit.test.ts lib/client-storage-security-audit.test.ts lib/admin-push-endpoint-allowlist.test.ts lib/admin-logout-browser-storage.test.ts lib/admin-push.test.ts lib/iriss-pwa.test.ts
```