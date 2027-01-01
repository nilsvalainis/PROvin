import os, tempfile, unittest
os.environ.setdefault("GOOGLE_VIN_TOKEN", "x" * 20)
import guard as g
import server as s
V = "WVWZZZ3CZJE123456"


class T(unittest.TestCase):
    def setUp(self):
        self.p = tempfile.mktemp()
        self.c = g.db(self.p)

    def tearDown(self):
        os.unlink(self.p)

    def test_token(self):
        self.assertTrue(s.token_ok("Bearer " + "x" * 20, "x" * 20))
        self.assertFalse(s.token_ok("Bearer nepareizs", "x" * 20))
        self.assertFalse(s.token_ok("", "x" * 20))
        self.assertFalse(s.token_ok("Bearer ", ""))  # tukšs token nekad neatļauj

    def test_status_and_limit_kind(self):
        self.c.execute("insert into calls(ts,day,vin,credits,status) values(0,'2000-01-01','x',2400,'ok')")
        code, body = s.search_body(V, self.c, lambda *_: 1 / 0)
        self.assertEqual((body["ok"], body["reason"], body["limit"]), (False, "limits", "total"))
        self.assertEqual((body["used"], body["cap"]), (2400, 2400))

    def test_day_limit_kind(self):
        for i in range(g.DAY_CAP):
            g.reserve(self.c, str(i))
        _, body = s.search_body(V, self.c, lambda *_: 1 / 0)
        self.assertEqual((body["reason"], body["limit"]), ("limits", "day"))

    def test_bad_vin_spends_nothing(self):
        _, body = s.search_body("abc", self.c, lambda *_: 1 / 0)
        self.assertEqual(body["reason"], "vin")
        self.assertEqual(g.used(self.c), 0)

    def test_second_same_vin_is_cached(self):
        ok = lambda v, k: {"credits": 1, "organic": [{"title": v, "link": "https://a.example/x"}]}
        s.search_body(V, self.c, ok)
        _, body = s.search_body(V, self.c, lambda *_: 1 / 0)
        self.assertTrue(body["cached"])
        self.assertEqual(body["used"], 1)

    def test_tests_never_read_real_key(self):
        # caller ir viltots, tāpēc guard.key() netiek saukts (op-galv nav vajadzīgs)
        s.search_body(V, self.c, lambda v, k: {"organic": []})


if __name__ == "__main__":
    unittest.main()
