#!/usr/bin/env python3
"""Google precīzs VIN caur Serper ar stingru uzskaiti (Nils 01.01.2027: griesti 2400 no 2500, vienreizēji).

Katrs meklējums tiek REZERVĒTS datubāzē PIRMS izsaukuma vienā atomiskā darījumā. Kļūda vai noildze rezervāciju
neatgriež (drošāk skaitīt par daudz). Tas pats VIN 30 dienas nāk no keša un neko netērē. Atslēgu nedrukā.
"""
import json, os, re, sqlite3, subprocess, sys, time, urllib.request

DB = os.environ.get("SERPER_DB", "/var/lib/provin-google-vin/uzskaite.sqlite")
TOTAL_CAP = 2400
DAY_CAP = 60
CACHE_S = 30 * 86400
VIN_RE = re.compile(r"^[A-HJ-NPR-Z0-9]{17}$")


def db(path=None):
    c = sqlite3.connect(path or DB, timeout=30, isolation_level=None)
    c.execute("create table if not exists calls(id integer primary key, ts integer, day text, vin text, credits integer default 1, status text, results integer)")
    c.execute("create table if not exists cache(vin text primary key, ts integer, body text)")
    return c


def used(c, day=None):
    q = "select coalesce(sum(credits),0) from calls" + (" where day=?" if day else "")
    return c.execute(q, (day,) if day else ()).fetchone()[0]


def reserve(c, vin, now=None):
    """Rindas id vai None, ja sasniegti griesti."""
    now = int(now or time.time())
    day = time.strftime("%Y-%m-%d", time.gmtime(now))
    c.execute("begin immediate")
    try:
        if used(c) >= TOTAL_CAP or used(c, day) >= DAY_CAP:
            c.execute("rollback")
            return None
        rid = c.execute("insert into calls(ts,day,vin,status) values(?,?,?,'reserved')", (now, day, vin)).lastrowid
        c.execute("commit")
        return rid
    except BaseException:
        c.execute("rollback")
        raise


def key():
    """Atslēga: vispirms servisa env SERPER_API_KEY (systemd EnvironmentFile), citādi 1Password (op-galv). Nekad netiek drukāta."""
    env = os.environ.get("SERPER_API_KEY", "").strip()
    if env:
        return env
    out = subprocess.run(["op-galv", "item", "get", "loim4lda5hraol5abpryn3pgkq", "--vault", "Cowork Claude", "--format", "json"], capture_output=True, text=True, check=True).stdout
    return next(f["value"] for f in json.loads(out)["fields"] if f["id"] == "notesPlain").strip()


def call(vin, k):
    req = urllib.request.Request("https://google.serper.dev/search", data=json.dumps({"q": f'"{vin}"', "num": 10, "autocorrect": False}).encode(), headers={"X-API-KEY": k, "Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=25))


def exact(body, vin):
    """Tikai organiskie rezultāti (ne reklāmas), kuros VIN ir burtiski."""
    hit = lambda o: vin in re.sub(r"[\s\-]", "", json.dumps(o, ensure_ascii=False)).upper()
    return [{"title": o.get("title"), "link": o.get("link"), "snippet": o.get("snippet"), "date": o.get("date")} for o in body.get("organic", []) if hit({k: o.get(k) for k in ("title", "link", "snippet", "attributes", "sitelinks")})]


def search(vin, k=None, c=None, caller=call):
    vin = vin.strip().upper()
    if not VIN_RE.match(vin):
        return {"ok": False, "reason": "vin"}
    c = c or db()
    row = c.execute("select ts,body from cache where vin=?", (vin,)).fetchone()
    if row and time.time() - row[0] < CACHE_S:
        body = json.loads(row[1])
        return {"ok": True, "cached": True, "results": exact(body, vin), "total": len(body.get("organic", []))}
    rid = reserve(c, vin)
    if rid is None:
        return {"ok": False, "reason": "limits"}
    try:
        body = caller(vin, k or key())
    except Exception as e:  # rezervācija paliek ieskaitīta
        c.execute("update calls set status=? where id=?", (f"error {type(e).__name__} {getattr(e, 'code', '')}".strip(), rid))
        return {"ok": False, "reason": "error", "detail": f"{type(e).__name__} {getattr(e, 'code', '')}"}
    res = exact(body, vin)
    c.execute("update calls set status='ok', credits=max(1,?), results=? where id=?", (int(body.get("credits") or 1), len(res), rid))
    c.execute("insert or replace into cache values(?,?,?)", (vin, int(time.time()), json.dumps(body, ensure_ascii=False)))
    return {"ok": True, "cached": False, "results": res, "total": len(body.get("organic", []))}


if __name__ == "__main__":
    c = db()
    if sys.argv[1:] == ["status"]:
        print(json.dumps({"used": used(c), "cap": TOTAL_CAP, "today": used(c, time.strftime("%Y-%m-%d", time.gmtime())), "day_cap": DAY_CAP}))
    else:
        k = key()
        for v in sys.argv[1:]:
            print(json.dumps({"vin": v, **search(v, k, c)}, ensure_ascii=False))
