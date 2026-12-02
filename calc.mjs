const check = (condition) => {
  if (!condition) throw new RangeError("Érvénytelen vagy túl nagy szám.");
};
const positive = (n) => check(Number.isFinite(n) && n > 0);
const nonnegative = (n) => check(Number.isFinite(n) && n >= 0);

export function mix(aParts, bParts, mode, amount) {
  [aParts, bParts, amount].forEach(positive);
  check(["a", "b", "total"].includes(mode));
  const sum = aParts + bParts;
  positive(sum);
  const aShare = aParts / sum;
  const bShare = bParts / sum;
  const total = mode === "a" ? amount / aShare : mode === "b" ? amount / bShare : amount;
  const a = mode === "a" ? amount : total * aShare;
  const b = mode === "b" ? amount : total * bShare;
  [a, b, total].forEach(positive);
  return { a, b, total };
}

export function layer(area, gsm, count, resinPerFiber) {
  [area, gsm].forEach(positive);
  check(Number.isSafeInteger(count) && count > 0);
  nonnegative(resinPerFiber);
  const fiber = area * gsm * count;
  const resin = fiber * (resinPerFiber / 100);
  positive(fiber);
  nonnegative(resin);
  return { fiber, resin };
}

export function hoseVolume(length, id) {
  [length, id].forEach(positive);
  // mm² × 1000 mm/m ÷ 1000 mm³/mL
  const ml = Math.PI * (id / 2) ** 2 * length;
  positive(ml);
  return ml;
}

export function batchPlan(total, mode, value) {
  [total, value].forEach(positive);
  check(mode === "max" || mode === "count");
  // For a maximum, use full batches plus the remainder. For a count, split evenly.
  const quotient = total / value;
  const nearest = Math.round(quotient);
  const exact = nearest > 0 && nearest * value === total;
  const count = mode === "count" ? value : exact ? nearest : Math.max(1, Math.ceil(quotient));
  check(Number.isSafeInteger(count) && count > 0);
  const regular = mode === "count" ? total / count : Math.min(total, value);
  const last = mode === "count" || exact ? regular : total - (count - 1) * regular;
  [regular, last].forEach(positive);
  return { count, regular, last: Math.min(last, regular) };
}
