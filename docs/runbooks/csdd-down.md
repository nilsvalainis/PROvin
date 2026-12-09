# CSDD / e.csdd / OWS nepieejams

## Pazīmes

- **PROVIN pasūtījums**: CSDD bloks tukšs, e.csdd statuss `error` / `not_configured` (`lib/ecsdd-auto.ts:178-204`), numurzīmes → VIN josla ar kļūdu (`lib/order-vin-plate-resolution.ts`, `AdminOrderVinPlateResolutionBanner.tsx`).
- **IRISS pavadzīmes**: pieprasījums paliek `queued` / `in_progress`, pēc tam handoff Aivaram (`lib/iriss-waybill-requests.ts:322-330`, `WAYBILL_AUTO_QUEUED_TEXT`).
- **Autoparks**: brīdinājums par novecojušu CSDD reģistru (`components/admin/iriss-autoparks-v2/AutoparksV2RegistryFresh.tsx`).
- **Relejs**: `curl` uz Hetzner `http://127.0.0.1:8790/ecsdd/health` (`relay/provin-ecsdd/README.md`) vai Caddy `https://csdd-relay.provin.lv/ecsdd/health`.

## Pirmās 5 min

1. Atšķirt **Vercel** (PROVIN admin) no **releja** (e.csdd, pavadzīmju worker) - dažādi žurnāli.
2. IRISS: pavadzīmju sadaļā skatīt statusa tekstu (automātika / Aivars), neuzreiz mēģināt jaunu izrakstu uz aizņemta numura.
3. PROVIN: ja tikai viens pasūtījums - banneris "Atkārtot CSDD"; ja masveidā - releja `journalctl -u provin-ecsdd` (sk. README).

## Diagnoze

| Joma | Faili / env |
| --- | --- |
| e.csdd uzziņa (VIN/numurs) | `lib/ecsdd-auto.ts`, env `ECSDD_RELAY_URL`, `ECSDD_RELAY_TOKEN`, `ECSDD_AUTO_ENABLED` (`.env.example`) |
| Maksas CSDD izziņa pēc apmaksas | `lib/csdd-paid-auto.ts`, `lib/csdd-paid-auto-logic.ts` (`CSDD_PAID_AUTO_ENABLED`, `CSDD_PAID_AUTO_DAILY_MAX`) |
| Numurzīme → VIN adminā | `app/api/admin/order-plate-vin-resolve`, `components/admin/AdminOrderVinPlateResolutionBanner.tsx:36-40` |
| Pavadzīmes UI | `components/admin/IrissWaybillStopConfirm.tsx`, `lib/iriss-waybill-stop.ts:1-4` |
| Worker noteikumi (Hetzner) | `scripts/iriss-ttr/waybill-worker-core.mjs:2-5`, `lib/iriss-waybill-scripts.test.ts` |
| Tirdz. numuri (LV) | `components/admin/LvDealerPlate.tsx` (stāvokļi `loading` / `pending`) |
| Admin maršruti | `/admin/iriss/pavadzimes`, autoparks cilnes, PRO pasūtījums `/admin/orders/<id>` |

Ziņojums `e.csdd relejs nav pieslēgts` = trūkst `ECSDD_RELAY_URL` / token Vercel vidē, ne obligāti CSDD publiskā down (`lib/ecsdd-auto.ts:183`).

## Labošana

- **PROVIN**: pagaidīt releja atjaunošanu; pēc tam pasūtījumā **Atkārtot** CSDD (`POST /api/admin/order-plate-vin-resolve`).
- **e.csdd**: kill switch `ECSDD_AUTO_ENABLED=0` Vercel (`relay/provin-ecsdd/README.md`), restart `provin-ecsdd` uz servera - tikai Nils.
- **Pavadzīme jābeidz**: pēc CSDD atjaunošanas Aivara rinda (`WAYBILL_STOP_QUEUED_TEXT`) vai manuāls solis CSDD UI - **NEZINĀMS - jāpārbauda Aivars/Nils** detaļu SOP.
- **Reģistra fails novecojis**: `AutoparksV2RegistryFresh` norāda Dropbox rezerves ceļu - koordinēt ar Aivaru (`components/admin/iriss-autoparks-v2/AutoparksV2RegistryFresh.tsx:37`).

## Ko nedrīkst

- Automātikas/worker vārdā spiest CSDD **«Anulēt»** - tikai **«Pārtraukt!»** (`lib/iriss-waybill-stop.ts:1-2`, `scripts/iriss-ttr/waybill-scripts-core.mjs:516`).
- Spiest **«Paziņot klientam»** pavadzīmju robotā (`lib/iriss-waybill-scripts.test.ts:92-94`).
- Worker pats **pārtrauc** aktīvu pavadzīmi bez lietotāja apstiprināta stop pieprasījuma (`scripts/iriss-ttr/waybill-worker-core.mjs:2-3`).
- PROVIN admin: lietot CSDD "Anulēt", ja runbook nav verificēts UI tekstā - **NEZINĀMS - jāpārbauda Claude/Nils** (kods aizliedz tikai TTR worker).

## Atvērtie jautājumi

- Vai OWS un e.csdd vienlaicīgs down vienmēr iet caur vienu releju? **NEZINĀMS** - skatīt Caddy maršrutus `relay/`.
- Vai ir vienots statusa dashboard? Adminā tikai per-pasadzīme / per-pasūtījums.