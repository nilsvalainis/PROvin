# ESLint atlikums (2026-12)

Branch: `cursor/eslint-atlikums-52d8`. Mērķis: droši noņemt brīdinājumus ārpus paralēlajiem PR (#1530 app/api u.c., #1531 admin, #1532 lib, #1544 `react-hooks/exhaustive-deps`).

## Brīdinājumu skaits (`npx eslint .` uz `main` pirms šī PR)

| Noteikums | Pirms |
| --- | ---: |
| `@typescript-eslint/no-unused-vars` | 161 |
| `react-hooks/exhaustive-deps` | 22 |
| `@next/next/no-img-element` | 8 |
| `(null)` neizmantotas `eslint-disable` | 8 |
| `@next/next/no-before-interactive-script-outside-document` | 2 |
| `@typescript-eslint/no-unused-expressions` | 2 |
| **Kopā** | **203** |

## Pēc šī PR

| Noteikums | Pēc |
| --- | ---: |
| `@typescript-eslint/no-unused-vars` | 153 |
| `react-hooks/exhaustive-deps` | 22 |
| `@next/next/no-img-element` | 8 |
| `(null)` neizmantotas `eslint-disable` | 5 |
| `@next/next/no-before-interactive-script-outside-document` | 2 |
| `@typescript-eslint/no-unused-expressions` | 2 |
| **Kopā** | **192** |

Šajā PR noņemti **11** brīdinājumi (galvenokārt `no-unused-vars` un 3 novecojušas `eslint-disable`).

## Ko laboja šis PR

- `components/pricing/ProvinPricingHero.tsx` - neizmantotais `mobileTitleId` prop destrukturizācijā (tipe paliek API saderībai).
- `components/test-pricing-5/Tp5MobilePricingCard.tsx` - neizmantotie `tabLayoutGroupId` / `tabPillLayoutId` (kā PR #1530 `AzvinPricingCard`).
- `components/admin/AdminAuctionArchiveClient.tsx`, `iriss-logistika/IrissLogistikaCabinet.tsx`, `mobile/MenuGrid.tsx` - novecojušas `eslint-disable` rindas `react-hooks/exhaustive-deps` (vairs nav vajadzīgas).
- `provin-vin-autofill.user.js` un `public/userscripts/provin-vin-autofill.user.js` (sinhronizēti) - tukši `catch` bez neizmantota `e`.
- `relay/provin-ecsdd/lib/session.mjs`, `relay/provin-listings/lib/captcha-solver.mjs` - neizmantoti parametri / `catch`.
- `relay/provin-mnt/detail-extract.js` - neizmantotais `ticks`.

Nav skarts `package-lock.json`, PDF ģenerēšanas avots, izskats.

## Ko atstāja un kāpēc

| Kategorija | Kāpēc |
| --- | --- |
| `react-hooks/exhaustive-deps` (22) | PR #1544 |
| Faili PR #1530, #1531, #1532 | Konfliktu izvairīšanās |
| `lib/**` ar `pdf` ceļā / nosaukumā (~20 `no-unused-vars`) | Uzdevums: nemainīt PDF kodu |
| `@next/next/no-img-element` (8) | `next/image` var mainīt izmērus/LCP; neaiztikt bez vizuālas pārbaudes |
| `components/RootHtml.tsx` `beforeInteractive` (2) | Apzināts dizains (sk. PR #1530 piezīmi) |
| `relay/provin-mnt/detail-extract.js` rinda 2 `no-unused-expressions` | Ievietojams pārlūka fragmenta izteiksme; labojums var salauzt ievadi |
| Pārējie `lib/` `no-unused-vars` | PR #1532 |

## Pārbaude

- `NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit`
- `npx eslint` uz mainītajiem failiem
- `npm test`

## Koordinācija ar citiem PR

Pēc #1530-#1532 un #1544 sapludināšanas paliek galvenokārt `no-img-element`, PDF `lib/`, un viens `detail-extract.js` brīdinājums.