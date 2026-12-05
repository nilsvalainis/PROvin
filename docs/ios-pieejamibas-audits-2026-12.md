# iOS un pieejamības audits (2026-12)

Ģenerēts: 2026-12-04T00:44:20.278Z
Bāzes URL: http://localhost:3040
Pārlūki: WebKit (iPhone 15), Desktop Chrome.

## Kopsavilkums

- Apmeklētas 31 lapu × projekta kombinācijas (publiskās, admin, checkout).
- E2E: `npm run test:ios-axe` (Playwright + axe-core).
- Ekrānuzņēmumi: `/opt/cursor/artifacts/ios-axe-audit/` (nav komitēti).

## Prioritātes

| Prioritāte | Apraksts |
|------------|----------|
| kritiska | Bloķē pirkumu vai reālu pieskārienu |
| augsta | Ievērojams UX / WCAG risks |
| videja | Labojams bez steigas |
| zema | Kozmetika vai informatīvi |

## Galvenie secinājumi (top)

### 1. [kritiska] Pasūtījuma forma un Stripe novirzīšana (mock API) (/lv#home-hero (checkout)) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** iPhone WebKit: «PASŪTĪT PROVIN AUDITU» pārklāj paketes radiogroup / turnaround rinda. Playwright tap click interceptēts.
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/checkout-stripe-redirect.png`

### 2. [kritiska] Pakalpojumi (/lv/pakalpojumi) (desktop-chrome)

- **Veids:** console-error
- **Apraksts:** axe: aria-required-children (critical) - Ensure elements with an ARIA role that require child roles contain them [1 mezgli]
- **Ieteicamais labojums:** Skatīt axe noteikumu  un labot DOM.
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/desktop-chrome/_lv_pakalpojumi.png`

### 3. [kritiska] Pakalpojumi (/lv/pakalpojumi) (desktop-chrome)

- **Veids:** axe:aria-required-children
- **Apraksts:** Ensure elements with an ARIA role that require child roles contain them [1 mezgli, critical]
- **Ieteicamais labojums:** Skatīt axe noteikumu aria-required-children un labot DOM.
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/desktop-chrome/_lv_pakalpojumi.png`

### 4. [augsta] Sākums (/lv) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 91x24px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv.png`

### 5. [augsta] Sākums (/lv) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 88x25px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv.png`

### 6. [augsta] Sākums (/lv) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 107x15px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv.png`

### 7. [augsta] Sākums (/lv) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 61x13px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv.png`

### 8. [augsta] Sākums (/lv) (iphone-webkit)

- **Veids:** console-error
- **Apraksts:** axe: color-contrast (serious) - Ensure the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds [8 mezgli]
- **Ieteicamais labojums:** Skatīt axe noteikumu  un labot DOM.
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv.png`

### 9. [augsta] Sākums (/lv) (iphone-webkit)

- **Veids:** axe:color-contrast
- **Apraksts:** Ensure the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds [8 mezgli, serious]
- **Ieteicamais labojums:** Palielināt kontrastu virs 4.5:1 tekstam.
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv.png`

### 10. [augsta] Pakalpojumi (/lv/pakalpojumi) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 91x24px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_pakalpojumi.png`

### 11. [augsta] Pakalpojumi (/lv/pakalpojumi) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 59x17px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_pakalpojumi.png`

### 12. [augsta] Pakalpojumi (/lv/pakalpojumi) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 132x19px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_pakalpojumi.png`

### 13. [augsta] Pakalpojumi (/lv/pakalpojumi) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 176x19px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_pakalpojumi.png`

### 14. [augsta] Pakalpojumi (/lv/pakalpojumi) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 147x19px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_pakalpojumi.png`

### 15. [augsta] Pakalpojumi (/lv/pakalpojumi) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 107x15px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_pakalpojumi.png`

### 16. [augsta] Pakalpojumi (/lv/pakalpojumi) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 61x13px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_pakalpojumi.png`

### 17. [augsta] Pakalpojumi (/lv/pakalpojumi) (iphone-webkit)

- **Veids:** console-error
- **Apraksts:** axe: color-contrast (serious) - Ensure the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds [4 mezgli]
- **Ieteicamais labojums:** Skatīt axe noteikumu  un labot DOM.
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_pakalpojumi.png`

### 18. [augsta] Pakalpojumi (/lv/pakalpojumi) (iphone-webkit)

- **Veids:** console-error
- **Apraksts:** axe: label-content-name-mismatch (serious) - Ensure that elements labelled through their content must have their visible text as part of their accessible name [2 mezgli]
- **Ieteicamais labojums:** Skatīt axe noteikumu  un labot DOM.
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_pakalpojumi.png`

