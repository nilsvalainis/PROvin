# PROVIN drošības audits (2026-12)

Veikts: Cloud Agent (Cursor Composer 2.5), uzdevums no koordinatora (Claude galvenais).  
Apjoms: `app/api/**`, `relay/**`, repozitorija faili un īsa git vēstures pārbaude.  
Ierobežojumi: nav merge/deploy, nav maksas API izsaukumu, PDF ģenerēšanas kods tikai lasīts (nav labojumu).

## Kopsavilkums

Kritisku atvērtu admin vai webhook caurumu nav konstatēts: `/api/admin/*` ir aizsargāts ar Edge vārtiem un sesiju, Stripe webhook pārbauda parakstu, cron maršruti prasa `Bearer` noslēpumu (vai atgriež 503, ja noslēpums nav konfigurēts). Relejos URL ir whitelistēti (SSRF riska samazināšana).

Galvenie uzlabojamie punkti: publiskā repozitorija datu failos ir īsti VIN; daži IRISS cron maršruti izmantoja nestabīgu `===` Bearer salīdzinājumu (labots atsevišķā PR); daļai publisko un tokena maršrutu nav IP rate limit (aizsardzība paļaujas uz noslēpumu vai tokeniem).

## Metodoloģija

- Pārskatīti visi `app/api/**/route.ts` (432 maršruti), `middleware.ts`, `lib/admin-api-gate.ts`, `lib/cron-bearer.ts`.
- Automātiski: `lib/admin-api-auth-guard.test.ts` (admin handler sesijas pārbaudes), esošie vitest par cron/Stripe.
- Releji: `validSourceUrl`, `validDetailUrl`, hosta regex, health Bearer (`relay/provin-listings/lib/health-auth.mjs`).
- Secrets: `rg` pa repozitoriju (`sk_live`, `whsec_`, privātas atslēgas), `git log -G` par Stripe atslēgu paraugiem vēsturē.
- Nav palaists ārējs secret scanner (Trufflehog/Gitleaks) - manuāla heuristika.

## Prioritāšu tabula

| Prioritāte | Atklājums | Vieta | Statuss |
|------------|-----------|-------|---------|
| Augsts | Īsti VIN publiskā gitā | `data/iriss-logistics-punkti.json` | Jāizlemj koordinatoram |
| Vidējs | Nestabīgs cron Bearer salīdzinājums | `app/api/cron/iriss-*` (3 maršruti) | Labots PR |
| Vidējs | `csp-report` bez rate limit | `app/api/csp-report/route.ts` | Ieteikums |
| Vidējs | Viena `CRON_SECRET` daudziem cron | Vercel env / arhitektūra | Jāizlemj |
| Zems | Lokālā dev parole kodā | `lib/admin-auth.ts` (`provin-local-dev`, tikai ne-prod) | Pieņemams |
| Zems | Dropbox webhook GET challenge bez paraksta | `app/api/webhooks/dropbox-pavadzimes/route.ts` | Dropbox standarts |
| Zems | Operatīvie e-pasti dokumentācijā | `docs/komandu-zinojumi.md` | Pārskatīt redakciju |

## Detalizēti secinājumi

### 1. Admin API (`/api/admin/**`)

**Secinājums: labi.**

- `middleware.ts` izsauc `decideAdminApiGate` visiem `/api/admin/*` (izņēmumi: login/logout, staff publiskie ceļi - sk. `lib/admin-api-gate.ts`).
- Papildus handleros ir `getAdminSession`, `requireAdminOnlyApi`, `getAdminOrStaffActor` u.c.
- Regression tests: `lib/admin-api-auth-guard.test.ts`.
- CSRF: nesafe metodēm tiek pārbaudīts `Origin` (partner API līdzīgi).

**Novirzes:** nav kritisku. Dažos maršrutos ir dubultā pārbaude (middleware + handler) - tas ir drošības pozitīvs.

### 2. Cron (`/api/cron/**`)

