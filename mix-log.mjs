import { batchPlan } from "./calc.mjs";

const units = ["g", "ml"];
export const logModes = { total: "Arányból számolt", manual: "Külön megadott" };
export const isoSeconds = (at = new Date()) => new Date(at).toISOString().replace(/\.\d{3}Z$/, "Z");

export function logFilename(name, at = new Date()) {
  const clean = name.trim().replace(/\.csv$/i, "").replace(/[<>:"/\\|?*\p{Cc}]/gu, "-")
    .replace(/^[.\s]+|[.\s]+$/g, "");
  const timestamp = isoSeconds(at).replace("T", "_").replaceAll(":", "-");
  const base = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(clean) ? `_${clean}` : clean;
  return `${base || `gyanta-keveresi-naplo-${timestamp}`}.csv`;
}

export function validLogEntry(entry) {
  return entry && typeof entry.at === "string" && Number.isFinite(Date.parse(entry.at)) &&
    units.includes(entry.unit) && Object.hasOwn(logModes, entry.mode) &&
    [entry.a, entry.b, entry.total].every(value => Number.isFinite(value) && value > 0);
}

export function logTotals(entries) {
  return units.flatMap(unit => {
    const rows = entries.filter(row => row.unit === unit);
    if (!rows.length) return [];
    return [{
      unit, count: rows.length,
      ...rows.reduce((sum, row) => ({
        a: sum.a + row.a, b: sum.b + row.b, total: sum.total + row.total,
      }), { a: 0, b: 0, total: 0 }),
    }];
  });
}

export function reconcileLog(target, loggedTotal, loggedCount, plannedCount, max = null) {
  const delta = target - loggedTotal;
  const tolerance = 8 * Number.EPSILON * Math.max(target, loggedTotal);
  const remaining = delta > tolerance ? delta : 0;
  const overage = delta < -tolerance ? -delta : 0;
  const roundsLeft = plannedCount === null ? null : Math.max(0, plannedCount - loggedCount);
  let perRound = remaining && roundsLeft > 0 ? remaining / roundsLeft : null;
  let minRounds = null;
  if (remaining && max !== null) {
    minRounds = batchPlan(remaining, "max", max).count;
    if (roundsLeft < minRounds) perRound = null;
  }
  return { remaining, overage, roundsLeft, perRound, minRounds };
}

export const plainQuantity = new Intl.NumberFormat("hu-HU", { useGrouping: false, maximumFractionDigits: 2 });
const csvCell = (value) => `"${String(value).replaceAll('"', '""')}"`;
export function excelCsv(entries) {
  const headers = ["Időpont (UTC)", "Rögzítési mód", "A – gyanta", "B – edző", "Összesen", "Egység"];
  const rows = entries.map(({ at, mode, a, b, total, unit }) => [
    isoSeconds(at), logModes[mode], ...[a, b, total].map(n => plainQuantity.format(n)), unit,
  ]);
  return "\uFEFF" + [headers, ...rows].map(row => row.map(csvCell).join(";")).join("\r\n") + "\r\n";
}
