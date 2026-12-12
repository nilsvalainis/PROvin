# Lēmumu pakete 2026-12-04 (Claude galvenais / Nils)

Tikai lasīšanas atskaite. Apstrādāti **275** atvērtie PR repozitorijā `nilsvalainis/PROvin` un `origin/main` (2026-12-04). Avoti: `docs/audits/*.md` atvērtajos zaros, `lib/*-audit.test.ts` (`it.todo`), kopāapvienojums `docs/audits/_parada-registrs.md` (PR #1767).

**Kategorijas:** UX | teksts | biznesa noteikums | zīmols | personas dati | drošība | dizains (vajag Dizaineri)

**Metode:** unikāli ID no parāda reģistra + papildinājumi no auditu tabulām; PR numurs pēc ID prefiksa vai jaunākā atvērtā PR ar attiecīgo `docs/audits/<tēma>.md`. Dublētus punktus (piem. KBD-002 = MOD-010) apvienot vienā lēmumu blokā.

---

## 1. Kopsavilkuma tabula

| ID | PR | Īss apraksts (LV) | Kategorija | Ieteiktais variants (1 teikums) | Risks, ja neizlemj |
|---|---:|---|---|---|---|
| ADM-NAV | #1770 | Admin navigācijas struktūra un dubultās saites | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Zaudēti operatora dati. |
| AN-001 | #1728 | Vercel Analytics bez sīkdatņu piekrišanas | personas dati | Ieteicams: mērķētā analītika/reklāma tikai pēc piekrišanas; Vercel Analytics/Speed Insights - skaidrs juridiskais pamats (vajag Dizaineri). | Parāds un PR 2. solis kavējas. |
| AN-002 | #1728 | Pielāgota analytics track() bez consent | personas dati | Ieteicams: mērķētā analītika/reklāma tikai pēc piekrišanas; Vercel Analytics/Speed Insights - skaidrs juridiskais pamats (vajag Dizaineri). | GDPR/PTAC risks, nepareiza mērīšana. |
| AN-003 | #1728 | Google gtag ADVANCED pirms piekrišanas | personas dati | Ieteicams: mērķētā analītika/reklāma tikai pēc piekrišanas; Vercel Analytics/Speed Insights - skaidrs juridiskais pamats (vajag Dizaineri). | Parāds un PR 2. solis kavējas. |
| AN-005 | #1728 | TikTok Pixel noklusējuma ID kodā | personas dati | Ieteicams: mērķētā analītika/reklāma tikai pēc piekrišanas; Vercel Analytics/Speed Insights - skaidrs juridiskais pamats (vajag Dizaineri). | GDPR/PTAC risks, nepareiza mērīšana. |
| AN-008 | #1728 | B2B sesijas iekļaut publiskajā analītikā vai nē | personas dati | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| AN-011 | #1728 | Google Ads konversijas bez ads piekrišanas | personas dati | Ieteicams: mērķētā analītika/reklāma tikai pēc piekrišanas; Vercel Analytics/Speed Insights - skaidrs juridiskais pamats (vajag Dizaineri). | GDPR/PTAC risks, nepareiza mērīšana. |
| API-004 | #1719 | Vai /api/iriss/* jāliek aiz middleware | drošība | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Neautorizēta virsma vai cron bez uzraudzības. |
| API-005 | #1719 | Dublēti IRISS PD respond ceļi - kuri paliek | drošība | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| API-006 | #1719 | Vai checkout test-pricing paliek publisks | drošība | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Neautorizēta virsma vai cron bez uzraudzības. |
| API-008 | #1719 | operator-order kopīgā atslēga - politika | drošība | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Neautorizēta virsma vai cron bez uzraudzības. |
| API-009 | #1719 | error_shape - iriss-offer-link respond | drošība | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| API-012 | #1719 | Cron grafiks un dokumentācija | drošība | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Neautorizēta virsma vai cron bez uzraudzības. |
| API-013 | #1719 | Cron grafiks un dokumentācija | drošība | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Neautorizēta virsma vai cron bez uzraudzības. |
| API-014 | #1719 | Cron grafiks un dokumentācija | drošība | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Neautorizēta virsma vai cron bez uzraudzības. |
| API-019 | #1719 | Neizmantots API - dzēst vai atstāt | drošība | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| API-021 | #1719 | B2B demo login - apmācību vai ražošanas risks | drošība | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Neautorizēta virsma vai cron bez uzraudzības. |
| AT-014 | #1739 | Atmaksas žurnāls | drošība | Ieteicams: atmaksas un maksas ielādes ieraksts admin žurnālā ar aktoru. | Neauditētas naudas operācijas. |
| AT-016 | #1739 | Fona darbi bez operatora žurnāla | drošība | Ieteicams: atmaksas un maksas ielādes ieraksts admin žurnālā ar aktoru. | Neauditētas naudas operācijas. |
| AT-022 | #1739 | Statusu maiņas audit trail PROVIN/IRISS | drošība | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CC-012 | #1721 | app/api/checkout un partner/topup - Stripe sesija bez idempotences | drošība | Ieteicams: obligāta idempotence Stripe checkout un partneru POST (virziens jau PR #1673). | Dubulti maksājumi. |
| CC-013 | #1721 | Stripe/partner idempotence | drošība | Ieteicams: obligāta idempotence Stripe checkout un partneru POST (virziens jau PR #1673). | Dubulti maksājumi. |
| CLIP-011 | #1736 | 1. CLIP-011: VIN O/0 brīdinājums adminā **lēmums Claude/Nils**. | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CLIP-022 | #1736 | 2. CLIP-022: tokenu saišu fallback UX **lēmums Claude/Nils**. | zīmols | Ieteicams: atsevišķi PROVIN un IRISS fallback attēli (zīmols), ne jaukti. | Parāds un PR 2. solis kavējas. |
| CLS-003 | #1756 | 1. CLS-003: lēmums Claude/Nils (hero BF vs «vienādas rindas»). | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CON-004 | #1762 | / CON-004 / publiska / app/[locale]/design-direction-theme.css:353 / rgb(255 255 255 / 0.38) / #0c0c0d / 3,51:1 zem /... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CON-005 | #1762 | / CON-005 / publiska / app/globals.css:426 / rgb(226 232 240 / 0.36) / #0a0a0c / 2,86:1 zem / placeholder / Hero plac... | dizains | Ieteicams: atsevišķi PROVIN un IRISS fallback attēli (zīmols), ne jaukti. | Parāds un PR 2. solis kavējas. |
| CON-008 | #1762 | / CON-008 / pro-admin / app/admin/admin-ios-theme.css:53 / #8e8e93 / #ffffff / 3,26:1 zem / text / `--admin-ios-gray`... | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CON-010 | #1762 | / CON-010 / pro-admin / app/globals.css:1291 / #94a3b8 / #ffffff / 2,56:1 zem / placeholder / `:root --admin-field-pl... | UX | Ieteicams: atsevišķi PROVIN un IRISS fallback attēli (zīmols), ne jaukti. | Parāds un PR 2. solis kavējas. |
| CON-011 | #1762 | / CON-011 / pro-admin / app/globals.css:1306 / #a1a1aa / #3f3f46 / 4,07:1 zem / placeholder / Tumšā pasūtījuma lapa p... | UX | Ieteicams: atsevišķi PROVIN un IRISS fallback attēli (zīmols), ne jaukti. | Parāds un PR 2. solis kavējas. |
| CON-012 | #1762 | / CON-012 / pro-admin / app/admin/mobile/pages-glass.css:117 / #a2a6ad / #f4f5f7 / 2,24:1 zem / placeholder / Stikls ... | dizains | Ieteicams: atsevišķi PROVIN un IRISS fallback attēli (zīmols), ne jaukti. | Parāds un PR 2. solis kavējas. |
| CON-013 | #1762 | / CON-013 / pro-admin / app/admin/mobile/pages-glass.css:117 / #62646b / #161618 / 3,06:1 zem / placeholder / Stikls ... | dizains | Ieteicams: atsevišķi PROVIN un IRISS fallback attēli (zīmols), ne jaukti. | Parāds un PR 2. solis kavējas. |
| CON-014 | #1762 | / CON-014 / pro-admin / app/admin/mobile/glass.css:118 / (kompon.) / (kompon.) / 2,87:1 zem / disabled / `.amx-btn` o... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CON-015 | #1762 | / CON-015 / pro-admin / app/admin/mobile/menu-grid.css:273 / (kompon.) / (kompon.) / 2,85:1 zem / disabled / `.menu-e... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CON-016 | #1762 | / CON-016 / iriss / app/admin/iriss-tokens.css:16 / #8e8e93 / #ffffff / 3,26:1 zem / text / `--iriss-ink-3` uz balta ... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CON-024 | #1762 | / CON-024 / publiska / app/globals.css:10 / #3d7fd0 / #fafbfc / 3,94:1 zem / text / `--color-provin-accent-muted` gai... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CON-026 | #1762 | / CON-026 / publiska / components/home/v6/hero-v6.module.css:113 / #a1a1aa / @theme / tokens / token-dup / #a1a1aa du... | biznesa noteikums | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CONF-008 | #1750 | { id: "CONF-008", title: "IrissLogistikaRouteTemplatesPanel dzēš bez confirm (lēmums Claude/Nils)" }, | UX | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| CONF-009 | #1750 | { id: "CONF-009", title: "IrissLogistikaAuctionSourcesPanel dzēš bez confirm (lēmums Claude/Nils)" }, | UX | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| CONF-010 | #1750 | { id: "CONF-010", title: "AdminListingCoverPhoto noņemšana bez confirm (lēmums Claude/Nils)" }, | UX | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| CONF-014 | #1750 | { id: "CONF-014", title: "B2B valodas atbloķēšana window.confirm (lēmums Claude/Nils)" }, | UX | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| CONF-018 | #1750 | Atmaksas žurnāls | dizains | Ieteicams: atmaksas un maksas ielādes ieraksts admin žurnālā ar aktoru. | Neauditētas naudas operācijas. |
| CONF-019 | #1750 | { id: "CONF-019", title: "nekaitīgas vs bīstamas darbības confirm politika nav dokumentēta (lēmums Claude/Nils)" }, | UX | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| CS-001 | #1712 | / CS-001 / **P1** / `provin-admin-order-edits-v1-*` satur klienta PII / Politika: dzēst pēc pasūtījuma nosūtīšanas / ... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CS-002 | #1712 | / CS-002 / **P1** / `provin-admin-workspace-v3-*` un backup glabā pilnu audita saturu / Explicit cleanup API; IDB por... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CS-003 | #1712 | it.todo("CS-003 P1: `iriss-order-backup:*` / `iriss-pd-backup:*` - pilna logout tīrīšana: lēmums Claude/Nils"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CS-004 | #1712 | / CS-004 / **P1** / Logout tikai HTTP-only sesiju / Pievienot klienta `clearClientStorageOnLogout()` ar allowlist (pr... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CS-005 | #1712 | / CS-005 / **P1** / Copilot čats lokāli / Nesaglabāt pilnu čatu vai šifrēt / īsāks TTL; **Lēmums Claude/Nils** / | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CS-007 | #1712 | it.todo("CS-007 P2: per-session atslēgu augšana pēc TTL - LRU evikcija: lēmums Claude/Nils"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| CS-010 | #1712 | it.todo("CS-010 P2: `provin:ecsdd-paid:*` sensitīvs melnraksts - īsāks TTL / dzēst pie done: lēmums Claude/Nils"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| DAT-007 | #1763 | / DAT-007 / `AdminDealerVisitsTable.tsx` / Dīlera vizītes `date` / Teksts, nav ISO / Grūti salīdzināt / lēmums Claude... | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| DAT-018 | #1763 | / DAT-018 / `AdminTirgusSourceBlock.tsx` u.c. / Avotu datumi / Teksts `DD.MM.GGGG` / Formātu jaukums / lēmums Claude/... | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| DEALER-06 | #1717 | notify-email atkārtojumu politika | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| DEBT-013 | #1710 | vienota tālruņa politika order vs IRISS | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| DEBT-022 | #1710 | e-pasta lowercase politika checkout vs admin | zīmols | Ieteicams: kopīga normalizācija checkout, admin un IRISS. | Parāds un PR 2. solis kavējas. |
| DLN-001 | #1771 | Lejupielāžu un PDF failu nosaukumi (VIN, valoda, bez sensitīviem datiem) | personas dati | Ieteicams: fiksēt PD/PROVIN WhatsApp valodu un formatējumu vienā dokumentā. | Personas dati failu nosaukumos (publisks repo konteksts). |
| DND-002 | #1742 | it.todo("DND-002: AdminListingAnalysisPhotos nebloķē lapas ritināšanu telefonā bez «Kārtot» režīma · lēmums Claude/Ni... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| DND-004 | #1742 | it.todo("DND-004: AdminDealerPhotos ļauj mainīt PDF galerijas secību · lēmums Claude/Nils"); | UX | Ieteicams: PDF nosaukumi bez personas datiem, vienāda politika visās valodās (`audit-report-pdf-filename`). | Parāds un PR 2. solis kavējas. |
| DND-005 | #1742 | it.todo("DND-005: PdPhotoSorter saīsinātajā skatā var pārkārtot arī bildes aiz 12. pozīcijas · lēmums Claude/Nils"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| DND-007 | #1742 | it.todo("DND-007: AdminConsultationSlotPhotos dzēš no UI tikai pēc veiksmīga DELETE · lēmums Claude/Nils"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| DND-008 | #1742 | it.todo("DND-008: AdminHistoryVendorPdfUpload apstrādā vairākus failus vai brīdina · lēmums Claude/Nils"); | UX | Ieteicams: PDF nosaukumi bez personas datiem, vienāda politika visās valodās (`audit-report-pdf-filename`). | Parāds un PR 2. solis kavējas. |
| DND-010 | #1742 | it.todo("DND-010: PRO galerijas foto ir tastatūras/pogu alternatīva vilkšanai · lēmums Claude/Nils"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| DND-012 | #1742 | it.todo("DND-012: MenuGrid rāda kļūdu, ja menu-layout PUT neizdodas · lēmums Claude/Nils"); | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| DND-013 | #1742 | it.todo("DND-013: AdminConsultationSlotPhotos batch augšupielāde ar vienu structural commit · lēmums Claude/Nils"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| DND-014 | #1742 | it.todo("DND-014: Foto drop zonas ziņo par neatbalstītiem failu tipiem · lēmums Claude/Nils"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| EMB-001 | #1748 | / EMB-001 / Atlikts (lēmums Claude/Nils; fonts PR #1744) / | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| EMB-003 | #1748 | / EMB-003-011, 015-018 / Atlikts (`it.todo` ar «lēmums Claude/Nils») / | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| EMB-004 | #1748 | it.todo("lēmums Claude/Nils: EMB-004 document HTTPS-only partner listings"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| EMB-005 | #1748 | it.todo("lēmums Claude/Nils: EMB-005 analytics embed iframe host allowlist and referrerPolicy"); | UX | Ieteicams: mērķētā analītika/reklāma tikai pēc piekrišanas; Vercel Analytics/Speed Insights - skaidrs juridiskais pamats (vajag Dizaineri). | Parāds un PR 2. solis kavējas. |
| EMB-006 | #1748 | **Lēmums Claude/Nils:** Prioritāte zemāka par VNC (EMB-006). | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| EMB-007 | #1748 | it.todo("lēmums Claude/Nils: EMB-007 optional sandbox on public sample PDF lightbox"); | dizains | Ieteicams: PDF nosaukumi bez personas datiem, vienāda politika visās valodās (`audit-report-pdf-filename`). | Parāds un PR 2. solis kavējas. |
| EMB-008 | #1748 | it.todo("lēmums Claude/Nils: EMB-008 sandbox or safer PDF preview in IRISS FileModal"); | UX | Ieteicams: PDF nosaukumi bez personas datiem, vienāda politika visās valodās (`audit-report-pdf-filename`). | Parāds un PR 2. solis kavējas. |
| EMB-009 | #1748 | it.todo("lēmums Claude/Nils: EMB-009 UnifiedMileageIframe fonts without Google CDN"); | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| EMB-010 | #1748 | it.todo("lēmums Claude/Nils: EMB-010 YouTube embed policy beyond referrerPolicy"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| EMB-011 | #1748 | it.todo("lēmums Claude/Nils: EMB-011 print iframe same-origin template safety review"); | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| EMB-015 | #1748 | it.todo("lēmums Claude/Nils: EMB-015 align UnifiedMileage srcDoc sandbox without layout change"); | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| EMB-016 | #1748 | it.todo("lēmums Claude/Nils: EMB-016 postMessage origin contract when messaging is added"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| EMB-017 | #1748 | B2B sesijas iekļaut publiskajā analītikā vai nē | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| EMB-018 | #1748 | it.todo("lēmums Claude/Nils: EMB-018 Turnstile + future CSP enforce compatibility"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| EML-009 | #1758 | CSDD SMS e-pasta html/text formāts | zīmols | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| ERR-004 | #1759 | / ERR-004 / `lib/test-pricing-5-ui-copy.ts:96` vs `messages/lv/order.json:46` / `Neizdevās sākt maksājumu.` / `Neizde... | zīmols | Ieteicams: atsevišķi PROVIN un IRISS fallback attēli (zīmols), ne jaukti. | Parāds un PR 2. solis kavējas. |
| ERR-005 | #1759 | B2B sesijas iekļaut publiskajā analītikā vai nē | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| ERR-023 | #1759 | / ERR-023 / `components/admin/AdminOneautoIngestBar.tsx:56` vs `lib/asv-ingest-errors.ts:27` / `OneAutoAPI neatbildēj... | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| ERR-032 | #1759 | / ERR-032 / `components/admin/IrissWaybillSavePdfButton.tsx:99` / `Neizdevās - mēģini vēlreiz` / Formāli OK (ASCII `-... | teksts | Ieteicams: PDF nosaukumi bez personas datiem, vienāda politika visās valodās (`audit-report-pdf-filename`). | Parāds un PR 2. solis kavējas. |
| ERR-033 | #1759 | / ERR-033 / `lib/iriss-piedavajumi-types.ts:436-437` vs `lib/iriss-offer-client-link.ts:146` / `Mēģiniet` (piedāvājum... | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| ERR-034 | #1759 | / ERR-034 / `components/auction-archive-choice/AuctionArchiveChoiceView.tsx:64` / Zīmols `PROVIN` (bez `.LV`) / Atbil... | zīmols | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FB-010 | #1730 | **Atlikts (lēmums Claude/Nils):** FB-010 (`window.alert` aizstāšana), FB-022 (pretrunu žurnāls), FB-023 (presence), F... | drošība | Ieteicams: atmaksas un maksas ielādes ieraksts admin žurnālā ar aktoru. | Neauditētas naudas operācijas. |
| FB-022 | #1730 | it.todo("FB-022: contradiction-feedback POST failure visible or retried (lēmums Claude/Nils)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FB-023 | #1730 | it.todo("FB-023: order presence heartbeat failure policy (lēmums Claude/Nils)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FB-025 | #1730 | it.todo("FB-025: unify copied-toast duration and aria-live (lēmums Claude/Nils)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FB-026 | #1730 | it.todo("FB-026: AdminOrdersTable swipe failure uses inline not alert (lēmums Claude/Nils)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FF-003 | #1731 | / **FF-003** / Vidējs (konsekvence) / `MARKETPLACE_RADAR_LOADS_ENABLED` ir hardcoded `false`, kamēr pasūtījumu ielāde... | UX | Ieteicams: mērķētā analītika/reklāma tikai pēc piekrišanas; Vercel Analytics/Speed Insights - skaidrs juridiskais pamats (vajag Dizaineri). | GDPR/PTAC risks, nepareiza mērīšana. |
| FF-005 | #1731 | / **FF-005** / Vidējs (operācijas) / TheCarApi karogi pieņem tikai `true`, ne `1`/`yes`. / Migrēts uz `parseEnvBoolea... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FF-006 | #1731 | / **FF-006** / Zems / `ADMIN_GOOGLE_LOGIN_ENABLED` tikai `1`. / Migrēts ar to pašu striktumu; `.env.example` komentār... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FF-007 | #1731 | / **FF-007** / Vidējs / `TECH_RISK_V2` / `PROVIN_AUTO_SOURCES_COMPARISON` tikai `=== "1"`; `TECH_RISK_V2_ENABLED` fik... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FF-008 | #1731 | it.todo("FF-008: TRAINING_V2 un NEXT_PUBLIC_TRAINING_V2 server/client šķērsošana - lēmums Claude/Nils"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FF-009 | #1731 | / **FF-009** / Vidējs (izmaksas/AI) / `AI_HISTORICAL_REPORTS` noklusējums **ieslēgts**; papildu konteksts katram ✨ iz... | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FF-010 | #1731 | / **FF-010** / Vidējs (privātums/analītika) / `getTikTokPixelId()` lieto iebūvētu noklusējuma ID, ja env nav iestatīt... | UX | Ieteicams: mērķētā analītika/reklāma tikai pēc piekrišanas; Vercel Analytics/Speed Insights - skaidrs juridiskais pamats (vajag Dizaineri). | GDPR/PTAC risks, nepareiza mērīšana. |
| FF-011 | #1731 | it.todo("FF-011: NEXT_PUBLIC_DEALER_COVERAGE_HINT tikai === 1 - lēmums Claude/Nils"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FF-012 | #1731 | / **FF-012** / Zems (krātuve) / `IRISS_LISTINGS_STORE_RAW` tukšs = ieslēgts; var piepildīt Blob. / Preview/produkcijā... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FF-013 | #1731 | / **FF-013** / Vidējs (izmaksas/CPU) / `IRISS_LISTINGS_VIN_OCR` noklusējums ieslēgts (`?? "1"`). / Dokumentēt izslēgš... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FF-015 | #1731 | / **FF-015** / Zems (miris kods) / `AI_EXTRACT_DISABLED`, `PROVIN_KB_EUR_ACTIVE`, vairāki `SHOW_*` UI karogi - vienmē... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FF-016 | #1731 | it.todo("FF-016: REVIEW_ASK_AUTO_DISABLED un IRISS_WAYBILL_AUTO tikai === 1 - lēmums Claude/Nils"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FF-017 | #1731 | / **FF-017** / Zems (testi) / Nepilns testu pārklājums. / `env-boolean.test.ts` matrica + `feature-flags-audit.test.t... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FF-018 | #1731 | / **FF-018** / Zems / `CSDD_PAID_AUTO_B2B_ENABLED` opt-out pret opt-in galvenajam slēdzim. / RUNBOOK adminā = **lēmum... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FIN-017 | #1747 | / FIN-017 / Atlicis (lēmums Claude/Nils, TZ) / | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FONT-001 | #1744 | ### FONT-001 (atlikts, lēmums Claude/Nils) | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FONT-002 | #1744 | ### FONT-002 (atlikts, lēmums Claude/Nils) | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FONT-004 | #1744 | ### FONT-004 (atlikts, lēmums Claude/Nils) | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| FONT-009 | #1744 | ### FONT-009 (atlikts, lēmums Claude/Nils) | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| HOST-001 | #1741 | it.todo("HOST-001: www/preview nedrīkst kalpot /b2b-demo (lēmums Claude/Nils)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| IMG-FB | #1769 | Attēlu fallback: atsevišķi PROVIN un IRISS | zīmols | Ieteicams: atsevišķi PROVIN un IRISS fallback attēli (zīmols), ne jaukti. | Parāds un PR 2. solis kavējas. |
| KBD-002 | #1749 | Globālā meklēšana ar ⌘K | dizains | Ieteicams: ⌘K neaktivizēt, kamēr fokuss nav meklēšanas laukā. | Parāds un PR 2. solis kavējas. |
| KBD-003 | #1749 | Globālais ⌘S saglabāšana | dizains | Ieteicams: globālais ⌘S saglabā pasūtījumu; lokālos laukus atstāt pārlūka režīmā vai dokumentēt. | Parāds un PR 2. solis kavējas. |
| KBD-006 | #1749 | Diagonāle / vs pārlūka quick find | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| KBD-010 | #1749 | Globālais ⌘S saglabāšana | dizains | Ieteicams: globālais ⌘S saglabā pasūtījumu; lokālos laukus atstāt pārlūka režīmā vai dokumentēt. | Parāds un PR 2. solis kavējas. |
| KBD-011 | #1749 | WaybillReplaceDialog Esc politika | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| KBD-020 | #1749 | nav operatora īsceļu dokumentācijas | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| LNK-006 | #1726 | Konsultācijas lapa bez admin izvēlnes | UX | Ieteicams: pievienot izvēlnes saiti vai dokumentēt apzinātu «bāreni» ar iemeslu. | Parāds un PR 2. solis kavējas. |
| LNK-008 | #1726 | Pretrunu statistika tikai no /admin/statistika - nav globālās izvēlnes | UX | Ieteicams: pievienot izvēlnes saiti vai dokumentēt apzinātu «bāreni» ar iemeslu. | Parāds un PR 2. solis kavējas. |
| LNK-009 | #1726 | VIN dekoders ārpus navigācijas | UX | Ieteicams: pievienot izvēlnes saiti vai dokumentēt apzinātu «bāreni» ar iemeslu. | Zaudēti operatora dati. |
| MOB-004 | #1734 | it.todo("MOB-004: OrderForm input ≥16px mobilajā - lēmums Claude/Nils (caur Dizaineri)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOB-005 | #1734 | it.todo("MOB-005: OrderForm 1. solis VIN bez 10.5px fonta ievadē - lēmums Claude/Nils (caur Dizaineri)"); | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOB-006 | #1734 | it.todo("MOB-006: demo-mobile-narrow hero ievades ≥16px - lēmums Claude/Nils (caur Dizaineri)"); | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOB-007 | #1734 | it.todo("MOB-007: AdminSavableTextField mobilā ievade ≥16px - lēmums Claude/Nils (caur Dizaineri)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOB-008 | #1734 | it.todo("MOB-008: AdminListingAnalysis dense input nav 10px mobilajā - lēmums Claude/Nils (caur Dizaineri)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOB-009 | #1734 | it.todo("MOB-009: AdminMobileSearchField ≥16px - lēmums Claude/Nils (caur Dizaineri)"); | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOB-010 | #1734 | it.todo("MOB-010: IrissLogistikaNewPurchase VIN ievade ≥16px - lēmums Claude/Nils (caur Dizaineri)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOB-011 | #1734 | it.todo("MOB-011: IrissLogistikaRouteTemplates ievades ≥16px - lēmums Claude/Nils (caur Dizaineri)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOB-012 | #1734 | it.todo("MOB-012: AdminVinScanV4 pogas ≥44px mobilajā - lēmums Claude/Nils (caur Dizaineri)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOB-013 | #1734 | it.todo("MOB-013: Iriss sludinājumi skata pārslēgs ≥44px vai tikai ⋯ - lēmums Claude/Nils (caur Dizaineri)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOB-014 | #1734 | it.todo("MOB-014: IrissWaybillSaruna sūtīšanas poga ≥44px - lēmums Claude/Nils (caur Dizaineri)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOB-023 | #1734 | ### MOB-023 · dizaina izvēle · lēmums Claude/Nils (caur Dizaineri) | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOB-024 | #1734 | ### MOB-024 · dizaina izvēle · lēmums Claude/Nils (caur Dizaineri) | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOD-001 | #1735 | Nesaglabātu izmaiņu dialogs | dizains | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Zaudēti operatora dati. |
| MOD-002 | #1735 | fokusa atgriešana nav visos overlay (tikai useDialogA11y) | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOD-006 | #1735 | Nākamais: autoparks / lightbox / global search / publiskie overlays; nesaglabātu datu politika sūtīšanas logos (`MOD-... | dizains | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| MOD-010 | #1735 | Globālā meklēšana ar ⌘K | dizains | Ieteicams: ⌘K neaktivizēt, kamēr fokuss nav meklēšanas laukā. | Parāds un PR 2. solis kavējas. |
| MOD-011 | #1735 | Globālais ⌘S saglabāšana | dizains | Ieteicams: globālais ⌘S saglabā pasūtījumu; lokālos laukus atstāt pārlūka režīmā vai dokumentēt. | Parāds un PR 2. solis kavējas. |
| MOD-017 | #1735 | Sīkdatņu banner bez aria-modal | dizains | Ieteicams: mērķētā analītika/reklāma tikai pēc piekrišanas; Vercel Analytics/Speed Insights - skaidrs juridiskais pamats (vajag Dizaineri). | GDPR/PTAC risks, nepareiza mērīšana. |
| MOD-97 | #1716 | it.todo("lēmums Claude/Nils: kur un kad ievadīt/partnera IBAN ar MOD-97 validāciju"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOT-003 | #1751 | it.todo("MOT-003: tp5 brand idle pulse - «lēmums Claude/Nils» vai PRM CSS."); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOT-016 | #1751 | it.todo("MOT-016: Publiskā @view-transition { navigation: auto } - «lēmums Claude/Nils»."); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| MOT-018 | #1751 | it.todo("MOT-018: AdminCollapsibleShell grid-template-rows - «lēmums Claude/Nils»."); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| NAV-007 | #1770 | **Atvērti (lēmums Claude/Nils):** NAV-007, NAV-008, NAV-010, NAV-013, NAV-019. | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| NAV-008 | #1770 | / NAV-008 / `app/admin/(dashboard)/partneri/page.tsx:10` / B2B lapas bez PROVIN. / B2B audits prasa PROVIN. / `Partne... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| NAV-010 | #1770 | / NAV-010 / `app/admin/iriss/layout.tsx:19` / Layout title secība vs lapas. / Šablons nav vienots. / Saskaņot layout.... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| NAV-013 | #1770 | / NAV-013 / `components/admin/mobile/AdminMobileChrome.tsx:52` / IRISS TopBar noklusējuma atpakaļ uz `/admin/iriss`. ... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| NAV-019 | #1770 | Konsultācijas lapa bez admin izvēlnes | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PG-002 | #1723 | Stripe indeksa refresh nepaliek aiz 80×100 lapas bez brīdinājuma | drošība | Ieteicams: lapošana vai async eksports; UI brīdinājums, ja dati ir porcijā. | Dubulti maksājumi. |
| PG-004 | #1723 | orders/export atbalsta apjoma robežu vai async eksportu | UX | Ieteicams: lapošana vai async eksports; UI brīdinājums, ja dati ir porcijā. | Lēmumi uz nepilniem datiem. |
| PG-006 | #1723 | krāsu/ingest filtri un skaitītāji atbilst pilnai kopai vai dokumentētai porcijai | UX | Ieteicams: lapošana vai async eksports; UI brīdinājums, ja dati ir porcijā. | Parāds un PR 2. solis kavējas. |
| PG-013 | #1723 | Autoparks saraksts ar porciju vai virtualizāciju | UX | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Lēmumi uz nepilniem datiem. |
| PG-014 | #1723 | Autoparks process kārtošana dokumentēta vai kārto statusChangedAt | UX | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| PL-011 | #1743 | / PL-011 / `lib/termini/kalendars.ts:107` / `` `pēc ${r.daysLeft} dienām` `` (ja ≠1) / `pēc 21 dienām` (pareizi: `pēc... | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PL-013 | #1743 | / PL-013 / `messages/lv/partner.json:80` / `bulkResultOk`: `{count} pasūtījumi pieņemti` / `1 pasūtījumi` / `21 pasūt... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PL-016 | #1743 | / PL-016 / `messages/lv/partner.json:75` / `bulkSummary`: `{invalid} nederīgs` / `5 nederīgs` / Vienmēr vienskaitlis ... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PL-017 | #1743 | / PL-017 / `messages/lv/partner.json:79` / `bulkShortfall`: `Trūkst {count} kredītu` / `Trūkst 21 kredītu` → ģenitīvs... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PL-025 | #1743 | / PL-025 / `lib/oil-change-intervals.ts:523-524` / intervāla / intervāliem / `21 intervāliem` / Pareizs locījums + sk... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PL-027 | #1743 | / PL-027 / `lib/iriss-order-room.ts:613` / jaunu sludinājumu / `21 jaunus sludinājumus` → `21 jaunu sludinājumu`? / A... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PL-037 | #1743 | it.todo("PL-037: iriss-autoparks-v2-serviss-ui foto skaitlis (lēmums Claude/Nils)"); | UX | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| PL-046 | #1743 | / PL-046 / `components/admin/IrissOfferForm.tsx:668` / bilde ielādēta / `21 bildes vēl nav ielādētas` / Locīt visa fr... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PL-051 | #1743 | it.todo("PL-051: AdminDealerSendDialog failu/failiem (ģenitīvs/datīvs, lēmums Claude/Nils)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PL-058 | #1743 | / PL-058 / `lib/admin-push-shared.ts:88-90` / `neapmaksāti pasūtījumi` / `21 neapmaksāti pasūtījumi` → `21 neapmaksāt... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PL-059 | #1743 | **2. solis (PR #1743, 2025-12-04):** pievienots `lib/lv-plural.ts` (`lvUsesSingularNoun`, `Intl.PluralRules('lv')`, `... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PL-061 | #1743 | / PL-061 / `components/admin/AdminAuditSlaWarningBanner.tsx:51` / `atlikušas ${label}` - `label` ir `N h M min` / Gra... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PL-062 | #1743 | / PL-062 / `lib/dealer-review-score.ts:262` / `9,5 gadi` - decimāls vienmēr `gadi` / Lēmums Claude/Nils: atstāt `gadi... | UX | Ieteicams: mērķētā analītika/reklāma tikai pēc piekrišanas; Vercel Analytics/Speed Insights - skaidrs juridiskais pamats (vajag Dizaineri). | GDPR/PTAC risks, nepareiza mērīšana. |
| PL-064 | #1743 | / PL-064 / B2B, admin saraksti / Bieži `0` vispār nerāda vai kolektīvais daudzskaitlis / Lēmums Claude/Nils: `0 pasūt... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PRD-1720 | #1720 | Ātro vērtējumu kopsavilkuma logs (variants A) - ieviest pēc UI apstiprinājuma | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PWA-001 | #1740 | it.todo("PWA-001: publiskajai vietnei nav web app manifest - lēmums Claude/Nils (Dizaineris)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PWA-002 | #1740 | it.todo("PWA-002: publiskais theme-color bez prefers-color-scheme - lēmums Claude/Nils (Dizaineris)"); | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PWA-003 | #1740 | it.todo("PWA-003: publiskajai vietnei nav appleWebApp metadata - lēmums Claude/Nils (Dizaineris)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PWA-004 | #1740 | it.todo("PWA-004: PRO admin manifest trūkst 192x192 un maskable ikonu - lēmums Claude/Nils (Dizaineris)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PWA-005 | #1740 | it.todo("PWA-005: PRO admin manifest izmanto kopīgās /icon un /apple-icon - lēmums Claude/Nils (Dizaineris)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PWA-006 | #1740 | it.todo("PWA-006: PRO admin manifest theme_color nesakrīt ar tumšo runtime - lēmums Claude/Nils (Dizaineris)"); | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PWA-007 | #1740 | it.todo("PWA-007: IRISS manifest theme_color nesakrīt ar tumšo runtime - lēmums Claude/Nils (Dizaineris)"); | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PWA-010 | #1740 | B2B sesijas iekļaut publiskajā analītikā vai nē | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PWA-011 | #1740 | B2B sesijas iekļaut publiskajā analītikā vai nē | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PWA-012 | #1740 | it.todo("PWA-012: B2B demo nav PWA manifest - lēmums Claude/Nils (Dizaineris)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| PWA-013 | #1740 | it.todo("PWA-013: B2B demo zīmols bez manifest - lēmums Claude/Nils (Dizaineris)"); | zīmols | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| RE-018 | #1713 | / RE-018 / Atlikuši / produkts / pulksteņi / **lēmums Claude/Nils** / | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| RE-019 | #1713 | / RE-019 / Atlikuši / produkts / badge biežums / **lēmums Claude/Nils** / | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| RE-020 | #1713 | / RE-020 / Atlikuši / produkts / presence heartbeat / **lēmums Claude/Nils** / | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SA-02 | #1704 | / SA-02 / P2 (lēmums) / `next.config.ts` 107-109 / `experimental.serverActions` satur tikai `bodySizeLimit`; nav `all... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SCR-003 | #1765 | / SCR-003 / `IrissPasutijumiListClient.tsx` 197 / IRISS pasūtījumi / Meklēšanas `searchQuery` nav URL ne `sessionStor... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SCR-004 | #1765 | / SCR-004 / `IrissOrderRoom.tsx` 1018; `pasutijumi/[id]/page.tsx` 52 / IRISS pasūtījuma istaba / Cilne `useState`; UR... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SCR-005 | #1765 | / SCR-005 / `AutoparksV2List.tsx` 65-72, 262 / IRISS Autoparks / `owner`, `status`, `query`, `sort`, `inTradeOnly` ti... | dizains | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| SCR-006 | #1765 | / SCR-006 / `useWaybillPageOpenAtTop.ts` 20-23; `IrissPavadzimesListClient.tsx` 225 / Pavadzīmes / Katrā mount `scrol... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SCR-007 | #1765 | / SCR-007 / `IrissListingVirtualList.tsx` 42-59, 164-167 / Sludinājumi (desktop) / Atsevišķs `overflow-y-auto` kontei... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SCR-008 | #1765 | / SCR-008 / `IrissSludinajumiListClient.tsx` 498, 828, 1492; `IrissListingVirtualList.tsx` 56-58 / Sludinājumi / `rou... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SCR-009 | #1765 | / SCR-009 / `AdminShellMainWithMobilePull.tsx` 57-69 / Admin LIST (mobilais) / PTR izsauc `router.refresh()` no augša... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SCR-010 | #1765 | / SCR-010 / `B2bDemoOrdersClient.tsx` 65-73, 118-125 / B2B demo pasūtījumi / Statuss un lapa `useState`; `load()` aiz... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SCR-011 | #1765 | B2B sesijas iekļaut publiskajā analītikā vai nē | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Zaudēti operatora dati. |
| SCR-012 | #1765 | / SCR-012 / `AdminAuctionArchiveClient.tsx` 53-72; `AdminAuctionArchiveView.tsx` 209 / Izsoļu arhīvs (admin) / Viena ... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SCR-013 | #1765 | / SCR-013 / Next.js App Router (vispārīgi); `LenisProvider.tsx` 37-49 / Publiskā vietne / Jaunam maršrutam noklusējum... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SCR-015 | #1765 | / SCR-015 / `IrissLogistikaClient.tsx` 183-201; URL audits URL-017 / IRISS loģistika / `car`/`view` query daļēji; ska... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SD-003 | #1725 | Kešošana un revalidate politika | biznesa noteikums | Ieteicams: deploy politika - cenas/akcijas/blogi atjaunojas bez pilnas pārbūves (ISR/revalidate). | Parāds un PR 2. solis kavējas. |
| SD-004 | #1725 | Black Friday env switch works without full rebuild | biznesa noteikums | Ieteicams: deploy politika - cenas/akcijas/blogi atjaunojas bez pilnas pārbūves (ISR/revalidate). | Parāds un PR 2. solis kavējas. |
| SD-005 | #1725 | pricing hero amounts match checkout source after deploy policy | biznesa noteikums | Ieteicams: deploy politika - cenas/akcijas/blogi atjaunojas bez pilnas pārbūves (ISR/revalidate). | Parāds un PR 2. solis kavējas. |
| SD-011 | #1725 | Kešošana un revalidate politika | zīmols | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| SD-012 | #1725 | Kešošana un revalidate politika | biznesa noteikums | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| SE-002 | #1732 | **Nav darīts (lēmums Claude/Nils):** SE-002 globāla admin pāradresācija, SE-010, SE-021; SE-007 logout bez `next` ats... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SE-010 | #1732 | it.todo("SE-010: admin AI 401 teksts bez pāradresācijas (lēmums Claude/Nils)"); | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| SE-021 | #1732 | it.todo("SE-021: staff TOTP challenge novecojis ar mulsinošu kļūdas tekstu (lēmums Claude/Nils)"); | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-001 | #1764 | / TIP-001 / *Vispārīgi / P-01..P-11* / Tooltip arhitektūra / Nav vienota dokumentācijas / kanona starp admin `AdminIn... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-005 | #1764 | / TIP-005 / `AdminWhatsAppOpenButton.tsx:150-157` / Compact / icon WhatsApp / `title` satur numuru, `aria-label` visp... | UX | Ieteicams: fiksēt PD/PROVIN WhatsApp valodu un formatējumu vienā dokumentā. | Parāds un PR 2. solis kavējas. |
| TIP-016 | #1764 | / TIP-016 / `IrissOrderRoomHitCard.tsx:125` vs `IrissListDrawer.tsx:266` / Favorītu nosaukumi / «Saglabāt» / «Noņemt ... | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-017 | #1764 | / TIP-017 / `IrissScanFinds.tsx:149-150` / ★ «Saglabāt» / Atšķiras no citurējiem «Favorīts» / Dokumentēt radara konte... | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-018 | #1764 | / TIP-018 / `AdminFieldResetButton.tsx:7` / Noklusējuma `title` / «Nodzēst» vs citur «Dzēst» / Vienot: «Dzēst» / «Not... | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-019 | #1764 | / TIP-019 / `AdminClearSourceBlockButton.tsx` / Avota bloka notīrīšana / «Nodzēst…» formulējums / Salāgot ar TIP-018 ... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-020 | #1764 | / TIP-020 / `AdminAiPolishTextareaShell.tsx:114-117` / `AdminFieldResetButton` / `title="Nodzēst lauku"` / Kā TIP-018... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-022 | #1764 | **Parāda skaits (`TOOLTIPS_KNOWN_DEBT_COUNT`):** 21 (tikai `lēmums Claude/Nils` un atvērtie TIP-022, 034..037; TIP-03... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-023 | #1764 | / TIP-023 / `Tp5DesktopFeatureIconRow.tsx:138-145` / Feature ikonas `<button>` / Izskatās kā pogas, nav `onClick`; ho... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-024 | #1764 | / TIP-024 / `Tp5DesktopFeatureIconRow.tsx:84-91` / `FeatureTooltip` / Papildu teksts tikai hover CSS (nav touch) / Po... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-025 | #1764 | / TIP-025 / `demo/azvin/AzvinHero.tsx` / Feature ikonu rinda / Kā TIP-023 / TIP-024 / Kā TIP-024 / lēmums Claude/Nils / | biznesa noteikums | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-026 | #1764 | / TIP-026 / `B2bPartnerCatalog.tsx:224-285` / `GuaranteeInfoTip` / Atsevišķa implementācija no Tp5 / `AdminInfoTip` /... | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-027 | #1764 | / TIP-027 / `OrderDetailWorkspace.tsx:6265-6295` (apt.) / Portfelis / sūtīt pogas / Garš `title` kā vienīgais „dziļai... | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-030 | #1764 | / TIP-030 / `AdminOrderNote.tsx:318-333` (apt.) / Piezīmes pilnais teksts / Hover tooltip; touch bez hover / Click/to... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-031 | #1764 | / TIP-031 / `DzintarzemeTameSection.tsx:595` (apt.) / × noņemt / «Noņemt» kontekstā, citur «Dzēst» / Vienot pēc darbī... | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-032 | #1764 | / TIP-032 / `demo/azvin/AzvinLocaleSwitcher.tsx:49-68` / Valodas karogs / `aria-label` angliski «Language» / LV `aria... | UX | Ieteicams: fiksēt PD/PROVIN WhatsApp valodu un formatējumu vienā dokumentā. | Parāds un PR 2. solis kavējas. |
| TIP-037 | #1764 | / TIP-037 / `IrissListingCardActions.tsx:64-77` / «Detalizēti» / Responsive var pazaudēt tekstu; ir `title` / `aria-l... | teksts | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TIP-039 | #1764 | / TIP-039 / `messages/lv/partner.json:283` / `walletTopupTooltip` / Vienīgā LV atslēga ar «Tooltip» sufiksu / Pārdēvē... | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TXO-006 | #1766 | / TXO-006 / Atlicis / `AdminSourceBlockHeader.tsx` desktop garš label / lēmums Claude/Nils / | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TXO-007 | #1766 | / TXO-007 / Atlicis / `AdminSourceBlockHeader.tsx` phone `truncate` + `nowrap` / lēmums Claude/Nils / | dizains | Ieteicams: kopīga normalizācija checkout, admin un IRISS. | Parāds un PR 2. solis kavējas. |
| TXO-009 | #1766 | / TXO-009 / Atlicis / `PageBreadcrumbs.tsx` / lēmums Claude/Nils / | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TXO-013 | #1766 | / TXO-013 / Atlicis / `IrissOfferForm.tsx` virsraksts `truncate` / lēmums Claude/Nils / | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TXO-017 | #1766 | / TXO-017 / Atlicis / `AdminOrdersTable.tsx` desktop tabula / lēmums Claude/Nils / | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TXO-018 | #1766 | / TXO-018 / Atlicis / `AdminUnpaidOrdersPanel.tsx` / lēmums Claude/Nils / | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| TXO-019 | #1766 | / TXO-019 / Atlicis / `B2bPartnerRawData.tsx` servisa tabula / lēmums Claude/Nils / | dizains | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| UC-001 | #1729 | PRO pasūtījums - navigācija/tab aizvēršana bez lietotāja confirm, tikai flush | UX | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Zaudēti operatora dati. |
| UC-006 | #1729 | Blogu redaktors - nav nesaglabātu izmaiņu aizsardzības | UX | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| UC-008 | #1729 | it.todo("UC-008: B2B jauns partneris - Aizvērt bez apstiprinājuma (lēmums Claude/Nils)"); | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| UC-014 | #1729 | / UC-014 / V / `AutoparksV2Pamatdati.tsx:138-141` / Esc inline laukā / Ievade **netiek saglabāta**, bez brīdinājuma /... | UX | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| UC-016 | #1729 | Autoparks kabinets - cilnes maiņa nesagaida PATCH | UX | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| UC-017 | #1729 | Konsultācija - tikai localStorage beforeunload | UX | Ieteicams: pievienot izvēlnes saiti vai dokumentēt apzinātu «bāreni» ar iemeslu. | Parāds un PR 2. solis kavējas. |
| UC-021 | #1729 | Izmaksas CostEditForm - dubulta submit iespēja | UX | Ieteicams: definēt, kur obligāts apstiprinājums pirms navigācijas (PRO vs IRISS). | Parāds un PR 2. solis kavējas. |
| URL-005 | #1733 | / URL-005 / Atlikts / Ritināšana - **lēmums Claude/Nils** (`it.todo`) / | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| URL-016 | #1733 | / URL-016 / Atlikts / Cilnes / meklētājs - **lēmums Claude/Nils** / | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| URL-017 | #1733 | / URL-017 / Atlikts / Loģistikas skats - **lēmums Claude/Nils** / | UX | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| WA-004 | #1727 | it.todo("WA-004 (lēmums Claude/Nils): OrderDetailWorkspace sendReportWhatsappHref no šablona"); | personas dati | Ieteicams: fiksēt PD/PROVIN WhatsApp valodu un formatējumu vienā dokumentā. | Parāds un PR 2. solis kavējas. |
| WA-006 | #1727 | WhatsApp valodas politika | personas dati | Ieteicams: fiksēt PD/PROVIN WhatsApp valodu un formatējumu vienā dokumentā. | Parāds un PR 2. solis kavējas. |
| WA-007 | #1727 | it.todo("WA-007 (lēmums Claude/Nils): wa.listing_peek prefill ar operatora komentāru"); | personas dati | Ieteicams: izvēlēties vienu variantu no attiecīgā audita PR dokumentācijas pirms 2. soļa koda. | Parāds un PR 2. solis kavējas. |
| WA-017 | #1727 | daudzvalodu politika dokumentēta | personas dati | Ieteicams: fiksēt PD/PROVIN WhatsApp valodu un formatējumu vienā dokumentā. | Parāds un PR 2. solis kavējas. |

**Rindas kopā:** 243

---

## 2. Pretrunas ar repo noteikumiem (drīzāk labot, nevis lemt)

| ID | PR | Problēma | Ko darīt | Statuss |
|---|---:|---|---|---|
| EML-007 | #1758 | E-pasta audits min «PROVIN.LV vs Nils» parakstu | B2C `PROVIN.LV`, B2B tikai `PROVIN` (`business-legal-lv`) | labots `bc1803985` |
| EML-008 | #1758 | DZA paraksts ar personas vārdu | B2B bez personas vārda; DZA atsevišķs kanāls | labots `bc1803985` (DZA `DEALER_CHECK_DZA_FROM_NAME` paliek produkta lēmums) |
| WA-011 | #1727 | PROVIN vs IRISS brendings | Kanāla noteikumi; bez jaukšanas | labots `a2dbeb50d` |
| LNK-014 | #1726 | `provin.lv` vs `www.provin.lv` | Kanoniskais URL (`publicAuditsPlanCtaUrl`) | labots `89bff9c53` |
| (galvene) | #1734 | Sticky header admin mobilajā | `CLAUDE.md`: galvene nav sticky | labots `09ba2a3c7` (MOB-003) |
| (defise) | #1727, #1650 | Garā domuzīme UI tekstos | `no-em-dash.mdc`: tikai `-` | labots `a2dbeb50d` (WA-015); globāli PR #1650 jau 0 parāds |
| (km) | #1710 | Miles / imperiālās vienības | Klienta teksts tikai km | labots `951892b5e` (BidCars `parse-bidcars`) |

---

## 3. Grupēti lēmumi (izlemt vienā reizē)

### Sīkdatnes, analītika un reklāmas (AN, SD daļa)

`AN-001` (#1728), `AN-002` (#1728), `AN-003` (#1728), `AN-005` (#1728), `AN-008` (#1728), `AN-011` (#1728), `SD-003` (#1725), `SD-004` (#1725), `SD-005` (#1725), `SD-011` (#1725), `SD-012` (#1725)

### API virsma, cron un auth (API)

`API-004` (#1719), `API-005` (#1719), `API-006` (#1719), `API-008` (#1719), `API-009` (#1719), `API-012` (#1719), `API-013` (#1719), `API-014` (#1719), `API-019` (#1719), `API-021` (#1719)

### Idempotence un maksājumi (CC, DEALER-06)

`CC-012` (#1721), `CC-013` (#1721), `DEALER-06` (#1717)

### Admin žurnāls un atmaksas (AT)

`AT-014` (#1739), `AT-016` (#1739), `AT-022` (#1739)

### Navigācija un iekšējās saites (LNK)

`LNK-006` (#1726), `LNK-008` (#1726), `LNK-009` (#1726)

### Tastatūra un modāļi (KBD, MOD)

`KBD-002` (#1749), `KBD-003` (#1749), `KBD-006` (#1749), `KBD-010` (#1749), `KBD-011` (#1749), `KBD-020` (#1749), `MOD-001` (#1735), `MOD-002` (#1735), `MOD-006` (#1735), `MOD-010` (#1735), `MOD-011` (#1735), `MOD-017` (#1735), `MOD-97` (#1716)

### Lieli saraksti un eksports (PG)

`PG-002` (#1723), `PG-004` (#1723), `PG-006` (#1723), `PG-013` (#1723), `PG-014` (#1723)

### Nesaglabātas izmaiņas (UC)

`UC-001` (#1729), `UC-006` (#1729), `UC-008` (#1729), `UC-014` (#1729), `UC-016` (#1729), `UC-017` (#1729), `UC-021` (#1729)

### Normalizācija km/tālrunis/e-pasts (DEBT, DISPLAY)

`DEBT-013` (#1710), `DEBT-022` (#1710)

### E-pasti un zīmols (EML, WA, IMG, DLN)

`DLN-001` (#1771), `EML-009` (#1758), `IMG-FB` (#1769), `WA-004` (#1727), `WA-006` (#1727), `WA-007` (#1727), `WA-017` (#1727)

### Produkta/UI PR (1720, NAV, ERR, TXO u.c.)

`ADM-NAV` (#1770), `ERR-004` (#1759), `ERR-005` (#1759), `ERR-023` (#1759), `ERR-032` (#1759), `ERR-033` (#1759), `ERR-034` (#1759), `PRD-1720` (#1720)

### Krusteniski (viena politika vairākos ID)

- **⌘K / ⌘S:** KBD-002, KBD-003, MOD-010, MOD-011, KBD-010 - vienots operatora īsceļu dokuments.
- **Analītika:** AN-001..011 un SD-003..005 - vienots consent un deploy plāns.
- **Žurnāls:** AT-014, AT-016, AT-022 un CC-012..013 - naudas un API operāciju izsekojamība.
- **Zīmols sablonos:** EML-007/008, WA-011, WA-017, template-brand (PR #1623) - kopā ar Nila «jā» maksas integrācijām.

---

## 4. Top-15 ātrākie lēmumi

Īsi lēmumi ar mazu produkta risku vai jau skaidru noklusējumu repo noteikumos:

1. **LNK-011** (PR #1726): Dīlera dati ved uz VIN SCAN redirect - atstāt vai labot ceļu.
2. **API-007** (PR #1719): listing-peek publiskums - drošs, jau atvērts.
3. **MOD-021** (PR #1735): HeroOrderCard sheet scroll lock - tehnisks UX.
4. **AN-007** (PR #1728): UI «Mainīt sīkdatnes» - drošs labojums.
5. **FB-025** (PR #1730): Kopēt-toast ilgums - dizaina parametrs.
6. **PG-003** (PR #1723): Lapošanas politika dokumentācija.
7. **KBD-014** (PR #1749): Copilot Enter - apzināta uzvedība, tikai dokumentēt.
8. **UC-028** (PR #1729): Piedāvājums jauns - jau dokumentēts.
9. **DEALER-05** (PR #1717): Cron stale running - operatora brīdinājums.
10. **API-022** (PR #1719): Logistics cars dublikāts - konsolidācija.
11. **LNK-013** (PR #1726): /pasutit redirect - dokumentēt.
12. **SD-017** (PR #1725): unstable_cache tags - arhitektūras piezīme.
13. **MOD-020** (PR #1735): AdminOtherPdfMenu etalons - dokumentācija.
14. **KBD-018** (PR #1749): DealerExtraMenu tastatūra - etalons.
15. **PG-015** (PR #1723): Pavadzīmes jau lapo - apstiprināt kā pietiekamu.

---

## 5. Konteksts par atvērtajiem PR (latviski, īsumā)

| Diapazons | Kas notiek |
|---|---|
| #1771-#1768 | Jaunākie auditi: lejupielāžu nosaukumi, admin navigācija, attēlu fallback, merge karte #1700-#1766, parāda reģistrs |
| #1766-#1740 | Plašs UX/a11y/admin audits (teksti, modāļi, kešošana, API forma, CSS, e-pasti) - lielākā daļa 1. solis + daži P1 labojumi |
| #1720 | Ātro vērtējumu kopsavilkums - **CONFLICTING** ar `main` (`docs/komandu-zinojumi.md`) |
| #1719-#1700 | Biznesa plūsmas, statusi, promo, alerting, testu veselība, formāti, tīkla noturība |
| #1699-#1664 | Drošība, GDPR inventārs, SSRF, tokeni, webhook, staff P1/P2 |
| **Kopā atvērti** | **275** PR (2026-12-04) |

### CI un merge (no merge kartes #1768)

- **merge-tree CLEAN** pret `main` lielākajam audit blokam #1700-#1766, izņemot satura konfliktu **#1720**.
- **CI test FAILURE** (mērījuma brīdī): #1700, #1726, #1743, #1759, #1761 (daļa jau labota zarā, piem. #1759).
- **Nav** releja deploy nevienā audit PR.

### No `main` (bez atvērta PR)

- `docs/audits/` **nav** sapludināts `main` - lēmumu punkti dzīvo atvērtajos `cursor/*` zaros.
- `lib/*-audit.test.ts` uz `main` ir tikai `admin-mobile`, `email-i18n`, `template-greeting` (bez `it.todo` lēmumu blokiem).
- Produkta lēmumi koda komentāros (Nila datumi) paliek spēkā; šī pakete **ne**aizstāj tos, tikai audit parādu.

---

## 6. Nākamie soļi (ārpus šīs paketes)

1. Nils/Kārlis: apstiprina grupas (3. sadaļa) un atzīmē «drīzāk labot» kā implementācijas uzdevumus.
2. Dizaineris: cookie banner, kontrasts/z-index/TXO, ātro vērtējumu logs (#1720), attēlu fallback.
3. Pēc lēmumiem: atjaunināt `_parada-registrs.md` (PR #1767) un samazināt `KNOWN_DEBT_COUNT`.
4. `pakete/2026-12-04` vai secīgs squash - saskaņā ar `git-branch-pr-merge.mdc` (šī pakete **ne**iedarbina merge).

Ziņai: Andris
