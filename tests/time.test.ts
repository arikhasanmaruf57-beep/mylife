import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, localParts, nextDate, occurrences, streak, zonedToUtc } from "../lib/time";

test("konversi zona waktu Jakarta", () => {
  assert.equal(zonedToUtc("2026-12-29T08:00", "Asia/Jakarta").toISOString(), "2026-12-29T01:00:00.000Z");
  assert.equal(localParts(new Date("2026-12-28T17:30:00Z"), "Asia/Jakarta"), "2026-12-29T00:30");
});
test("bulanan tanggal 31 tidak bergeser", () => {
  assert.equal(nextDate("2027-01-31", "monthly", "2027-01-31"), "2027-02-28");
  assert.equal(nextDate("2027-01-31", "monthly", "2027-02-28"), "2027-03-31");
});
test("jadwal mingguan dengan batas akhir", () => {
  assert.deepEqual(occurrences("2027-01-04T19:00", "weekly", "2027-01-01", "2027-01-31", "2027-01-18"),
    ["2027-01-04T19:00", "2027-01-11T19:00", "2027-01-18T19:00"]);
});
test("streak", () => {
  assert.deepEqual(streak(["2027-01-01", "2027-01-02", "2027-01-03", "2027-01-06"], "2027-01-07"), { current: 1, best: 3 });
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});
