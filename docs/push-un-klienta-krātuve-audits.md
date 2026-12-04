# Web push / service worker un klienta krātuves drošības audits

Datums: 2026-12-04. Produkcijas kods šajā auditā netika labots; tikai Vitest testi un šis dokuments.

## Kopsavilkums

| Joma | Testu fails | Parādu reģistrs | Statuss |
|------|-------------|-----------------|--------|
| A) Web push un service worker | `lib/push-sw-security-audit.test.ts` | `PUSH_SW_KNOWN_DEBT_COUNT` | Daļa apstiprināta; 2 atvērti parādi |
| B) localStorage / sessionStorage / IDB / cookies | `lib/client-storage-security-audit.test.ts` | `CLIENT_STORAGE_KNOWN_DEBT_COUNT` | Daļa apstiprināta; 3 atvērti parādi |

Ja mainās `it.todo` skaits, CI liek atjaunināt atbilstošo konstanti (`lib/push-sw-security-audit.ts` vai `lib/client-storage-security-audit.ts`).

## A) Web push un service worker

| Kontroles punkts | Rezultāts | Pierādījums |
|------------------|-----------|-------------|
| Service worker faili | `/admin/sw.js` (tikai push), `/admin/iriss/sw.js` + `sw-core.js` (kešs + push) | `public/admin/` |
| Subscribe / unsubscribe API | `GET/POST/DELETE /api/admin/push` | `app/api/admin/push/route.ts`, `AdminPushToggle.tsx` |
| VAPID privātā atslēga | Tikai serverī (`admin-push.ts`, env) | Tests: nav klienta komponentē |
| Abonēšana piesaistīta aktoram | `userKey` no `getAdminOrStaffActor` | Mock tests POST/DELETE |
| Sveša endpoint noņemšana | `removeAdminPushSubscriptions(..., onlyUserKey)` | Mock DELETE |
| Push saturs bez e-pasta | VIN tikai astoņās zīmēs | `admin-push-shared` + tests |
| `/admin/sw.js` bez API keša | Nav `fetch` listener | `adminSwMinimalPushOnly` |
| IRISS SW: API/auth network-only | `classifyIrissSwRequest` | Esošs `lib/iriss-pwa.test.ts` + audits |
| Endpoint allowlist pret SSRF | **Parāds P1** | `it.todo` — pieņem jebkurš `https://` |
| IRISS lapu offline kešs un PII | **Parāds P2** | `it.todo` — network-first HTML kešs |

### Atvērtie parādi (A)

| Prioritāte | Apraksts |
|------------|----------|
| P1 | POST `/api/admin/push` nepārbauda, vai `endpoint` pieder zināmiem push servisiem; serveris var sūtīt `web-push` uz patvaļīgu hostu. |
| P2 | IRISS SW `network-first-page` saglabā HTML kešā; offline var parādīties novecojusi admin lapa. |

## B) Klienta krātuve

| Kontroles punkts | Rezultāts | Pierādījums |
|------------------|-----------|-------------|
| Auth tokeni public UI | Nav `localStorage` token glabāšanas | Grep inventārs testā |
| Admin sesijas cookies | HttpOnly servera cookies (logout route) | `app/api/admin/logout/route.ts` |
| Logout tīra pārlūka krātuvi | **Nē** | `logoutRouteClearsBrowserStorage` |
| Darba zona localStorage | `provin-admin-workspace-v3-{sessionId}` | `OrderDetailWorkspace.tsx` |
| VIN SCAN vēsture / kešs | `provin-vin-scan-history-v1`, snapshot atslēgas | `AdminVinScanPanel.tsx` |
| Globālā meklēšana | `provin-admin-search-recent` (VIN, subtitri) | `admin-global-search.ts` |
| Copilot čats | `provin-admin-copilot-chat-v1:{sessionId}` | `AdminOrderCopilotPanel.tsx` |
| IndexedDB portfelis | `lib/admin-portfolio-idb.ts` | Paliek pēc logout |
| Publiska `sessionStorage` | BUJ skats, bloga skaits, userscript versija | Nav admin PII |

### Sensitivitātes klasifikācija (galvenās atslēgas)

Skatīt `CLIENT_STORAGE_KEY_RULES` failā `lib/client-storage-security-audit.ts`.

### Atvērtie parādi (B)

| Prioritāte | Apraksts |
|------------|----------|
| P1 | `/api/admin/logout` netīra `localStorage` / IDB — kopīgā datorā redzami pasūtījumu melnraksti un VIN. |
| P1 | `provin-admin-search-recent` glabā nesen meklētos ierakstus ar VIN un klientu subtitriem. |
| P2 | Copilot čata vēsture paliek `localStorage` pēc iziešanas. |

## Palaišana

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit
npx eslint lib/push-sw-security-audit.ts lib/push-sw-security-audit.test.ts lib/client-storage-security-audit.ts lib/client-storage-security-audit.test.ts
npx vitest run lib/push-sw-security-audit.test.ts lib/client-storage-security-audit.test.ts
```