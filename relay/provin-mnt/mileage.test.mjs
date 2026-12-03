// node --test mileage.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mileageFromTables, resolveMileage, sanitizeMileage } from "./mileage.mjs";

// Īsta releja atbilde 2026-12 (Lexus LM350h), saīsināta; polises nr. aizstāts ar izdomātu tāda paša garuma numuru.
const TABLES = [
  { headers: ["", "Dokumendi nr", "Kindlustusandja", "Tüüp", "Kehtiv alates", "Kehtiv kuni"], rows: [["OK", "LK123456789", "If P&C Insurance AS", "Leping", "17.12.2025", "Tulevikus"]] },
  { headers: ["Kuupäev", "Läbisõit", "Toiming", "Sisestaja", "Ülevaatusliik"], rows: [["05.02.2026", "14063", "Parandusmeetme rakendamine", "Toyota Baltic Aktsiaselts", "-"]] },
  { headers: ["Teljed", "Rehvid", "Lubatud suurim teljekoormus", "Registri teljekoormus", "Juhttelg", "Veotelg"], rows: [["1.telg", "225/55R19 103H", "1440 kg", "1440 kg", "OK", "OK"]] },
  { headers: ["Kuupäev", "Toiming"], rows: [["16.12.2024", "Registreerimine Eestis, Tellitud numbrimärk väljastatud"]] },
];

test("nobraukums tikai no Läbisõit tabulas, OCTA polises nr. netiek ņemts", () => {
  assert.deepEqual(mileageFromTables(TABLES), [{ date: "2026-02-05", odometerKm: 14063 }]);
});

test("resolveMileage: bez grafika ņem Läbisõit tabulu", () => {
  assert.deepEqual(resolveMileage({ mileage: [], tables: TABLES }), [{ date: "2026-02-05", odometerKm: 14063 }]);
});

test("resolveMileage: grafiks + tabula bez dublikātiem", () => {
  const r = resolveMileage({ mileage: [{ date: "2026-02-05", odometerKm: 14063, extra: [] }, { date: "2025-01-10", odometerKm: 9000 }], tables: TABLES });
  assert.deepEqual(r.map((x) => [x.date, x.odometerKm]), [["2026-02-05", 14063], ["2025-01-10", 9000]]);
});

test("sanity: >2 000 000 km ignorē", () => {
  assert.deepEqual(sanitizeMileage([{ date: "2025-12-17", odometerKm: 123456789 }, { date: "2026-02-05", odometerKm: 14063 }]), [{ date: "2026-02-05", odometerKm: 14063 }]);
});

test("Läbisõit ar atstarpēm / km", () => {
  const t = [{ headers: ["Kuupäev", "Läbisõit"], rows: [["01.03.2024", "123 456 km"], ["02.03.2024", "-"]] }];
  assert.deepEqual(mileageFromTables(t), [{ date: "2024-03-01", odometerKm: 123456 }]);
});
