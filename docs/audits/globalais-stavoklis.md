# Audits: moduļu līmeņa stāvoklis un atmiņa (serverless / Vercel Fluid)

**Datums:** 2025-12-04  
**Apjoms:** PROVIN + IRISS (`lib/`, atsevišķi `relay/` atzīmes), Next.js uz Vercel Fluid compute (viena instances process apkalpo daudzus pieprasījumus secīgi vai paralēli).  
**Šis solis:** tikai dokumentācija un testi; produkta koda labojumi nav iekļauti.

## Kopsavilkums

| Prioritāte | Skaits | Īsumā |
|-----------|--------|--------|
| P1 | 2 | Paralēla pieprasījumu korupcija vai netīra klātbūtne bez Blob |
| P2 | 7 | Kešu/Map augšana bez LRU, vecs stāvoklis starp pieprasījumiem, lieli buferi |
| P3 | 2 | Neliels tehniskais parāds, apzināti singletoni |

Vitest harness: `lib/global-state-audit.test.ts` (uzvedības testi + `it.todo` zināmajam parādam). Konstante `GLOBAL_STATE_KNOWN_DEBT_COUNT` jāsaskan ar `it.todo` skaitu.

## Metodika

- Meklēts: moduļa `const`/`let` ar `Map`/`Set`/masīviem, `setInterval`/`setTimeout` serverī, singleton klienti, failu/Redis fallback atmiņa.
- Izslēgts: nemainīgi `Set`/`Map` ar fiksētu saturu, testu `vi.hoisted` atmiņa, `AsyncLocalStorage` (piem. VIN SCAN releja dedupe).
- Katram atradumam: fails/rinda, risks Fluid vidē, ieteikums.

---

## P1

### 1. ASV VinAudit parsers: kopīgs `pendingEurNotes` buferis

| | |
|---|---|
| **Vieta** | `lib/asv-vinaudit-parse.ts` r. 84-94, 457, 515 |
| **Risks** | Divi `parseVinauditPayload()` vienā instances procesā var pārklāties: `pendingEurNotes.length = 0` un `push` nav aizsargāti. EUR konversijas piezīmes var nonākt nepareizā atskaitē. |
| **Ieteikums** | Lokāls masīvs parse funkcijas ietvarā vai `AsyncLocalStorage`; tests: paralēls parse ar atšķirīgiem USD laukiem. |

### 2. Pasūtījuma klātbūtne: atmiņas fallback bez sesiju tīrīšanas

| | |
|---|---|
| **Vieta** | `lib/admin-order-presence-store.ts` r. 25-26, 109-112 |
| **Risks** | Ja `PresenceBlobConfig` ir `null` (nav Blob), `memory` `Map` aug ar katru jauno `sessionId` un netiek retināts (tikai ieraksti `doc` iekšienē tiek trimoti). Ilgstoši dzīva instance = lieka RAM un sens klātbūtnes stāvoklis. |
| **Ieteikums** | Produkcijā vienmēr Blob; fallback: LRU/TTL uz `sessionId` atslēgām vai atteikšanās no atmiņas režīma. |

---

## P2

### 3. Stripe admin keši: `detailCache` / `metaCache` bez izmēra griesta

| | |
|---|---|
| **Vieta** | `lib/admin-stripe-cache.ts` r. 27-30, 77-107 |
| **Risks** | Ieraksts dzīvīgs līdz atkārtotai piekļuvei (TTL tikai lasīšanā); reti lietotas sesijas paliek atmiņā ar `AdminOrderDetail` (e-pasts, VIN u.c.). Nav starp-tenant B2B, bet operators redz kešu starp admin pieprasījumiem uz vienas instances. |
| **Ieteikums** | Periodisks LRU vai maks. atslēgu skaits; `invalidateStripeSessionCache` jau eksistē pēc rakstīšanas. |

### 4. Pasūtījuma melnrakstu kešs: `draftCache` bez LRU

| | |
|---|---|
| **Vieta** | `lib/admin-order-draft-cache.ts` r. 12-47 |
| **Risks** | Tāds pats kā Stripe detail: neierobežots unikālu `sessionId` skaits uz instances. |
| **Ieteikums** | LRU + TTL, jau ir `invalidateOrderDraftCache`. |

### 5. AI pasūtījuma konteksts: `orderContextCache` bez novecojušu atslēgu tīrīšanas

| | |
|---|---|
| **Vieta** | `lib/admin-ai-order-context.ts` r. 424-425, 528-548 |
| **Risks** | Hash atslēgas ar pilnu payload; pēc TTL ieraksts paliek `Map` līdz pārpildījumam. Satur iekšējos komentārus un avotu kopsavilkumus (operatora dati RAM). |
| **Ieteikums** | Prune pie `set`, maks. N ieraksti, vai īsāks TTL + periodiska tīrība. |

### 6. B2B partneru kopējais `readCache` (3 s)

| | |
|---|---|
| **Vieta** | `lib/b2b-partner-store.ts` r. 87-104 |
| **Risks** | Viens kešots `B2bPartnerDoc` visiem pieprasījumiem uz instances: nav datu noplūdes starp partneriem (lasīts kopīgs JSON), bet 3 s var atgriezt novecojušu sarakstu pēc cita pieprasījuma rakstīšanas. |
| **Ieteikums** | Īsāks TTL write ceļā (jau `readCache = null` mutate), vai kešs tikai read-only API bez blakus rakstīšanas. |

