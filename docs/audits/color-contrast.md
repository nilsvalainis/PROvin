# Krāsu kontrasta un tokenu audits (1.-2. solis)

Datums: 2026-12-04. Apgabals: PROVIN publiskā daļa, PRO admin (iesk. telefona stikls), IRISS admin, B2B zilā tēma (`app/globals.css` `.b2b-*`). **1. solis:** audits. **2. solis:** droša tokenizācija (bez vizuālas izmaiņas); PDF nemainīts.

## Metode

- Aprēķins: `lib/color-contrast-audit.ts` (WCAG relatīvā luminance no `lib/contrast-on-black.ts`).
- Sliekšņi: **4,5:1** parastam tekstam un placeholder; **3:1** lielam tekstam, UI/ikonām, focus gredzeniem, disabled (lasāmība), statusa čipa UI.
- Stikls / alpha: RGBA kompozīcija uz tokena bāzes krāsas (bez `backdrop-filter` blur, konservatīvs minimums).
- Skenēšana: izlases CSS faili, hardcoded `#hex` pret kanoniskajiem tokeniem (`scanHardcodedHexDuplicates`).
- Palaišana: `node scripts/color-contrast-audit.mjs` vai `npm test -- lib/color-contrast-audit.test.ts`.
- Parāda reģistrs testos: `COLOR_CONTRAST_KNOWN_DEBT_COUNT` (= **12** pēc 2. soļa), katram CON ierakstam `it.todo` failā `lib/color-contrast-audit.test.ts`.
- 2. solis: `lib/color-contrast-tokenize.ts` + `lib/color-contrast-tokenize.test.ts` (identiskas renderētās vērtības, regresija OK pāriem).

## Statusi

| Statuss | Nozīme |
| --- | --- |
| **droši** | Atbilst vai dokumentēts izņēmums (piem. `public-a11y.css` akcents tumšajā tēmā). |
| **lēmums Claude/Nils** | Jebkura redzama krāsu/tokena izmaiņa prasa apstiprinājumu pirms implementācijas. |

## Atrastie pāri (CON-001 … CON-026)

| ID | Apgabals | Fails:rinda | Priekšplāns | Fons | Attiecība | Loma | Problēma | Ieteikums | Statuss |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CON-001 | publiska | lib/contrast-on-black.ts:2 | #0066FF | #121418 | 3,81:1 (min 4,5) zem | text | Zīmola akcents kā teksts uz lapas fona <4,5:1 | Turēt `public-a11y.css` (#3d8bff); aizpildījumam paliek #0066FF | droši |
| CON-002 | publiska | app/[locale]/public-a11y.css:38 | #3D8BFF | #121418 | 5,56:1 OK | text | Kompensācijas akcents tumšajā tēmā | Nemainīt `--color-provin-accent` pogām | droši |
| CON-003 | publiska | app/globals.css:20 | #86868b | #121418 | 5,09:1 OK | text | `--color-provin-muted` sekundāram tekstam tumšajā | Lietot tokenu, ne jaunus hex | droši |
| CON-004 | publiska | app/[locale]/design-direction-theme.css:353 | rgb(255 255 255 / 0.38) | #0c0c0d | 3,51:1 zem | text | Kicker uz `--dd-surface` virs tumša | Pacelt opacity vai kicker toni | lēmums Claude/Nils |
| CON-005 | publiska | app/globals.css:426 | rgb(226 232 240 / 0.36) | #0a0a0c | 2,86:1 zem | placeholder | Hero placeholder focus režīmā | Pacelt placeholder alpha/kontrastu | lēmums Claude/Nils |
| CON-006 | publiska | app/globals.css:420 | rgb(229 231 235 / 0.7) | #0a0a0c | 8,01:1 OK | text | Hero ievade focus-within | Regression uz augstu alpha | droši |
| CON-007 | publiska | app/globals.css:524 | (kompon.) | (kompon.) | 4,2:1 OK | disabled | CTA `opacity: 0.6` pret lapu | Vizualizēt disabled bez tik zema opacity | droši |
| CON-008 | pro-admin | app/admin/admin-ios-theme.css:53 | #8e8e93 | #ffffff | 3,26:1 zem | text | `--admin-ios-gray` sekundāram tekstam | Tumšāks pelēks (#6b7280 līmenis) | lēmums Claude/Nils |
| CON-009 | pro-admin | app/admin/admin-ios-theme.css:113 | #6b7280 | #ffffff | 4,83:1 OK | placeholder | PRO lauku placeholder gaišais | Paraugs citiem admin laukiem | droši |
| CON-010 | pro-admin | app/globals.css:1291 | #94a3b8 | #ffffff | 2,56:1 zem | placeholder | `:root --admin-field-placeholder` | Vienot ar ios-theme #6b7280 | lēmums Claude/Nils |
| CON-011 | pro-admin | app/globals.css:1306 | #a1a1aa | #3f3f46 | 4,07:1 zem | placeholder | Tumšā pasūtījuma lapa placeholder | Gaišāks placeholder tumšā laukā | lēmums Claude/Nils |
| CON-012 | pro-admin | app/admin/mobile/pages-glass.css:117 | #a2a6ad | #f4f5f7 | 2,24:1 zem | placeholder | Stikls gaišais: `--amx-soft` | Stiprināt `--amx-soft` / placeholder tokenu | lēmums Claude/Nils |
| CON-013 | pro-admin | app/admin/mobile/pages-glass.css:117 | #62646b | #161618 | 3,06:1 zem | placeholder | Stikls tumšais: `--amx-soft` | Pacelt tumšā režīma soft toni | lēmums Claude/Nils |
| CON-014 | pro-admin | app/admin/mobile/glass.css:118 | (kompon.) | (kompon.) | 2,87:1 zem | disabled | `.amx-btn` opacity 0,45 | Fiksētas disabled krāsas | lēmums Claude/Nils |
| CON-015 | pro-admin | app/admin/mobile/menu-grid.css:273 | (kompon.) | (kompon.) | 2,85:1 zem | disabled | `.menu-edit-btn:disabled` 0,4 | Mazāk agresīva opacity | lēmums Claude/Nils |
| CON-016 | iriss | app/admin/iriss-tokens.css:16 | #8e8e93 | #ffffff | 3,26:1 zem | text | `--iriss-ink-3` uz balta | Tuvināt `--ink3` admin-iriss tēmā | lēmums Claude/Nils |
| CON-017 | iriss | app/admin/admin-iriss-theme.css:18 | #63686f | #f4f5f8 | 5,15:1 OK | text | `--ink3` gaišais (j68) | Regression | droši |
| CON-018 | iriss | app/admin/admin-iriss-theme.css:133 | #8b8c95 | #1f1f24 | 4,91:1 OK | text | `--ink3` tumšais | Regression | droši |
| CON-019 | iriss | app/admin/iriss-tokens.css:102 | #1c1c1e | #ffffff | 17:1 OK | status | `.iriss-pill` semantika puntī | Saglabāt paraugu | droši |
| CON-020 | iriss | app/admin/admin-iriss-theme.css:46 | #a86400 | #fffbeb | 4,51:1 OK | ui | `--warn` / `--warn-soft` | UI ≥3:1 | droši |
| CON-021 | b2b | app/globals.css:2866 | #a1a1aa | #121418 | 7,19:1 OK | large | `.b2b-h1 .is-grey` | Regression B2B fonam | droši |
| CON-022 | b2b | app/globals.css:2885 | #d4d4d8 | #121418 | 12,5:1 OK | text | `.b2b-lead` | Regression | droši |
| CON-023 | b2b | app/globals.css:2925 | #5c9dff | #121418 | 6,78:1 OK | focus | B2B pogas focus gredzens | Regression | droši |
| CON-024 | publiska | app/globals.css:10 | #3d7fd0 | #fafbfc | 3,94:1 zem | text | `--color-provin-accent-muted` gaišā virsmā | Tumšāks links/muted | lēmums Claude/Nils |
| CON-025 | publiska | app/globals.css:966 | #0066ff | @theme | tokens | token-dup | 2. solis: publiskās vietas → tokeni; admin #0066ff atstāts | Atlikušie gradienti vēlāk | **droši** |
| CON-026 | publiska | components/home/v6/hero-v6.module.css:113 | #a1a1aa | @theme | tokens | token-dup | #a1a1aa dublē sekundāro pelēko (~23 rindas) | Centralizēt tokenā | lēmums Claude/Nils |