**Secinājums: kopumā labi.**

Visi 28 cron maršruti pārbauda `Authorization: Bearer` pret `CRON_SECRET` vai projekta specifiskiem noslēpumiem (`ADMIN_*_CRON_SECRET`). Ja noslēpumu nav, lielākā daļa atgriež `503 missing_cron_secret` (nevis atver ceļu).

**Atklājums (vidējs):** trīs IRISS listings/marketplace cron maršruti salīdzināja `auth === \`Bearer ${secret}\`` bez `timingSafeEqual`, atšķirībā no `lib/cron-bearer.ts`. Tas ļauj teorētisku laika analīzes uzbrukumu uz cron noslēpumu (praktiski grūti caur Vercel, bet neatbilst projekta kanonam).

**Labojums:** atsevišķā PR - `lib/iriss-listings-cron-gate.ts` + trīs maršruti.

### 3. Webhook un relay callback

| Maršruts | Autentifikācija | Komentārs |
|----------|-----------------|-----------|
| `app/api/webhooks/stripe/route.ts` | `stripe.webhooks.constructEvent` | OK |
| `app/api/webhooks/dropbox-pavadzimes/route.ts` | `X-Dropbox-Signature` POST; GET challenge | OK |
| `app/api/traficom/relay-callback/route.ts` | Bearer `TRAFICOM_RELAY_TOKEN` | OK + ievades validācija |
| `app/api/autodna/relay-callback/route.ts` | Bearer token | OK |
| `app/api/carvertical/relay-callback/route.ts` | Bearer token | OK |
| `app/api/ecsdd/relay-callback/route.ts` | Bearer token | OK |
| `app/api/ltab/relay-callback/route.ts` | Bearer token | OK |
| `app/api/ctr/ingest/route.ts` | `CTR_INGEST_TOKEN` (min 24 zīmes) | OK, nav IP rate limit |
| `app/api/ecsdd/pdf-inbox/route.ts` | `CSDD_PDF_INBOX_TOKEN` | OK |
| `app/api/carfax/pdf-inbox/route.ts` | tas pats inbox tokens | OK |
| `app/api/carvertical/login-code/route.ts` | inbox tokens | OK |
| `app/api/iriss/csdd-registrs/route.ts` | `IRISS_CSDD_REGISTRS_TOKEN` | OK |
| `app/api/iriss/aivars/**` | `IRISS_AIVARS_API_TOKEN` | OK |
| `app/api/ecsdd/paid-sms/route.ts` | `ECSDD_PAID_API_TOKEN` | OK |

### 4. Publiskie maršruti un rate limiting

**Checkout, partner auth, admin login, VIN dekoders, listing-peek, operator-order** u.c. izmanto `checkRateLimit` (Redis vai memory).

**Tokena/Bearer maršruti** (CTR ingest, ECSDD, IRISS relay) apzināti bez IP limita - piekļuve tik ar noslēpumu.

**Ieteikums (vidējs):** `POST /api/csp-report` - tikai izmēra griesti, bez IP rate limit; iespējama žurnāla spamošana. Pievienot vieglo limiti pa IP.

**Ieteikums (zems):** `b2b-demo/*` daļa maršrutu paļaujas uz sesiju bez IP limita (login/bootstrap ir limitēti).

### 5. Ievades validācija

- Pasūtījumi: `lib/order-field-validation.ts` (VIN, e-pasts, tālrunis, sludinājuma URL).
- Relay callback: session ref caur `isSafeOrderDraftSessionId`, string garumu griesti, JSON izmērs.
- Admin Google OAuth: `sanitizeAdminNextPath` (open redirect tests `lib/admin-google-oidc.test.ts`).
- Open redirect: `izvele/[token]` redirect tikai uz `auctionArchivePublicPath` uz to pašu hostu.

### 6. SSRF un open redirect (`relay/`)

**Secinājums: kontrolēts.**

