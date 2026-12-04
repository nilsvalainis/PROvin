# API maršruti bez acīgas statiskas atsauces (2026-12)

Papildinājums `docs/mirusais-kods-2026-12.md` sadaļai (d). **Nekas nav dzēsts** - tikai izpēte.

## Metode

- Sākuma saraksts: 23 `app/api/**/route.ts` no `scripts/dead-code-report.mjs` (nav pilna ceļa virknes `/api/...` kodā).
- Meklēts: `vercel.json` crons, `relay/**`, `public/userscripts/**`, `scripts/**`, `docs/**`, README, dinamiski `fetch(\`/api/...${...}\`)`, `<a href={...}>`, `encodeURIComponent`.
- Nav veikti izsaukumi pret produkciju, Stripe, CSDD vai maksas API.
- Pārliecība: **augsta** (atrasta tieša vai dokumentēta saite), **vidēja** (loģiska saite, bet nav izsaukuma kodā), **zema** (tikai komentārs vai plānots, bet neaktīvs).

## Kopsavilkums (ieteikumi)

| Ieteikums | Skaits | Piezīme |
| --- | ---: | --- |
| Paturēt | 14 | Aktīvs UI, ārējs izsaucējs vai operāciju API |
| Jāpārbauda (Vercel logi / produkcijas izmantošana) | 6 | Mantots, plānots cron, vai manuāla palaišana |
| Dzēst (pēc apstiprinājuma un logiem) | 3 | Aizstāti ar `/api/admin/badges` vai UI noņemts |

## Pilna tabula

