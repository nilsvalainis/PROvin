#!/usr/bin/env bash
# Uzstāda iriss-waybill-worker (pēc install-vpn-ctl.sh). Palaist kā root: bash install-waybill-worker.sh
# Noklusējumā DRY-RUN (tikai logo, ko darītu). Īstai izrakstīšanai /etc/iriss-ttr/env: IRISS_WAYBILL_WORKER_LIVE=1
# un Vercel IRISS_WAYBILL_AUTO=1. Pirms tam pārbaudi refill.js/save.js līgumu (README.md).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bk="/root/backup-pavadzimes-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$bk"
cp -a /etc/systemd/system/iriss-waybill-worker.service "$bk/" 2>/dev/null || true
cp -a /root/iriss-ttr/ctl "$bk/ctl" 2>/dev/null || true
echo "backup: $bk"
[ -f /etc/iriss-ttr/env ] || { echo "TRŪKST /etc/iriss-ttr/env" >&2; exit 2; }
mkdir -p /root/iriss-ttr/ctl
# 20.11: worker siltajā režīmā (IRISS_WAYBILL_WARM_BROWSER, nokl. ieslēgts) pats ielādē draiveri un skriptu kodolu no ctl/.
install -m 644 "$here/csdd-sync-schedule.mjs" "$here/waybill-worker-core.mjs" "$here/waybill-worker.mjs" "$here/plates-sync-now.mjs" \
  "$here/waybill-warm-core.mjs" "$here/dezura-worker.mjs" "$here/waybill-driver.mjs" "$here/waybill-scripts-core.mjs" "$here/csdd-waybills-core.mjs" "$here/csdd-models-core.mjs" "$here/csdd-address-core.mjs" "$here/csdd-company-core.mjs" "$here/csdd-portal-job.mjs" \
  "$here/csdd-login-guard.cjs" "$here/csdd-login-ctl.mjs" /root/iriss-ttr/ctl/
node --check /root/iriss-ttr/ctl/waybill-worker.mjs
install -m 644 "$here/iriss-waybill-worker.service" /etc/systemd/system/iriss-waybill-worker.service
systemctl daemon-reload
# Izslēgtu servisu instalācija NEIESLĒDZ (pēc konta apturēšanas to dara cilvēks, README "Droša atsākšana").
if systemctl is-enabled --quiet iriss-waybill-worker; then
  systemctl restart iriss-waybill-worker
  systemctl is-active iriss-waybill-worker
else
  echo "serviss ir izslēgts un tāds paliek; ieslēgt: systemctl enable --now iriss-waybill-worker"
fi
journalctl -u iriss-waybill-worker -n 5 --no-pager
