#!/usr/bin/env bash
# PROVIN Google precizs VIN relejs: uzstadisana uz Hetzner. Palaist ka root no izpakosanas mapes.
# Neaiztiek citus servisus un Caddy. Env failu neaiztiek, ja jau eksiste. Uzskaites datubazi (skaititajus) NEdzes.
set -euo pipefail
export PATH="$PATH:/usr/sbin:/sbin"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd /
APP_DIR=/opt/provin-google-vin
DATA_DIR=/var/lib/provin-google-vin
ENV_FILE=/etc/provin-google-vin.env
SERVICE_USER=provin-google-vin

[[ $EUID -eq 0 ]] || { echo "Palaist ka root." >&2; exit 1; }
[[ -f "$SRC_DIR/server.py" && -f "$SRC_DIR/guard.py" ]] || { echo "Nav server.py/guard.py: $SRC_DIR" >&2; exit 1; }

id -u "$SERVICE_USER" >/dev/null 2>&1 || useradd --system --home "$DATA_DIR" --shell /usr/sbin/nologin "$SERVICE_USER"
mkdir -p "$APP_DIR" "$DATA_DIR"

# Kods: tikai .py faili (testi netiek likti servisa mape; guard.py vecais variants paliek backup).
if [[ -f "$APP_DIR/guard.py" ]]; then cp -a "$APP_DIR/guard.py" "$APP_DIR/guard.py.bak-$(date +%Y%m%d-%H%M)"; fi
install -m 644 "$SRC_DIR/guard.py" "$SRC_DIR/server.py" "$APP_DIR/"
chown -R root:root "$APP_DIR"

# Datu mape: servisa lietotajs raksta sqlite (+journal). Testa atbildes (test20.jsonl u.c.) paliek root-only.
chown "$SERVICE_USER:$SERVICE_USER" "$DATA_DIR"
chmod 750 "$DATA_DIR"
for f in "$DATA_DIR"/uzskaite.sqlite*; do [[ -e "$f" ]] && chown "$SERVICE_USER:$SERVICE_USER" "$f" && chmod 600 "$f"; done
for f in "$DATA_DIR"/*.jsonl "$DATA_DIR"/*.txt; do [[ -e "$f" ]] && chown root:root "$f" && chmod 600 "$f"; done

if [[ ! -f "$ENV_FILE" ]]; then
  install -m 600 -o root -g root "$SRC_DIR/provin-google-vin.env.example" "$ENV_FILE"
  echo "Env paraugs -> $ENV_FILE. AIZPILDI GOOGLE_VIN_TOKEN un SERPER_API_KEY (nedruka!), tad: systemctl restart provin-google-vin"
fi
chmod 600 "$ENV_FILE"

install -m 644 "$SRC_DIR/systemd/provin-google-vin.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable provin-google-vin.service
echo "Gatavs. Pec env aizpildisanas: systemctl restart provin-google-vin; curl -s http://127.0.0.1:8795/google-vin/health"
