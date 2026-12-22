#!/usr/bin/env bash
# Uzstāda pavadzīmju dežūru IZSLĒGTU (sausais režīms, taimeris nav ieslēgts). Palaist kā root pēc install-waybill-worker.sh.
# Esošu /etc/iriss-ttr/dezura.env nepārraksta un neko neieslēdz: soļi README-dezura.md.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
ttr=/root/iriss-ttr
bk="/root/backup-dezura-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$bk/ctl"
cp -a "$ttr"/ctl/dezura* "$bk/ctl/" 2>/dev/null || true
cp -a /etc/systemd/system/iriss-dezura* /etc/iriss-ttr/dezura.env "$bk/" 2>/dev/null || true
echo "backup: $bk"
[ -f "$ttr/ctl/waybill-scripts-core.mjs" ] || { echo "Vispirms install-waybill-scripts.sh un install-waybill-worker.sh" >&2; exit 2; }
install -d -m 700 "$ttr/state/dezura"
install -m 644 "$here"/dezura*.mjs "$here/dezura-noteikumi.md" "$ttr/ctl/"
for f in dezura dezura-agents dezura-mcp dezura-ctl; do node --check "$ttr/ctl/$f.mjs"; done
[ -e /etc/iriss-ttr/dezura.env ] || install -m 600 "$here/dezura.env.example" /etc/iriss-ttr/dezura.env
install -m 644 "$here/iriss-dezura.service" "$here/iriss-dezura.timer" "$here/iriss-dezura-agents.service" /etc/systemd/system/
systemctl daemon-reload
echo "Uzstādīts. Taimeris: $(systemctl is-enabled iriss-dezura.timer 2>/dev/null || true). Režīms: $(grep -E '^IRISS_DEZURA_(LIVE|AGENT)=' /etc/iriss-ttr/dezura.env | tr '\n' ' ')"
echo "Viens sausais cikls: systemctl start iriss-dezura.service && journalctl -u iriss-dezura -n 20 --no-pager"