## Hardcoded hex dublē tokenus (izlase)

Skenējumā **34** rindas izlases failos (pilns saraksts: `runColorContrastAudit().hexDuplicates`).

| Hex | Kanonisks tokens | Piemērs |
| --- | --- | --- |
| #a1a1aa | zinc-400 / sekundārs teksts | `components/home/v6/hero-v6.module.css`, `app/globals.css` |
| #0066ff | `--color-provin-accent` | `app/globals.css` gradienti |
| #1d1d1f | `--color-provin-ink` | `app/globals.css` light theme |
| #8e8e93 | `--iriss-ink-3` | komponentēs ārpus `:root` tokena |

## Stikla / statusa piezīmes

- **PRO telefons (`amx-*`)**: teksts `--amx-tx` uz `--amx-glass` ir OK; riski galvenokārt **placeholder** (`--amx-soft`) un **disabled opacity**.
- **IRISS statusi**: `.iriss-pill` un `.amx-st` - nozīme nav tikai krāsā (punkts + teksts); saglabāt.
- **Jau zināms PRO tumšais režīms**: `app/admin/mobile/dark-contrast.css` (ģenerēts) - šajā solī netika mainīts.

## 2. solis: tokenizācija (2026-12-04)

Reģistrs: `TOKEN_REPLACEMENTS_STEP2` (`lib/color-contrast-tokenize.ts`). Noteikums: **tikai identiska hex** tajā pašā tēmā.

| Tokens | Faili (izlase) |
| --- | --- |
| `var(--color-provin-accent)` | `app/globals.css` (footer, wordmark, hdr), `azvin.module.css`, publiskie TSX |
| `var(--color-provin-ink)` | `app/globals.css` light theme, `piedavajumi.css` `--ink` |
| `var(--iriss-ink-3)` | `piedavajumi.css`, `autoparks-v2.css` |
| `text-provin-accent` / `BRAND_ACCENT_HEX` | ClientReport, AuctionArchive, IrissOffer tile, OrderForm ring, IrissStaggerShell |

**Apzināti neaizstāts** (`TOKENIZE_SKIPPED_STEP2`): `#a1a1aa` (≠ `--color-provin-muted`), admin `#0066ff` (≠ ios `#007aff`), admin `#86868b` / `#1d1d1f` kontekstos.

## Nākamais solis (ārpus šī PR)

Krāsu labojumi: tikai pēc statusa «lēmums» apstiprināšanas; katram CON atzīmēt `it.todo` kā `it` ar assertion.