| Ceļš | Metodes | Autentifikācija | Ko dara (īsumā) | Kategorija | Pārliecība | Ieteikums |
| --- | --- | --- | --- | --- | --- | --- |
| `/api/admin/b2b-demo/tenants/[tenantId]` | DELETE | Jā: B2B demo platformas admins (`requireB2bDemoPlatformAdmin`) | Dzēš demo tenantu un saistītos Blob datus. | c | Augsta | Paturēt |
| `/api/admin/invoice/[sessionId]/pdf` | GET | Jā: admin/staff sesija (`getAdminSession`) | Atgriež vai ģenerē apmaksāta pasūtījuma PDF rēķinu. | c | Augsta | Paturēt |
| `/api/admin/iriss-autoparks-v2/dropbox-pareizot-saites` | POST | Jā: Autoparks v2 API (`requireAutoparksV2Api`, vešure) | Vienreizējs Dropbox mapju pārsaistīšanas trigeris (`?dryRun=1`). | d | Vidēja | Jāpārbauda logi; paturēt operācijām |
| `/api/admin/iriss-autoparks-v2/main-foto-atiestatit` | POST | Jā: Autoparks v2 API (vešure) | Pārrēķina galvenās bildes (visiem vai `{ carId }`). | d | Vidēja | Jāpārbauda logi; paturēt operācijām |
| `/api/admin/iriss-autoparks-v2/serviss/[id]/rekini/[invoiceId]/ai` | POST | Jā: serviss + `summas` tiesība | Manuāli pārlasa rēķina summu ar AI. | e | Vidēja | Jāpārbauda; AI jau tiek palaists no `.../skenet` (`after()`). Dzēšanas kandidāts |
| `/api/admin/iriss-logistics/autoparks/dropbox-migrate` | POST | Jā: IRISS loģistika, tikai `admin` | Blob uz Dropbox migrācija (dry-run noklusējums). | d | Augsta | Paturēt (dokumentēts `docs/komandu-zinojumi.md`) |
| `/api/admin/iriss-pasutijumi/[id]/generated-document/[docId]` | GET | Jā: IRISS sadaļa Pasūtījumi | Lejupielādē ģenerētu dokumentu (PDF u. c.). | c | Augsta | Paturēt |
| `/api/admin/iriss-pasutijumi/[id]/offer/[offerId]/photo/[attId]` | GET | Jā: IRISS Pasūtījumi | Piedāvājuma pielikuma bilde admin UI. | c | Augsta | Paturēt |
| `/api/admin/iriss-piedavajumi/[id]/foto/[n]` | GET | Jā: IRISS Pasūtījumi | Piedāvājuma sīktēls / pilna bilde. | c | Augsta | Paturēt |
| `/api/admin/listing-peeks/open-count` | GET | Jā: admin sesija | Atgriež atvērto ātro vērtējumu skaitu. | e | Augsta | Dzēst pēc logiem: aizstāj `/api/admin/badges` (`AdminSidebar`, mobilais) |
| `/api/admin/message-templates/[id]/history/[ts]` | GET | Jā: admin sesija | Viena vēstures versijas ieraksts. | e | Augsta | Dzēšanas kandidāts: UI lieto `/history` sarakstu un `.../restore`, ne šo GET |
| `/api/admin/order-draft/seed-from-stripe` | POST | Jā: admin sesija | Aizpilda tukšos melnraksta laukus no Stripe sesijas. | e | Augsta | Dzēšanas kandidāts: nav atsauces kodā (iespējams noņemta UI poga) |
| `/api/admin/orders/active-count` | GET | Jā: admin sesija | Aktīvo pasūtījumu skaits žetonam. | e | Augsta | Dzēst pēc logiem: duplikāts ar `/api/admin/badges` |
| `/api/admin/orders/unread-ids` | GET | Jā: admin sesija | Apmaksāto pasūtījumu ID saraksts (domāts salīdzinājumam ar localStorage). | e | Augsta | Dzēšanas kandidāts: nav atsauces kodā |
| `/api/admin/partners/unseen-count` | GET | Jā: admin sesija | Jauno B2B partneru skaits. | e | Augsta | Dzēst pēc logiem: duplikāts ar `/api/admin/badges` |
| `/api/admin/pkd-commission-invoice/[invoiceId]` | GET, PUT | Jā: admin sesija | PKD komisijas rēķina melnraksta lasīšana / saglabāšana. | c | Augsta | Paturēt (`PkdCommissionInvoiceTool`) |
| `/api/b2b-demo/me` | GET | Jā: B2B demo sesija (`requireB2bDemoActor`) | Atgriež tenant, lietotāju un lomu. | e | Vidēja | Jāpārbauda: lapas servera pusē jau iekļauj actor; nav `fetch` klientā |
| `/api/b2b-demo/orders/[id]/offer/[offerId]/pdf` | GET | Jā: B2B demo sesija | Piedāvājuma PDF demo portālā. | c | Augsta | Paturēt (`B2bDemoOrdersClient` saite) |
| `/api/b2b-demo/orders/[id]/pdf` | GET | Jā: B2B demo sesija | Pasūtījuma PDF demo portālā. | c | Augsta | Paturēt |
| `/api/cron/contradiction-dismissed-digest` | GET | Jā: `Authorization: Bearer CRON_SECRET` | «Nav pretruna» nedēļas kopsavilkums (JSON vai `?format=text`). | d | Vidēja | Jāpārbauda: **nav** `vercel.json` crons; admin līdzvērtīgs `/api/admin/contradiction-feedback/weekly` |
| `/api/ecsdd/paid-sms` | GET, POST | Jā: `Bearer ECSDD_PAID_API_TOKEN` (bez tokna 401) | Īsceļiem / admin auto-SMS: e.csdd SMS saites iegūšana vai viena reize paņemt rindu. | b | Augsta | Paturēt (`relay/provin-ecsdd/README.md`, admin `paid/auto-send` komentārs) |
| `/api/iriss/aivars/ttr` | GET, POST | Jā: `Bearer IRISS_AIVARS_API_TOKEN` (bez konfiga 503) | VPN stop pieprasījums un Hetzner `iriss-vpn-ctl` stāvokļa ziņošana. | b | Augsta | Paturēt (`scripts/iriss-ttr/vpn-ctl.mjs`, `scripts/iriss-ttr/README.md`) |
| `/api/provin-select-consultation` | POST | Daļēji: IP rate limit; nav Turnstile; `isProvinSelectPublic()` šobrīd **false** (404) | Sūta PROVIN SELECT konsultācijas pieteikumu e-pastā (bez Stripe). | e | Augsta | Jāpārbauda / dzēšanas kandidāts: publiskā forma izmanto `/api/checkout` ar `checkoutLine: provin_select` |