- `relay/provin-listings/server.mjs`: `validSourceUrl` - tikai `https` un whitelistēti hosti (openlane, auto1, autobid, ecarstrade).
- `relay/provin-listings/lib/detail-page.mjs`: `validDetailUrl` ar platformas `hostRe`.
- Traficom/LTAB/eCSDD: navigācija tik uz zināmiem valsts portālu hostiem (`isTraficomHost`, `isLtabHost`, `isEcsddHost`).
- `relay/provin-mnt/server.mjs`: 2captcha izsaukumi fiksēti uz `2captcha.com`, ne uz lietotāja URL.
- Health: bez tokena tikai `{ ok: true }` (`health-auth.mjs`).

**Koordinēšanai:** releji joprojām ir spēcīga iekšējā pilnvara (Playwright, sesijas). Hetzner tīkla/firewall slānis nav šī audita daļa.

### 7. Secrets un personas dati repozitorijā

**Pašreizējie faili:**

- Nav atrastas īstas Stripe/API atslēgas commitos (tikai `sk_test_...` vietturi `.env.example` un `DEPLOY.md`).
- `lib/admin-auth.ts`: `DEV_FALLBACK_PASSWORD = "provin-local-dev"` - tikai ja `NODE_ENV` / `VERCEL_ENV` nav production.
- Testos paroles tipa `Salon8xx`, `provin-local-dev` - testa dati.

**Augsts - VIN publiskā `data/`:**

- `data/iriss-logistics-punkti.json` satur daudzus 17 simbolu VIN (loģistikas punkti). Repozitorijs ir publisks - tas ir transportlīdzekļu identifikators repozitorijā bez klienta e-pasta, bet joprojām sensitīvs kontekstā.
- **Koordinatora lēmums:** anonimizēt / iznest no git / pārvietot uz privātu Blob vai aizstāt ar sintētiskiem VIN fixture.

**Git vēsture:**

- `git log -G 'sk_live_'` atgriež tikai dokumentācijas commitus ar vietturiem, ne īstas atslēgas.
- Nav veikta pilna vēstures tīrīšana (BFG). Ja kadreiz bija nejauši commitota atslēga, ārējs scanner to varētu atrast labāk.

### 8. PDF un cita neaiztikta koda teritorija

Servera PDF maršruti (`app/api/admin/**/pdf*`, invoice download u.c.) izmanto sesijas/tokenus - nav atvērtu ceļu bez autentifikācijas. PDF renderēšanas bibliotēkas nav mainītas (saskaņā ar uzdevumu).

## Veiktie labojumi (atsevišķā PR)

- IRISS listings/marketplace cron: vienots `irissListingsCronGate` ar `timingSafeEqual` caur `cronSecretGate`.
- Vitest: `lib/iriss-listings-cron-gate.test.ts`.

## Koordinēšanai (nav automātiski labots)

1. **VIN `data/iriss-logistics-punkti.json`** - vai drīkst palikt publiski, vai jāanonimizē.
2. **`CRON_SECRET` blast radius** - viens noslēpums daudziem cron; opcija: atsevišķi noslēpumi un Vercel cron konfigurācijas sadalījums.
3. **`csp-report` rate limit** - pievienot vai atstāt kā ir (zems risks).
4. **Releju deploy un tīkla piekļuve** - SSH, Bearer tokeni env failos Hetzner; ārpus Next.js repozitorija.
5. **Secret scanning CI** - pievienot Gitleaks/Trufflehog GitHub Actions (preventīvi).

## Pārbaudes komandas (atkārtošanai)

```bash
npx tsc --noEmit
npx eslint .
npx vitest run lib/admin-api-auth-guard.test.ts lib/iriss-listings-cron-gate.test.ts lib/admin-session-token.test.ts lib/cron-bearer.ts
```

## Modeļa piezīme

Šo atskaiti un koda pārskatu veica **Cursor Composer 2.5** (Cloud Agent).