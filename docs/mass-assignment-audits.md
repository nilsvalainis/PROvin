# Mass assignment un prototype pollution audits (API)

Datums: 2026-12-04. Apjoms: admin, staff, IRISS, B2B partneru un publiskie `app/api/**` maršruti.

## Metodika

1. Meklēti maršruti ar `request.json()` / FormData, kas ieliek ķermeni glabātuvē ar spread, `Object.assign` vai tiešu merge bez Zod/whitelist.
2. Pārbaudītas deep merge plūsmas (`coalesceOrderWorkspacePersistBody`, loģistikas store upsert, `deepSanitizeDraftStrings`, `flattenLogisticsCarBody`).
3. Vitest ar mock store/FS: papildu lauki (`role`, `paid`, `walletBalance`, `__proto__`) un `Object.prototype` piesārņojuma pārbaude.
4. Zināmi parādi reģistrēti `lib/mass-assignment-audit-registry.ts`; CI uztur `MASS_ASSIGNMENT_KNOWN_DEBT_COUNT` (pašlaik **0**).

## Novērstie P2 parādi (2026-12)

| Maršruts | Labojums |
| --- | --- |
| `PATCH /api/admin/iriss-logistics/orders/[id]` | `parseLogisticsOrderPatchBody` - tikai UI un kopējie auto lauki; `id` / laika zīmogi store |
| `POST /api/admin/iriss-logistics/points` | `parseLogisticsPointUpsertInput` + `updatedBy: logisticsCabinetActorId(actor)` |
| `PATCH /api/admin/iriss-scan/[id]` | Klienta `createdAt` / `updatedAt` ignorēti; laiks no `prepareIrissScanWrite` |

Parseru faili: `lib/iriss-logistics-order-patch.ts`, `lib/iriss-logistics-point-upsert.ts`.

## Pārskatītie maršruti ar zemu risku (whitelist / normalize)

| Maršruts | Piezīme |
| --- | --- |
| `PATCH /api/partner/me` | Tikai `B2bPartnerWriteInput` lauki |
| `POST /api/partner/register` | Cenas tikai no ielūguma; `partnerPricingFromInvite` ignorē body cenas |
| `PATCH /api/admin/partners/[id]` | Eksplicīts `updateB2bPartner` patches |
| `PATCH /api/b2b-demo/settings` | `applyB2bDemoSettingsPatch` whitelist |
| `POST /api/checkout` | Fiksēts Stripe line_item; metadata no atlasītiem laukiem |
| `POST /api/blog-comments` | Tikai slug, authorName, body |
| `POST /api/iriss/logistics/cars` | `parseLogisticsCarUpsertInput` atlasa patch laukus |
| `PATCH /api/admin/order-draft` | `parseOrderEditsObject` / `parseWorkspaceBody` |
| `POST /api/admin/iriss-scan` | Spread pirms saglabāšanas, bet `normalizeRecord` izmet svešus laukus |
| `POST /api/admin/iriss-pasutijumi` | Līdzīgi - `normalizeRecord` store slānī |

## Deep merge / JSON plūsmas

| Funkcija | Prototype pollution |
| --- | --- |
| `coalesceOrderWorkspacePersistBody` | `JSON.parse` + spread; tests: `Object.prototype` netiek piesārņots |
| `deepSanitizeDraftStrings` | Iterē ar `Object.keys`; tests: droši pret `__proto__` atslēgu JSON |
| `stripForbiddenLogisticsFields` | `Object.entries`; tests: svešas atslēgas var palikt, bet neprototype |
| `flattenLogisticsCarBody` | Nested spread; `parseLogisticsCarUpsertInput` neņem privilege laukus |

## Testi

- `lib/mass-assignment-audit.test.ts` - reģistrs, uzvedība, parseri, maršrutu smoke (scan, points).
- `lib/mass-assignment-audit-logistics.test.ts` - loģistikas parseri un store FS.
- `lib/iriss-logistics-order-patch.test.ts` - pasūtījuma PATCH whitelist.
- Esošie `lib/iriss-logistics-car-upsert.test.ts`, `lib/staff-data-filter.test.ts`, `lib/b2b-demo-settings.test.ts` - netika dublēti.