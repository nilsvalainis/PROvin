# react-hooks/exhaustive-deps (2026-12)

ESLint skenēšana: `npx eslint .` (filtrs `react-hooks/exhaustive-deps`). Sākumā **22** brīdinājumi (ieskaitot 3 novecojušus `eslint-disable`, kas vairs neatbilda aktuālajam stāvoklim).

## Kopsavilkums

| Klase | Skaitlis | Darbība |
|-------|----------|--------|
| **A** | 9 | Droši labojumi (atkarību masīvs, lieku atkarību noņemšana) |
| **B** | 12 | `useCallback` / `useMemo` / `useRef` |
| **C** | 1 | Apzināts `eslint-disable-next-line` ar komentāru |
| **Kopā izlabots kodā** | 21 | 1x C tikai komentārs, bez loģikas maiņas PDF animācijai |

PDF ģenerēšanas bibliotēkas un PDF layout nav mainīti. `OrderDetailWorkspace` PDF progresa intervāls paliek ar **C**.

---

## A - droša atkarību korekcija

| Fails | Rinda | Trūka / problēma | Risks pievienot "tikai masīvā" | Labojums |
|-------|-------|------------------|--------------------------------|----------|
| `components/admin/AdminDealerSignalsMenu.tsx` | 615 | Lieka `detect` | Nē; jau `detectRef` | Noņemts `detect` no `useMemo` |
| `components/admin/AdminMessageTemplatesPage.tsx` | 97 | `selected.subject` | Nē | Pievienots `selected?.subject` |
| `components/admin/AdminMessageTemplatesPage.tsx` | 108 | `selected` | Nē | `[selected]` |
| `components/admin/AdminMessageTemplatesPage.tsx` | 127 | `selected` | Nē | `[selected, status]` |
| `components/admin/DzintarzemeTameSection.tsx` | 180, 220 | Liekas `tameCommissionManual*Str` | Nē; jau `manualNet` / `manualPct` | Noņemts no masīva |
| `components/admin/OrderDetailWorkspace.tsx` | 2408 | `payload.vin` | Nē | Pievienots `payload.vin` |
| `components/admin/OrderDetailWorkspace.tsx` | 4405 | `payload.checkoutLine`, u.c. | Nē; stale closure demo reset | Pievienoti lauki demo reset |
| `components/admin/OrderDetailWorkspace.tsx` | 4847 | Dublēti `payload.*` | Nē | Atstāts tikai `payload` |
| `hooks/useListingVinOcr.ts` | 104 | `v` | Īslaicīgi vairāk OCR mēģinājumu, ja vecāks katru renderi jaunu `v` | `[enabled, v]` |

### Novecojuši disable (treated as A cleanup)

| Fails | Rinda | Darbība |
|-------|-------|---------|
| `components/admin/AdminAuctionArchiveClient.tsx` | 71 | Noņemts lieks disable; `load` tagad `useCallback` (sk. B) |
| `components/admin/iriss-logistika/IrissLogistikaCabinet.tsx` | 230 | Noņemts lieks disable |
| `components/admin/mobile/MenuGrid.tsx` | 125 | Noņemts lieks disable |

---

## B - useCallback / useMemo / useRef

| Fails | Rinda | Trūka | Bez labojuma risks | Labojums |
|-------|-------|-------|-------------------|----------|
| `components/admin/AdminAuctionArchiveClient.tsx` | 61-72 | `load` | Stale fetch, ja kad kad mainās implementācija | `useCallback` + `[load]` efektā |
| `components/admin/AdminOrderVinScanCard.tsx` | 211 | `record` | Ja pievienot `record` - intervāls restartējas katrā poll | `recordRef` + `record?.status`, `record?.at` |
| `components/admin/AdminOutvinDataSourcesCard.tsx` | 40 | `bundle` jauns objekts | `runPrecheck` callback katru renderi | `useMemo` bundle |
| `components/admin/AdminWhatsAppOpenButton.tsx` | 62 | `prefillSource` | `onClick` katru renderi | `useMemo` prefillSource |
| `components/admin/IrissAnchoredPopover.tsx` | 96 | `place` | Pozīcija neatsvaidzinās | `useCallback` place |
| `components/admin/IrissMarketplaceLoadPanel.tsx` | 175 | `loadEstimate`, `loadStatus`, `loadUsage`, `availablePlatforms` | Dubulti fetch vai `join` komplekss izteiksmē | `useCallback` + `availablePlatformsKey` |
| `components/admin/IrissOfferSourceSheet.tsx` | 165 | `list` | `visible` useMemo katru renderi | `useMemo` list |
| `components/b2b/B2bPartnerArchive.tsx` | 148 | `all` | Tas pats | `useMemo(() => rows ?? [], [rows])` |
| `components/admin/OrderDetailWorkspace.tsx` | 1346 | `odometerAnomalyOverrides` masīvs | Zemāk esošie `useMemo`/`useCallback` katru renderi | `useMemo` no `ws.odometerAnomalyOverrides` |
| `components/admin/iriss-logistika/IrissLogistikaNewPurchase.tsx` | 89 | `geocode` | Debounce ar novecojušu closure | `useCallback` + `[geocode]` |

---

## C - apzināti atstāts

| Fails | Rinda | Kāpēc ne pievienot `pdfJob` | Komentārs |
|-------|-------|----------------------------|-----------|
| `components/admin/OrderDetailWorkspace.tsx` | 1314 | Katrs `pct` solis maina `pdfJob` un restartētu `setInterval` - lieka animācijas traucēšanās | `eslint-disable-next-line` pie `[pdfJob?.key]` |

---

## Pārbaude

- `NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit`
- `npx eslint .` - nav `react-hooks/exhaustive-deps`
- `npm test` - vitest zaļš

## Nav mainīts

- `package-lock.json`
- PDF ģenerēšanas kods `lib/` PDF moduļos
- Merge / deploy (tikai PR)