### 7. Piedāvājuma avota bildes: `listings` `Map` bez griesta

| | |
|---|---|
| **Vieta** | `lib/iriss-offer-source.ts` r. 31-33, 84-98 |
| **Risks** | `thumbs` ir `THUMB_CACHE_MAX` (800); `listings` aug ar katru jaunu `offerSourceRefString`. Lieli `Buffer` tikai thumbs kešā. |
| **Ieteikums** | LRU uz `listings` (līdzīgi thumbs). |

### 8. Stripe webhook dedupe: atmiņas `memory` bez retināšanas

| | |
|---|---|
| **Vieta** | `lib/stripe-webhook-dedupe-store.ts` r. 21-33, 62 |
| **Risks** | Ar Blob tokenu katrs `eventId` tiek arī `memorySet`; `Map` netiek tīrīta pēc TTL. Ilgā dzīvē instance uzkrāj event atslēgas. |
| **Ieteikums** | TTL prune vai nekešot atmiņā, ja Blob ir avots. |

### 9. VIN fetch / VIN SCAN dedupe: `slots` pēc TTL paliek `Map`

| | |
|---|---|
| **Vieta** | `lib/vin-fetch-dedupe.ts` r. 10-25; `lib/order-vin-scan-run-decision.ts` r. 8-50 |
| **Risks** | Atslēgas tiek dzēstas pabeigšanā; iestrēgušas / vairs neizsauktas atslēgas paliek. Parasti zems apjoms. |
| **Ieteikums** | Periodiski dzēst `now - at > ttlMs`. |

---

## P3

### 10. Rate limit atmiņa: apzināts fallback

| | |
|---|---|
| **Vieta** | `lib/rate-limit-memory.ts` r. 8-24, 32-48 |
| **Risks** | `MAX_KEYS = 3000` un `pruneStale` ir; starp instances limiti nav kopīgi. Dokumentēts. |
| **Ieteikums** | Uzturēt Redis/KV kā primāro (sk. infrastruktūras lēmumu zemāk). |

### 11. Proxy `ProxyAgent` kešs

| | |
|---|---|
| **Vieta** | `lib/autodna-api.ts` r. 98-107; `lib/vin-sources/http.ts` r. 30 |
| **Risks** | Viens agents uz proxy URL (labs veiktspējai). Ne glabā lietotāja stāvokli. |
| **Ieteikums** | Nav obligāti mainīt. |

---

## Labi modeļi (atsauce)

| Vieta | Kas darbojas |
|-------|----------------|
| `lib/rate-limit-memory.ts` | `MAX_KEYS` + stale prune |
| `lib/iriss-listing-order-gate.ts` r. 43 | `pairCache.size > 2000` → `clear()` |
| `lib/vin-sources/tjekbil-map.ts` r. 746 | `rawDerivedCache.size > 16` → `clear()` |
| `lib/order-photo-dropbox.ts` r. 234 | `savedMemo.size > 200` → FIFO delete |
| `lib/iriss-offer-source.ts` r. 103-107 | thumbs ar `THUMB_CACHE_MAX` |
| `lib/vin-scan/listings-page-relay.ts` r. 63-67 | releja dedupe caur `AsyncLocalStorage` |
| `lib/admin-order-presence-store.ts` | Blob ceļš + `prunePresenceFiles` |

---

## Nav servera globālā stāvokļa (pakārtoti)

- **`lib/admin-ui-open-memory.ts`** - importē tikai no `"use client"` admin komponentēm; atslēga `sessionId::id`. Risks galvenokārt neierobežota `Map` izmēra (P2), nevis starp-lietotāju noplūde SSR (modulis nav `app/` server route).
- **`lib/admin-workspace-persist-client.ts`** - pārlūka cilnes `Map` pa `sessionId`; nav kopīgs ar citām ierīcēm.
- **Fontu `interFontBytesCache`** - nemainīgi bytes; pieņemams singleton.

---

## Infrastruktūra (lēmums)

| Jautājums | Konteksts |
|-----------|-----------|
| Rate limit: tikai Redis/KV vs atmiņa | `lib/rate-limit.ts` fallback uz `rate-limit-memory`; Fluid šķēršanos instances. |
| Klātbūtne: aizliegt atmiņas režīmu prod | `BLOB_READ_WRITE_TOKEN` un `recordOrderPresence` ar `cfg`. |
| Admin kešu politika | Vienots LRU/TTL slānis Stripe + draft + AI kontekstam. |

---

## Saistītie testi

- `lib/global-state-audit.test.ts` - izolācija, griesti, zināmais parāds (`it.todo`).
- Esošie: `lib/rate-limit.test.ts`, `lib/admin-order-presence-store.test.ts`, `lib/test-admin-stripe-cache.test.ts`, `lib/iriss-listing-order-gate.test.ts`.

## Nākamais solis (ārpus šī PR)

1. P1 labojumi (VinAudit buferis, presence fallback).  
2. Kopīgs kešu util (`maxEntries`, `ttlPrune`) P2 moduļiem.  
3. Pēc izmaiņām: samazināt `GLOBAL_STATE_KNOWN_DEBT_COUNT` un noņemt atbilstošos `it.todo`.