### 19. [augsta] Pakalpojumi (/lv/pakalpojumi) (iphone-webkit)

- **Veids:** axe:color-contrast
- **Apraksts:** Ensure the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds [4 mezgli, serious]
- **Ieteicamais labojums:** Palielināt kontrastu virs 4.5:1 tekstam.
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_pakalpojumi.png`

### 20. [augsta] Pakalpojumi (/lv/pakalpojumi) (iphone-webkit)

- **Veids:** axe:label-content-name-mismatch
- **Apraksts:** Ensure that elements labelled through their content must have their visible text as part of their accessible name [2 mezgli, serious]
- **Ieteicamais labojums:** Skatīt axe noteikumu label-content-name-mismatch un labot DOM.
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_pakalpojumi.png`

### 21. [augsta] Par mums (/lv/par-mums) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 91x24px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_par-mums.png`

### 22. [augsta] Par mums (/lv/par-mums) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 59x17px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_par-mums.png`

### 23. [augsta] Par mums (/lv/par-mums) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 107x15px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_par-mums.png`

### 24. [augsta] Par mums (/lv/par-mums) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 61x13px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_par-mums.png`

### 25. [augsta] Par mums (/lv/par-mums) (iphone-webkit)

- **Veids:** console-error
- **Apraksts:** axe: color-contrast (serious) - Ensure the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds [88 mezgli]
- **Ieteicamais labojums:** Skatīt axe noteikumu  un labot DOM.
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_par-mums.png`

### 26. [augsta] Par mums (/lv/par-mums) (iphone-webkit)

- **Veids:** axe:color-contrast
- **Apraksts:** Ensure the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds [88 mezgli, serious]
- **Ieteicamais labojums:** Palielināt kontrastu virs 4.5:1 tekstam.
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_par-mums.png`

### 27. [augsta] BUJ (/lv/biezi-jautajumi) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 91x24px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_biezi-jautajumi.png`

### 28. [augsta] BUJ (/lv/biezi-jautajumi) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 59x17px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_biezi-jautajumi.png`

### 29. [augsta] BUJ (/lv/biezi-jautajumi) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 107x15px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_biezi-jautajumi.png`

### 30. [augsta] BUJ (/lv/biezi-jautajumi) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 61x13px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_biezi-jautajumi.png`

### 31. [augsta] BUJ (/lv/biezi-jautajumi) (iphone-webkit)

- **Veids:** console-error
- **Apraksts:** axe: color-contrast (serious) - Ensure the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds [2 mezgli]
- **Ieteicamais labojums:** Skatīt axe noteikumu  un labot DOM.
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_biezi-jautajumi.png`

### 32. [augsta] BUJ (/lv/biezi-jautajumi) (iphone-webkit)

- **Veids:** axe:color-contrast
- **Apraksts:** Ensure the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds [2 mezgli, serious]
- **Ieteicamais labojums:** Palielināt kontrastu virs 4.5:1 tekstam.
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_biezi-jautajumi.png`

### 33. [augsta] Partneriem (/lv/partneriem) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 91x24px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_partneriem.png`

### 34. [augsta] Partneriem (/lv/partneriem) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 59x17px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_partneriem.png`

### 35. [augsta] Partneriem (/lv/partneriem) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 100x19px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_partneriem.png`

### 36. [augsta] Partneriem (/lv/partneriem) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 107x15px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_partneriem.png`

### 37. [augsta] Partneriem (/lv/partneriem) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 61x13px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_partneriem.png`

### 38. [augsta] Blogs saraksts (/lv/blogs) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 91x24px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_blogs.png`

### 39. [augsta] Blogs saraksts (/lv/blogs) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 59x17px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_blogs.png`

### 40. [augsta] Blogs saraksts (/lv/blogs) (iphone-webkit)

- **Veids:** small-tap-target
- **Apraksts:** Interaktīvs elements 107x15px (minimums 44px).
- **Ieteicamais labojums:** Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).
- **Ekrānuzņēmums:** `/opt/cursor/artifacts/ios-axe-audit/iphone-webkit/_lv_blogs.png`

## Visi ieraksti

Kopā: 359. Pilns JSON: `e2e/ios-axe/.artifacts/audit-results.json` (gitignore).

## Kā atkārtot

```bash
npm run dev
npm run test:ios-axe
node scripts/generate-ios-axe-report.mjs
```

Modelis: Composer 2.5.
