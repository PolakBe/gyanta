import { test } from "node:test";
import assert from "node:assert/strict";
import { excelCsv, isoSeconds, logFilename, logTotals, reconcileLog, validLogEntry } from "./mix-log.mjs";

const at = "2026-03-01T10:20:30.000Z";
const gram = { at, mode: "manual", unit: "g", a: 10.25, b: 5, total: 15.25 };
const volume = { at, mode: "total", unit: "ml", a: 2, b: 1, total: 3 };

test("validates stored entries", () => {
  assert.ok(validLogEntry(gram));
  for (const patch of [{ unit: "kg" }, { at: "bad date" }, { total: -1 }, { mode: "invalid" }, { a: "10" }]) {
    assert.ok(!validLogEntry({ ...gram, ...patch }));
  }
});

test("totals grams and milliliters separately", () => {
  assert.deepEqual(logTotals([gram, volume, gram]), [
    { unit: "g", count: 2, a: 20.5, b: 10, total: 30.5 },
    { unit: "ml", count: 1, a: 2, b: 1, total: 3 },
  ]);
});

test("redistributes both over- and under-pours over the remaining rounds", () => {
  for (const [logged, expected] of [[90, 85], [80, 90]]) {
    const plan = reconcileLog(260, logged, 1, 3);
    assert.equal(plan.roundsLeft, 2);
    assert.equal(plan.perRound, expected);
  }
  assert.equal(reconcileLog(260, 100, 1, 3, 100).perRound, 80);
});

test("flags conflicts with a maximum, exhausted rounds and a reached target", () => {
  const blocked = reconcileLog(260, 40, 1, 3, 100);
  assert.equal(blocked.roundsLeft, 2);
  assert.equal(blocked.minRounds, 3);
  assert.equal(blocked.perRound, null);
  const exhausted = reconcileLog(260, 250, 3, 3);
  assert.equal(exhausted.remaining, 10);
  assert.equal(exhausted.roundsLeft, 0);
  assert.equal(exhausted.perRound, null);
  assert.equal(reconcileLog(260, 261, 2, 3).overage, 1);
  assert.equal(reconcileLog(0.3, 0.1 + 0.2, 2, 3).remaining, 0);
});

test("CSV filename supports custom names and a timestamp fallback", () => {
  assert.equal(logFilename("  Fedél 1.CSV  ", at), "Fedél 1.csv");
  assert.equal(logFilename("Hajó/orr:próba", at), "Hajó-orr-próba.csv");
  assert.equal(logFilename("CON", at), "_CON.csv");
  assert.equal(logFilename("", at), "gyanta-keveresi-naplo-2026-03-01_10-20-30Z.csv");
});

test("CSV has UTF-8 BOM, semicolons and Hungarian decimal comma", () => {
  const csv = excelCsv([gram, volume]);
  assert.equal(csv[0], "\uFEFF");
  assert.equal(isoSeconds("2026-03-01T10:20:30.999Z"), "2026-03-01T10:20:30Z");
  assert.ok(csv.includes('"2026-03-01T10:20:30Z";"Külön megadott";"10,25";"5";"15,25";"g"\r\n'));
  assert.ok(csv.includes('"Arányból számolt";"2";"1";"3";"ml"'));
  const rounded = excelCsv([{ ...gram, a: 10.256, b: 5.12, total: 15.376 }]);
  assert.ok(rounded.includes('"10,26";"5,12";"15,38";"g"'));
});
