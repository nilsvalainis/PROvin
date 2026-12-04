# Server Actions un Server Components drošības audits

Datums: 2026-12-04 (atjaunināts tajā pašā PR). Apjoms: PROVIN/IRISS monorepo. 1. solis: audits + testi; 2. solis: SA-01 un `safeBack`/id validācija kodā.

Metode: statiska meklēšana pēc `"use server"`, lasīšana katram eksportam, salīdzinājums ar `/api/admin/*` CSRF/sesijas paraugiem (`lib/admin-api-gate.ts`), Server Component props ceļš uz `"use client"` komponentēm, `import "server-only"` robežas.

## 1. Inventārs: `"use server"`

| Fails | Eksportētās darbības | Palīgfunkcijas failā |
| --- | --- | --- |
| `app/admin/(dashboard)/atras-vertesanas/actions.ts` | `setQuickEvalStatus`, `saveQuickEvalContact` | `requireAdminSessionOrRedirect` (neeksportēta) |
| `lib/admin-server-action-gate.ts` | (nav Server Action) | `safeAdminRelativeBack`, `adminLoginRedirectTarget`, `isSafeAdminRelativePath` |

Repozitorijā ir **viens** fails ar `"use server"`. Citas mutācijas iet caur `app/api/**` Route Handlers vai klienta `fetch`.

## 2. Server Actions: atradumi

| ID | Smagums | Vieta | Apraksts | Ieteikums |
| --- | --- | --- | --- | --- |
| SA-01 | ~~P2~~ **Atrisināts** | `actions.ts`, `lib/admin-server-action-gate.ts` | Be sesijas: `redirect(adminLoginRedirectTarget(...))` uz `/admin/login?next=...`, kā `requireAdminPage`. Mutācija nenotiek. | Uzturēt šo paraugu jaunām darbībām. |
| SA-02 | P2 (lēmums) | `next.config.ts` 107-109 | `experimental.serverActions` satur tikai `bodySizeLimit`; nav `allowedOrigins`. Paļaujamies uz Next.js **same-origin** noklusējumu Server Action POST. | `it.todo` «lēmums Claude/Nils» eksplicītam `allowedOrigins` sarakstam; `next.config` šajā PR nemainīts. |
| SA-03 | P3 | `actions.ts` 16-24 | Tikai bināra admin sesija; nav staff lomu šķiedras (atšķirībā no `decideAdminPageAccess` lapām). Šodien atbilst admin-only funkcijai. | Ja staff kadreiz iegūs šīs darbības, pievienot to pašu lomu vārtu, ko API. |
| SA-04 | P3 | `actions.ts` 18-21 | ID pēc `FormData` bez tenant; jebkurš ar derīgu admin sesiju var mainīt jebkuru peek `id` (paredzēts admin konsolē, nav B2B izolācijas). | Atstāt; opcijā audit log ar actor. |
| SA-05 | ~~P3~~ **Pastiprināts** | `lib/admin-server-action-gate.ts` | `safeAdminRelativeBack`: tikai relatīvi `/admin...` ceļi; bloķē `//`, `\\`, `..`, shēmas. Peek `id` validācija: `isSafeListingPeekId` (UUID). | Testi: `lib/admin-server-action-gate.test.ts`, `lib/server-actions-security-audit.test.ts`. |
| SA-06 | P3 | `actions.ts` 21-22, 35-37 | `revalidatePath` / `redirect` izpildās tikai pēc veiksmīgas sesijas pārbaudes (izņemot invalid input redirect ar sesiju). | OK. |

### SA-01 / SA-02 detaļa

`setQuickEvalStatus` un `saveQuickEvalContact` sākumā izsauc `requireAdminSessionOrRedirect`, kas bez sesijas `redirect` uz login ar drošu `next` parametru. Tas **neļauj** neautentificētai sesijai izsaukt store mutācijas vai `revalidatePath` (sk. `lib/server-actions-security-audit.test.ts`).

Salīdzinājums: `middleware.ts` + `decideAdminApiGate` liek POST uz `/api/admin/*` noraidīt bez sesijas un pārbauda `Origin` riskainām metodēm (`lib/admin-api-gate.test.ts`). Server Actions **neiet** caur šo middleware ceļu; aizsardzība ir funkcijas iekšējā `getAdminSession()` + Next.js Server Action CSRF (Origin / SameSite).

## 3. Server Components un props serializācija

