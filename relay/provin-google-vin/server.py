#!/usr/bin/env python3
"""PROVIN Google precīzs VIN relejs (Hetzner): 127.0.0.1:8795, Bearer token, aiz Caddy /google-vin/*.

Visa uzskaite un griesti ir guard.py (2400 kopā, 60 dienā, kešs 30 dienas). Šis serviss tikai dod HTTP un token.
Vide (/etc/provin-google-vin.env, root 600):
  GOOGLE_VIN_TOKEN    obligāts (>= 16). Vercel to lieto kā IRISS_LISTINGS_RELAY_TOKEN (tā pati vērtība)
  SERPER_API_KEY      Serper atslēga (vai, ja nav, guard.key() lasa 1Password caur op-galv)
  GOOGLE_VIN_HOST/PORT  noklusējums 127.0.0.1 / 8795
  SERPER_DB           noklusējums /var/lib/provin-google-vin/uzskaite.sqlite
API (prefikss /google-vin netiek noņemts Caddy pusē):
  GET /google-vin/health             bez auth: {"ok":true}
  GET /google-vin/status             Bearer: {used, cap, today, day_cap}
  GET /google-vin/search?vin=...     Bearer: rezultāti (tikai šeit var tikt iztērēts 1 meklējums; kešs 30 d bez maksas)
  GET /google-vin/?vin=...           tas pats, kas /search
"""
import hmac
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import guard

PREFIX = "/google-vin"
HOST = os.environ.get("GOOGLE_VIN_HOST", "127.0.0.1")
PORT = int(os.environ.get("GOOGLE_VIN_PORT", "8795"))
TOKEN = os.environ.get("GOOGLE_VIN_TOKEN", "").strip()

# Viens meklējums vienlaikus: divi vienādi pieprasījumi vienlaikus nekad neiztērē divus kredītus (otrais nāk no keša).
_LOCK = threading.Lock()


def status_body(c):
    today = time.strftime("%Y-%m-%d", time.gmtime())
    return {"used": guard.used(c), "cap": guard.TOTAL_CAP, "today": guard.used(c, today), "day_cap": guard.DAY_CAP}


def search_body(vin, c=None, caller=None):
    """(http_status, json). Izsauc guard.search; 'limits' sadala uz total/day."""
    c = c or guard.db()
    with _LOCK:
        out = guard.search(vin, "viltots", c, caller) if caller else guard.search(vin, c=c)
    if not out.get("ok") and out.get("reason") == "limits":
        st = status_body(c)
        out = {**out, "limit": "total" if st["used"] >= guard.TOTAL_CAP else "day"}
    return 200, {**out, **status_body(c)}


def token_ok(header, token=None):
    token = TOKEN if token is None else token
    given = header[7:].strip() if header.startswith("Bearer ") else ""
    return bool(token) and hmac.compare_digest(given.encode(), token.encode())


class Handler(BaseHTTPRequestHandler):
    server_version = "provin-google-vin"

    def log_message(self, fmt, *args):  # nekad neloģējam vaicājuma rindu (tajā ir VIN)
        pass

    def _send(self, code, body):
        raw = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("cache-control", "no-store")
        self.send_header("content-length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        u = urlparse(self.path)
        path = u.path.rstrip("/") or "/"
        if path == PREFIX + "/health":
            return self._send(200, {"ok": True})
        if not token_ok(self.headers.get("Authorization", "")):
            return self._send(401, {"ok": False, "error": "unauthorized"})
        try:
            if path == PREFIX + "/status":
                return self._send(200, {"ok": True, **status_body(guard.db())})
            if path in (PREFIX, PREFIX + "/search"):
                vin = (parse_qs(u.query).get("vin") or [""])[0]
                code, body = search_body(vin)
                return self._send(code, body)
        except Exception as e:  # noteikti neatklājam detaļas (tajās var būt URL ar atslēgu)
            return self._send(500, {"ok": False, "reason": "error", "detail": type(e).__name__})
        return self._send(404, {"ok": False, "error": "not_found"})


def main():
    if len(TOKEN) < 16:
        print("GOOGLE_VIN_TOKEN nav iestatīts vai par īsu (>= 16). Serviss nestartē.", file=sys.stderr)
        sys.exit(1)
    guard.db()  # izveido tabulas un pārbauda piekļuvi pirms klausīšanās
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()


if __name__ == "__main__":
    main()
