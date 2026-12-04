# Nevizuāls pieejamības audits (2026-12)

Mērķis: labot semantiku un ekrāna lasītāju atbalstu **bez** izskata maiņas (nav CSS, klases, kontrasta vai fokusa stila labojumu). PDF ģenerēšanas kods netika skarts.

## Metode

- Automātiska pārbaude: `<button>` bez `type` (0 atradumi TSX/APP), `<img`/`<Image>` bez `alt`, ikonu pogas bez `aria-label`, ievades bez etiķetes (izlase publiskajās un admin čekauta plūsmās).
- Manuāla pārbaude: `lang` uz `<html>`, izvēlnes / bottom sheet, dekoratīvi logotipi blakus tekstam.

## Labots šajā PR

| Joma | Faili | Kas mainīts |
|------|--------|-------------|
| `lang` | `components/DocumentHtmlLang.tsx`, `ClientLinkForm`, `ClientLinkNeutralPage`, `ClientReportLinkView` | Klienta maksājumu saite (`/s/…`) un klienta atskaites saite sinhronizē `document.documentElement.lang` ar ieraksta / maršruta valodu (lv, en, ru, de). |
| Attēli | `BusinessPartnerLinkPage`, `IrissCarSharePublicView`, `OrderDetailWorkspace` | Jēgpilns `alt` auto foto / pielikumu sīktēliem. |
| Dekoratīvi attēli | `B2bPartnerCatalog`, `ServicesCatalog`, `admin/mobile/MenuIcons` | `aria-hidden` pie `alt=""`, ja nosaukums jau ir blakus tekstā vai saites `aria-label`. |
| Formas | `B2bPartnerBulkVin`, `atras-vertesanas/page`, `OrderDetailWorkspace` | `aria-label` / `htmlFor`+`id` paslēptiem failu laukiem, meklēšanai un paziņojuma panelim. |
| Dialogi / izvēlnes | `HeaderClient`, `HomeReviewsV6`, `B2bQuoteCta` | Mobilā navigācija: `role="dialog"`, `aria-modal`, `aria-label`; atsauksmes „lasīt vairāk”: `aria-expanded` / `aria-controls`; B2B piedāvājums: `aria-haspopup="dialog"`. |
| Admin | `AdminOrderCopilotPanel` | `aria-label` atsauces pogai (ikona bez redzama teksta). |

**Piezīme:** Visās TSX komponentēs `<button>` jau bija eksplicīts `type` - nejaušu `submit` no pogām formās šajā skenējumā netika konstatēts.

## Atlikts (nākamajai kārtai, joprojām nevizuāli kur iespējams)

| Prioritāte | Vieta | Iemesls |
|------------|--------|---------|
| Vidēja | `app/b/layout.tsx`, `app/a/layout.tsx`, `app/p/layout.tsx` | SSR `<html lang="lv">` fiksēts; vajag valodu no ieraksta (Business / Iriss), ja plūsmās kļūst daudzvalodu. |
| Zema | Admin foto režģi (VIN SCAN, dīlera fotogrāmata, IRISS saraksti) | Daudz dekoratīvu sīktēlu ar `alt=""` iekš pogām ar kontekstu - pārskatīt pa blokiem, pievienot `aria-hidden` vai īsu `alt` tikai kur pogā nav citas nosaukuma zīmes. |
| Zema | `HeaderClient` valodu izvēlne | Opcija: `role="menu"` / `menuitem` kā `B2bLocaleSwitcher` (šobrīd `role="group"` + pareizs `aria-expanded` uz trigger). |
| Zema | Mobilā izvēlne | Fokusa atgriešana uz hamburgeri aizverot (focus trap nav ieviests - neliels uzvedības uzlabojums, bez CSS). |

## Vizuāli jautājumi (tikai saraksts - **nav labots**)

- Kontrasts tumšajā tēmā un pelēkajos admin virsrakstos (WCAG AA pārbaude visā vietnē).
- `focus-visible` / fokusa ringu konsekvence (īpaši pielāgotās pogas un B2B kartes).
- Hit target izmēri < 44px dažās admin ikonu joslās.
- Kustību samazināšana: daļa animāciju nav saistīta ar `prefers-reduced-motion`.
- Krāsu vienīga informācija (statusa indikatori bez teksta/ikonas alternatīvas).

## Pārbaude pirms merge (operators)

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit
npx eslint <mainītie faili>
npm test
```

PR bez merge un deploy pēc šī uzdevuma specifikācijas.