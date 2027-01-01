import os, tempfile, threading, unittest
import guard as g
V = "WVWZZZ3CZJE12345"
class T(unittest.TestCase):
    def setUp(s): s.p = tempfile.mktemp(); g.db(s.p)
    def tearDown(s): os.unlink(s.p)
    def test_total_cap_parallel(s):
        c = g.db(s.p); c.execute("insert into calls(ts,day,vin,credits,status) values(0,'2000-01-01','x',2395,'ok')")
        ok = []
        def w(i):
            if g.reserve(g.db(s.p), str(i)): ok.append(i)
        t = [threading.Thread(target=w, args=(i,)) for i in range(20)]; [x.start() for x in t]; [x.join() for x in t]
        s.assertEqual(len(ok), 5); s.assertEqual(g.used(c), 2400)
    def test_error_counts_and_cache_free(s):
        c = g.db(s.p)
        def bad(v, k): raise TimeoutError()
        s.assertEqual(g.search(V + "6", "k", c, bad)["reason"], "error"); s.assertEqual(g.used(c), 1)
        ok = lambda v, k: {"credits": 2, "organic": [{"title": v, "link": "a"}, {"title": "cits", "link": "b"}]}
        s.assertEqual(len(g.search(V + "6", "k", c, ok)["results"]), 1); s.assertEqual(g.used(c), 3)
        s.assertTrue(g.search(V + "6", "k", c, ok)["cached"]); s.assertEqual(g.used(c), 3)
    def test_day_cap_and_bad_vin(s):
        c = g.db(s.p)
        for i in range(g.DAY_CAP): g.reserve(c, str(i))
        s.assertEqual(g.search(V + "6", "k", c, lambda *_: 1 / 0)["reason"], "limits")
        s.assertEqual(g.search("x", "k", c)["reason"], "vin")
if __name__ == "__main__": unittest.main()