### Kategoriju atslēga

- **(a)** `vercel.json` cron (šajā sarakstā tikai `contradiction-dismissed-digest` ir cron formāts, bet nav ieplānots JSON).
- **(b)** Ārējs webhook vai fona process (Stripe nav šajā sarakstā; šeit ECSDD Īsceļi, Hetzner TTR).
- **(c)** Dinamiski konstruēts ceļš UI vai `lib/` (template + `encodeURIComponent`).
- **(d)** Dokumentācija / `scripts/` / manuāla operācija.
- **(e)** Repozitorijā nav atrasts izsaucējs (ieskaitot dinamisko meklēšanu).

## Maršruti kategorijā (e) bez autentifikācijas (drošības risks, ja vēl deployēti)

Šajā 23 maršrutu izlasē **nav neviena** maršruta, kas vienlaikus ir kategorija **(e)** un pilnībā bez autentifikācijas.

| Ceļš | Piezīme |
| --- | --- |
| (nav) | Visi (e) maršruti prasa admin vai B2B demo sesiju, izņemot zemāk. |

**Saistīta piezīme (nav tīrs (e) bez auth):** `/api/provin-select-consultation` - kategorija **(e)** (nav izsaucēja), bet nav «bez auth»: darbojas tikai ar `isProvinSelectPublic() === true`; šobrīd atgriež 404. Ja flags ieslēgs, paliek tikai IP rate limits (bez Turnstile šajā handlerī) - **jānovērtē pirms publiskas atgriešanas** (sk. `docs/audits-2026-10/darba-uzdevums.md` par Turnstile plānu).

Citi ārējie maršruti šajā sarakstā (`ecsdd/paid-sms`, `iriss/aivars/ttr`, `cron/contradiction-dismissed-digest`) **vienmēr** prasa Bearer tokenu.

## Secinājumi

1. Dead-code skripta 23 maršrutu saraksts bija **pārāk konservatīvs**: vismaz 9 maršruti ir aktīvi caur dinamiskām saitēm vai `<a href>`, ko statiskā teksta meklēšana neuzķēra.
2. Četri admin skaitītāju maršruti un `unread-ids` izskatās pēc **mantojuma** pēc `/api/admin/badges` ieviešanas - drošāk dzēst tikai pēc Vercel funkciju logu pārbaudes (30 d.).
3. `contradiction-dismissed-digest` ir gatavs cron handleris, bet **nav** `vercel.json` - vai nu jāpievieno cron, vai jādzēš, lai neuzturētu duplikātu ar admin weekly.
4. Autoparks vienkāršie POST trigeri un `dropbox-migrate` ir **operāciju** API (curl/admin), ne ikdienas UI.

## Nākamā darbība (Nils / komanda)

1. Vercel Production funkciju logi 30 d.: meklēt ceļus `active-count`, `unseen-count`, `open-count`, `unread-ids`, `seed-from-stripe`, `message-templates/.../history/[ts]`, `b2b-demo/me`, `contradiction-dismissed-digest`, `provin-select-consultation`.
2. Ja skaits 0: atsevišķs PR tikai dzēšanai (bez šīs atskaites auto-dzēšanas).
3. Cron: lēmums par `contradiction-dismissed-digest` iekļaušanu `vercel.json` vai dzēšanu.