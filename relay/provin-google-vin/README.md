# provin-google-vin: Google precīzs VIN (Serper) ar stingru uzskaiti

Meklē internetā pēdiņās liktu VIN (`"VIN"`) caur Serper un atgriež tikai organiskos rezultātus, kuros VIN ir burtiski.
Izmanto VIN SCAN avots «Google (precīzs VIN)» (`lib/vin-scan/google-vin.ts`), tikai adminam.

## Kredītu aizsardzība (griesti kodā, ne env)

| Kas | Vērtība | Kur |
| --- | --- | --- |
| Kopā par visu laiku (vienreizēji, nekad vairāk) | 2400 (Serper bezmaksas 2500, 100 rezerve) | `guard.py` `TOTAL_CAP` |
| Dienā (UTC) | 60 | `guard.py` `DAY_CAP` |
| Kešs | 30 dienas uz VIN, bez maksas | `guard.py` `CACHE_S` |
| Rezervācija | pirms izsaukuma, atomiski (`begin immediate`); kļūda/noildze kredītu neatgriež | `guard.reserve` |
| Vienlaicīgi | viens meklējums reizē (`server.py` slēdzene), tas pats VIN divreiz nekad netērē divreiz | `server.py` |

Uzskaite: SQLite `/var/lib/provin-google-vin/uzskaite.sqlite` (tur jau ir 20 testa VIN skaitītāji un kešs; install.sh tos NEdzēš).
Atslēga un token nekad nenonāk repo, žurnālā vai atbildēs. Vaicājumu rindas (ar VIN) serviss neloģē.

## API (127.0.0.1:8795, prefikss `/google-vin` netiek noņemts)

| Metode | Ceļš | Auth | Atbilde |
| --- | --- | --- | --- |
| GET | `/google-vin/health` | nav | `{"ok":true}` |
| GET | `/google-vin/status` | Bearer | `{ok, used, cap, today, day_cap}` |
| GET | `/google-vin/search?vin=...` (arī `/google-vin/?vin=`) | Bearer | `{ok, cached, results[{title,link,snippet,date}], total, used, cap, today, day_cap}` vai `{ok:false, reason: vin \| limits \| error, limit?: total \| day}` |

## Vercel puse (jaunu env nevajag)

`lib/vin-scan/google-vin.ts` ņem `IRISS_LISTINGS_RELAY_URL` (`https://csdd-relay.provin.lv/listings`), aizstāj ceļu ar `/google-vin`
un lieto `IRISS_LISTINGS_RELAY_TOKEN`. Tāpēc serverī `GOOGLE_VIN_TOKEN` jābūt TAI PAŠAI vērtībai kā `LISTINGS_RELAY_TOKEN`
(`/etc/provin-listings.env`). Ja tomēr vajag atsevišķu: Vercel `GOOGLE_VIN_RELAY_URL` + `GOOGLE_VIN_RELAY_TOKEN` (tiem ir priekšroka).

## Izvietošana (galvenais, root uz 37.27.149.106)

Nevienu esošo servisu un Caddy šis solis neaiztiek, līdz Caddy blokam (5. solis). Serviss bez aizpildīta env nestartē.

```bash
# 1. kods uz serveri (no repo saknes)
tar -C relay/provin-google-vin -czf - . \
| ssh root@37.27.149.106 'rm -rf /root/provin-google-vin-src && mkdir -p /root/provin-google-vin-src && tar -C /root/provin-google-vin-src -xzf - && bash /root/provin-google-vin-src/install.sh'

# 2. testi uz servera (viltots izsaucējs, tīklā neiet)
cd /root/provin-google-vin-src && python3 -m unittest -q

# 3. env (nedrukā vērtības!). Token = tas pats, kas LISTINGS_RELAY_TOKEN
nano /etc/provin-google-vin.env          # GOOGLE_VIN_TOKEN, SERPER_API_KEY (no 1Password: op-galv item get loim4lda5hraol5abpryn3pgkq --vault "Cowork Claude")
systemctl restart provin-google-vin

# 4. pārbaude (bez Serper izsaukuma)
systemctl status provin-google-vin --no-pager
curl -s http://127.0.0.1:8795/google-vin/health                                   # {"ok":true}
curl -s -H "Authorization: Bearer $(grep ^GOOGLE_VIN_TOKEN= /etc/provin-google-vin.env | cut -d= -f2-)" http://127.0.0.1:8795/google-vin/status   # used=20 (testa VIN), cap=2400
```

5. Caddy (`csdd-relay.provin.lv` blokā, blakus `/listings/*`), tad `caddy validate` un `systemctl reload caddy` (pirms tam backup `Caddyfile.bak-...`):

```caddyfile
handle /google-vin/* {
    reverse_proxy 127.0.0.1:8795
}
```

6. Ārējā pārbaude (tikai status, Serper netiek saukts): `curl -s -H "Authorization: Bearer <token>" https://csdd-relay.provin.lv/google-vin/status`.
   Pirmais īstais meklējums - admina VIN SCAN ar jaunu VIN (1 kredīts).

Rollback: `systemctl disable --now provin-google-vin`; Vercel avots tad rāda «Google meklēšana nav pieslēgta» un nekā netērē.
Testi: `python3 -m unittest -q` šajā mapē (`test_guard.py`, `test_server.py`); Vercel puse `npx vitest run lib/vin-scan/google-vin.test.ts`.