Pārskatīti tipiski «jutīgie» ceļi:

| Modelis | Piemērs | Secinājums |
| --- | --- | --- |
| B2B partneris uz klientu | `app/admin/(dashboard)/partneri/[id]/page.tsx` 43, 89 | `toPublicPartner(record)` pirms `AdminB2bPartnerEditForm`; `passwordHash` netiek nodots (arī `lib/b2b-partner-account.test.ts`). |
| IRISS piedāvājums staff | `app/admin/iriss/piedavajumi/[id]/page.tsx` | `irissPdForViewer(rec, viewer)` maskē iekšējās cenas/piezīmes staff skatam (`lib/iriss-piedavajumi-staff.ts`). |
| B2B demo lietotāji | `app/b2b-demo/users/page.tsx` | `listB2bDemoTenantUsers` atgriež `B2bDemoUserPublic[]` bez `passwordHash`. |
| Publiska Business saite | `app/b/[token]/page.tsx` 73-82 | Uz klientu tikai `{ partnerName, partnerLogoOnDarkUrl, ... }`, ne pilns `B2bPartnerRecord`. |
| Admin pasūtījumu saraksts | `app/admin/(dashboard)/dashboard/page.tsx` 149 | `adminNote` admin lapā pēc `requireAdminPage` - paredzēts operatoram, ne publiskai lapai. |

Nav konstatēts P1/P2 gadījums, kur Server Component tieši serializē `passwordHash`, sesijas noslēpumu vai sveša tenant pilnu ierakstu uz publisku `"use client"` lapu.

**P3 (architektūra):** daudzas admin Server Component lapas ielādē pilnus store ierakstus serverī un nodošanā atlasi laukus manuāli. Ja kāds jauns lauks tiks pievienots tipam un nodots uz klientu bez `toPublic*`, risks atgriežas. Ieteikums: turpināt `toPublicPartner` / `irissPdForViewer` paraugu.

**P3 (robeža):** `components/home/HomeRiskAuditGuideSection.tsx` importē `listing-peek-store` (`server-only`), bet pats ir Server Component; uz `"use client"` `HomeRiskAuditGuide` tiek nodots tikai `queuePaused: boolean`.

## 4. `server-only`

Vairāki simti `lib/**` moduļu ar `import "server-only"`. Vitest aizvieto to ar `lib/test-empty-server-only.ts` (`vitest.config.ts`). CLI skripti lieto `scripts/stub-server-only.mjs`.

Nav konstatēts `components/**/*.tsx` ar `"use client"`, kas tieši importē zināmus `*-store.ts` ar `server-only` (automātiska pārbaude testā skatās tikai uz skaidriem importiem no `b2b-partner-store` / `admin-auth`).

## 5. CSRF un Origin

| Mehānisms | Kur | Piezīme |
| --- | --- | --- |
| Admin API POST CSRF | `middleware.ts`, `decideAdminApiGate`, `decidePartnerApiCsrf` | Origin / forwarded host salīdzinājums ar publisko site origin |
| Server Actions | Next.js iebūvētā POST forma | Same-origin noklusējums; eksplicīts `allowedOrigins` atlikts uz lēmumu (SA-02) |
| Admin sīkdatne | `httpOnly`, `sameSite: "lax"` | `lib/admin-auth.ts` |

## 6. Testi un parāds

Failā `lib/server-actions-security-audit.test.ts`:

- Reāli izsauc `setQuickEvalStatus` / `saveQuickEvalContact` ar mock sesiju un bez tās.
- Inventāra asserts: viens `"use server"` fails, zināmas darbības.
- `it.todo` atlikušajiem P1/P2 / lēmumiem; konstante `SERVER_ACTIONS_KNOWN_DEBT_COUNT` jāsaskan ar **P1/P2** `it.todo` skaitu.

Pašreizējā parāda skaits: **1** (tikai SA-02 `allowedOrigins` lēmums). P1: **0**. SA-01 **izlabots** šajā PR.

## 7. Nākamie soļi (ārpus šī PR)

- SA-02: pēc Claude/Nils lēmuma pievienot `allowedOrigins`, ja vajag vairākus hostus.
- Ja pievienos jaunas Server Actions, obligāta: `requireAdminSessionOrRedirect` vai ekvivalents, loma, ievades validācija, IDOR pārbaude, `safeAdminRelativeBack`, reģistrācija šajā dokumentā.