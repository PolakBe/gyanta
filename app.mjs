import { mix, layer, hoseVolume, batchPlan } from "./calc.mjs";
import { excelCsv, isoSeconds, logFilename, logModes, logTotals, plainQuantity, reconcileLog, validLogEntry } from "./mix-log.mjs";

const $ = (id) => document.getElementById(id);
const quantityFormat = new Intl.NumberFormat("hu-HU", { maximumFractionDigits: 2 });
const q = (n, unit) => `${quantityFormat.format(n)} ${unit}`;
const mixMetrics = ({ a, b, total }, unit) => [
  ["A · gyanta", q(a, unit)], ["B · edző", q(b, unit)], ["Keverék összesen", q(total, unit)],
];
const integers = new Intl.NumberFormat("hu-HU");
function metrics(entries) {
  const grid = document.createElement("span");
  grid.className = "metrics";
  for (const [label, value] of entries) {
    const tile = document.createElement("span");
    tile.className = "metric";
    const caption = document.createElement("span");
    caption.textContent = label;
    const number = document.createElement("strong");
    number.textContent = value;
    tile.append(caption, number);
    grid.append(tile);
  }
  return grid;
}

const materials = {
  custom: { name: "Egyéni szál", color: "#ac76d2" },
  carbon: { name: "Szénszál", density: 1.80, color: "#64748b" },
  aramid: { name: "Aramid", density: 1.44, color: "#f9c653" },
  glass: { name: "E-üvegszál", density: 2.55, color: "#82c5eb" },
};
const materialField = `<label>Száltípus<select data-key="preset">${Object.entries(materials)
  .map(([key, { name }]) => `<option value="${key}">${name}</option>`).join("")}</select></label>`;

function renderStack() {
  const art = $("stack-art"), key = $("stack-key");
  art.replaceChildren();
  key.replaceChildren();
  const rows = [...$("layers").children];
  if (!rows.length) {
    art.textContent = "Adj hozzá egy réteget a nézethez.";
    return;
  }
  const svgNode = (tag, attrs) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    return node;
  };
  let y = 16;
  const plates = [];
  for (const [index, row] of rows.entries()) {
    const material = materials[row.querySelector('[data-key="preset"]').value];
    const label = row.querySelector('[data-key="name"]').value.trim() || material.name;
    const count = Number(row.querySelector('[data-key="count"]').value);
    const validCount = Number.isSafeInteger(count) && count > 0;
    const shown = validCount ? Math.min(count, 3) : 1;
    const item = document.createElement("li");
    item.style.setProperty("--swatch", material.color);
    item.textContent = `${index + 1}. ${label} · ${validCount ? integers.format(count) : "?"} réteg`;
    key.append(item);
    for (let i = 0; i < shown; i++) plates.push({ y: y + i * 7, color: material.color, index, first: i === 0 });
    y += 38 + (shown - 1) * 7;
  }
  const svg = svgNode("svg", { viewBox: `0 0 310 ${y + 38}`, "aria-hidden": "true" });
  svg.append(svgNode("path", { d: `M36 10 V${y + 30} M256 10 V${y + 30}`, class: "stack-guides" }));
  for (const { y: top, color, index, first } of plates.reverse()) {
    const group = svgNode("g", { transform: `translate(0 ${top})` });
    group.append(
      svgNode("polygon", { points: "36,40 102,7 256,28 189,61", fill: color, class: "plate" }),
      svgNode("polygon", { points: "36,40 189,61 256,28 256,34 189,67 36,46", fill: color, class: "plate plate-edge" }),
    );
    if (first) {
      const tag = svgNode("text", { x: 265, y: 29, class: "plate-label" });
      tag.textContent = index + 1;
      group.append(tag);
    }
    svg.append(group);
  }
  art.append(svg);
}

function number(input, label, { zero = false, integer = false } = {}) {
  const raw = input.value.trim().replace(",", ".");
  const value = Number(raw);
  if (!/^\+?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) || !Number.isFinite(value) ||
      value < 0 || (!zero && value === 0) || (integer && !Number.isSafeInteger(value))) {
    throw new Error(`Ellenőrizd: ${label} (${integer ? "pozitív egész szám" : zero ? "0 vagy pozitív szám" : "pozitív szám"}).`);
  }
  return value;
}

const field = (label, key, value = "", numeric = true) => `
  <label>${label}<input data-key="${key}" value="${value}" ${numeric ? 'inputmode="decimal"' : ""}></label>`;

function addRow(container, title, inputs, kind) {
  const row = document.createElement("fieldset");
  row.className = "row";
  row.dataset.kind = kind;
  row.innerHTML = `<legend>${title}</legend><div class="fields">${inputs}</div>
    <div class="row-footer"><output></output><button type="button" class="remove">Törlés</button></div>`;
  row.querySelector(".remove").addEventListener("click", () => {
    row.remove();
    $(container === "layers" ? "add-layer" : "add-supply").focus();
    render();
  });
  $(container).append(row);
  return row;
}

function addLayer(focus = true) {
  const row = addRow("layers", "Réteg", [
    materialField, field("Anyag neve (opcionális)", "name", "", false),
    field("Terület (m²)", "area"), field("Száraz szál (g/m²)", "gsm"),
    field("Azonos rétegek száma", "count", "1"), field("Gyanta / száraz szál (%)", "ratio"),
  ].join(""), "layer");
  const preset = row.querySelector("select");
  preset.addEventListener("change", () => {
    const { density } = materials[preset.value];
    if (density) row.querySelector('[data-key="ratio"]').value = String(Math.round(1000 * 1.1 / density) / 10);
    render();
  });
  if (focus) preset.focus();
  render();
}

const supplies = {
  peel: ["Letépőszövet", "m²", "80"],
  easyflow: ["EasyFlow háló", "m²", "600"],
  fm100: ["FM100 háló", "m²", "700"],
  combined: ["PP180 + FM100 együtt", "m²", "700"],
  hose: ["Cső", "m", "6"],
  area: ["Egyéb felületi anyag", "m²", ""],
  length: ["Egyéb hosszmenti anyag", "m", ""],
};

function addSupply() {
  const kind = $("supply-type").value;
  const [title, unit, value] = supplies[kind];
  const row = addRow("supplies", title, [
    field("Anyag neve", "name", title, false),
    field(kind === "hose" ? "Megtöltött hossz (m)" : `Mennyiség (${unit})`, "qty"),
    field(kind === "hose" ? "Belső átmérő (mm)" : `Gyantaigény (g/${unit})`, "rate", value),
  ].join(""), kind);
  row.querySelector('[data-key="qty"]').focus();
  render();
}

function laminateTotal() {
  let fiber = 0, resin = 0, extra = 0, invalid = false;
  const rows = [...$("layers").children, ...$("supplies").children];
  if (!rows.length) throw new Error("Adj hozzá legalább egy réteget vagy segédanyagot.");
  for (const row of rows) {
    const output = row.querySelector("output");
    const get = (key, label, options) => number(row.querySelector(`[data-key="${key}"]`), label, options);
    const kind = row.dataset.kind;
    try {
      if (kind === "layer") {
        const part = layer(get("area", "terület"), get("gsm", "száraz szál g/m²"),
          get("count", "rétegszám", { integer: true }), get("ratio", "gyanta/szál", { zero: true }));
        fiber += part.fiber;
        resin += part.resin;
        output.replaceChildren(metrics([["Száraz szál", q(part.fiber, "g")], ["Bekeverendő gyanta", q(part.resin, "g")]]));
      } else {
        const qty = get("qty", "mennyiség");
        if (kind === "hose") {
          const ml = hoseVolume(qty, get("rate", "belső átmérő"));
          const g = ml * number($("density"), "bekevert sűrűség");
          extra += g;
          output.replaceChildren(metrics([["Csőtérfogat", q(ml, "ml")], ["Bekeverendő gyanta", q(g, "g")]]));
        } else {
          const g = qty * get("rate", "gyantaigény", { zero: true });
          extra += g;
          output.replaceChildren(metrics([["Bekeverendő gyanta", q(g, "g")]]));
        }
      }
    } catch (error) {
      invalid = true;
      output.textContent = error.message;
    }
  }
  if (invalid) throw new Error("A végösszeghez tölts ki minden sort, vagy töröld a nem használt sorokat.");
  const margin = number($("margin"), "ráhagyás", { zero: true });
  const total = (resin + extra) * (1 + margin / 100);
  if (![fiber, total].every(Number.isFinite)) throw new Error("Túl nagy mennyiség.");
  $("lam-result").replaceChildren(metrics([
    ["Száraz szál", q(fiber, "g")], ["Gyanta a rétegekhez", q(resin, "g")],
    ["Gyanta a segédanyagokhoz", q(extra, "g")], ["Keverék ráhagyással", q(total, "g")],
  ]));
  return total;
}

function render() {
  const lam = $("view").querySelector("input:checked").value === "lam";
  $("laminate").hidden = !lam;
  $("manual").hidden = lam;
  $("density-field").hidden = !$("supplies").querySelector('[data-kind="hose"]');
  $("basis").disabled = lam;
  const unit = $("basis").value;
  renderLogForm(unit);
  $("amount-label").textContent = `Mennyiség (${unit})`;
  $("batch-label").textContent = $("batch-mode").value === "max" ? `Max. adag (${unit})` : "Körök száma";
  $("batch-value").inputMode = $("batch-mode").value === "count" ? "numeric" : "decimal";

  const mixResult = $("mix-result"), batchResult = $("batch-result");
  batchResult.textContent = "";
  $("log-remaining").textContent = "A hátralévő adagokhoz add meg fent a célmennyiséget és az A:B arányt.";
  let amount, a, b, combined;
  if (lam) {
    renderStack();
    try { amount = laminateTotal(); }
    catch (error) {
      $("lam-result").textContent = error.message;
      mixResult.textContent = "Az A és B számításához előbb készítsd el az anyagösszesítést.";
      return;
    }
  }
  try {
    if (lam && amount === 0) {
      mixResult.textContent = "Nincs kikeverendő gyanta.";
      renderLogRemaining(unit, 0);
      return;
    }
    a = number($("a"), "A arány");
    b = number($("b"), "B arány");
    if (!lam) amount = number($("amount"), "ismert mennyiség");
    combined = mix(a, b, lam ? "total" : $("mix-mode").value, amount);
    mixResult.replaceChildren(metrics(mixMetrics(combined, unit)));
  } catch (error) {
    mixResult.textContent = error.message;
    return;
  }
  let plannedCount = null, maxBatch = null;
  try {
    if (!$("batch-value").value.trim()) return;
    const mode = $("batch-mode").value;
    const value = number($("batch-value"), mode === "max" ? "max. adag" : "körök száma", { integer: mode === "count" });
    const plan = batchPlan(combined.total, mode, value);
    plannedCount = plan.count;
    maxBatch = mode === "max" ? value : null;
    const group = (title, amount) => {
      const block = document.createElement("div");
      block.className = "batch-group";
      const heading = document.createElement("h3");
      heading.textContent = title;
      block.append(heading, metrics(mixMetrics(mix(a, b, "total", amount), unit)));
      return block;
    };
    batchResult.replaceChildren(metrics([["Keverési körök száma", integers.format(plan.count)]]));
    if (plan.count === 1 || plan.regular === plan.last) {
      batchResult.append(group("Körönként", plan.regular));
    } else {
      batchResult.append(group(`Első ${integers.format(plan.count - 1)} kör · egyenként`, plan.regular),
        group("Utolsó kör", plan.last));
    }
  } catch (error) {
    batchResult.textContent = error.message;
  } finally {
    renderLogRemaining(unit, combined.total, a, b, plannedCount, maxBatch);
  }
}

const storageKey = "gyanta.mix-log.v1";
const logDate = new Intl.DateTimeFormat("hu-HU", { dateStyle: "short", timeStyle: "medium" });
let logEntries = [];
let lastLogUnit;
let logMode = null;
function logStatus(message) { $("log-status").textContent = message; }

function loadLog() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === null) return;
    const entries = JSON.parse(saved);
    if (!Array.isArray(entries) || !entries.every(validLogEntry)) throw new Error();
    logEntries = entries;
  } catch {
    logStatus("Nem sikerült betölteni a helyi naplót.");
  }
}

function persistLog(message) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(logEntries));
    logStatus(message);
  } catch {
    logStatus(`${message} A böngésző nem tudta eltárolni a naplót; exportáld, mielőtt bezárod az oldalt.`);
  }
}

function logAmounts() {
  if (logMode === null) throw new Error("Írd be az A és B mennyiségét vagy az összmennyiséget.");
  if (logMode === "total") {
    return mix(number($("a"), "A arány"), number($("b"), "B arány"),
      "total", number($("log-total"), "kikevert összmennyiség"));
  }
  const a = number($("log-a"), "kikevert A"), b = number($("log-b"), "kikevert B");
  const total = a + b;
  if (!Number.isFinite(total)) throw new Error("Túl nagy összmennyiség.");
  return { a, b, total };
}

function clearLogInputs() {
  for (const id of ["log-total", "log-a", "log-b"]) $(id).value = "";
  logMode = null;
}

function renderLogForm(unit) {
  if (lastLogUnit && lastLogUnit !== unit) clearLogInputs();
  lastLogUnit = unit;
  $("log-total-label").textContent = `Kikevert összmennyiség (${unit})`;
  $("log-a-label").textContent = `Kikevert A (${unit})`;
  $("log-b-label").textContent = `Kikevert B (${unit})`;
  $("log-basis").textContent = "Az utoljára szerkesztett mező dönt: A vagy B módosításakor összeadunk, az össz módosításakor a fenti A:B arányból bontjuk az adagot.";
  const preview = $("log-preview");
  preview.textContent = "";
  if (logMode === null) return;
  const manual = logMode === "manual";
  const derived = manual ? ["log-total"] : ["log-a", "log-b"];
  for (const id of derived) $(id).value = "";
  const supplied = manual ? ["log-a", "log-b"] : ["log-total"];
  if (!supplied.every(id => $(id).value.trim())) return;
  try {
    const { a, b, total } = logAmounts();
    if (manual) $("log-total").value = plainQuantity.format(total);
    else {
      $("log-a").value = plainQuantity.format(a);
      $("log-b").value = plainQuantity.format(b);
    }
  } catch (error) { preview.textContent = error.message; }
}

function renderLogRemaining(unit, target, a, b, plannedCount = null, maxBatch = null) {
  const panel = $("log-remaining");
  const logged = logTotals(logEntries).find(entry => entry.unit === unit);
  panel.replaceChildren();
  const note = (message, warning = false) => {
    const p = document.createElement("p");
    p.className = warning ? "note" : "log-plan-note";
    p.textContent = message;
    panel.append(p);
  };
  const block = (title, items) => {
    const group = document.createElement("div");
    group.className = "batch-group";
    const heading = document.createElement("h4");
    heading.textContent = title;
    group.append(heading, metrics(items));
    panel.append(group);
  };
  try {
    const plan = reconcileLog(target, logged?.total ?? 0, logged?.count ?? 0, plannedCount, maxBatch);
    if (!plan.remaining) {
      note(plan.overage ? `A cél elérve; ${q(plan.overage, unit)} többlet készült. Ne keverj új adagot.`
        : "A célmennyiség elkészült, nincs hátra új adag.");
      return;
    }
    block("Még szükséges összesen", mixMetrics(mix(a, b, "total", plan.remaining), unit));
    if (plannedCount === null) {
      note("A hátralévő körönkénti adaghoz adj meg fent körszámot vagy maximális adagot.");
    } else if (plan.minRounds !== null && plan.roundsLeft < plan.minRounds) {
      note(`A tervezett ${integers.format(plan.roundsLeft)} hátralévő kör kevés a ${q(maxBatch, unit)}-os határhoz. Legalább ${integers.format(plan.minRounds)} további kör kell; ne növeld az adagot a határ fölé.`, true);
    } else if (!plan.roundsLeft) {
      note("A tervezett körök elfogytak, de még hiányzik gyanta. Legalább egy további adag vagy módosított körszám kell.", true);
    } else if (logged) {
      block(`${integers.format(plan.roundsLeft)} hátralévő kör · korrigált adag körönként`,
        mixMetrics(mix(a, b, "total", plan.perRound), unit));
      note("A korrekció az adagméretet módosítja, a gyártói A:B arányt nem.");
    } else {
      note(`${integers.format(plan.roundsLeft)} kör van hátra. Az első rögzítés után itt jelenik meg a korrigált adag.`);
    }
  } catch (error) {
    panel.textContent = error.message;
  }
}

function renderLogTable() {
  const summary = $("log-summary");
  summary.replaceChildren();
  for (const { unit, count, ...amounts } of logTotals(logEntries)) {
    const group = document.createElement("div");
    group.className = "batch-group";
    const title = document.createElement("h3");
    title.textContent = `Eddig kikeverve · ${count} adag (${unit})`;
    group.append(title, metrics(mixMetrics(amounts, unit)));
    summary.append(group);
  }
  const table = $("log-rows");
  table.replaceChildren();
  for (const [index, entry] of logEntries.entries()) {
    const row = table.insertRow();
    const at = logDate.format(new Date(entry.at));
    for (const value of [at, logModes[entry.mode], q(entry.a, entry.unit), q(entry.b, entry.unit), q(entry.total, entry.unit)]) {
      row.insertCell().textContent = value;
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove";
    remove.textContent = "Törlés";
    remove.setAttribute("aria-label", `${index + 1}. naplózott adag törlése (${at})`);
    remove.addEventListener("click", () => {
      logEntries.splice(index, 1);
      persistLog("Adag törölve a naplóból.");
      renderLogTable();
      render();
      (table.querySelectorAll("button")[Math.min(index, logEntries.length - 1)] ??
        $("log-form").querySelector('[type="submit"]')).focus();
    });
    row.insertCell().append(remove);
  }
  $("log-table-wrap").hidden = $("log-export").disabled = $("log-reset").disabled = !logEntries.length;
  if (!logEntries.length) summary.textContent = "Még nincs rögzített adag.";
}

$("log-form").addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const entry = {
      ...logAmounts(), at: isoSeconds(),
      unit: $("basis").value, mode: logMode,
    };
    if (!validLogEntry(entry)) throw new Error("Érvénytelen naplóadat.");
    const entries = [...logEntries, entry];
    if (logTotals(entries).some(({ a, b, total }) => ![a, b, total].every(Number.isFinite))) {
      throw new Error("Túl nagy naplóösszeg.");
    }
    logEntries = entries;
    persistLog("Adag rögzítve.");
    clearLogInputs();
    renderLogTable();
    render();
    $(entry.mode === "manual" ? "log-a" : "log-total").focus();
  } catch (error) { logStatus(error.message); }
});
$("log-reset").addEventListener("click", () => {
  if (!confirm("A jelenlegi napló sorai törlődnek. Ha szükséged van rájuk, előbb exportáld a táblázatot. Induljon új napló?")) return;
  logEntries = [];
  clearLogInputs();
  persistLog("Új napló indult.");
  renderLogTable();
  render();
  $("log-a").focus();
});
$("log-export").addEventListener("click", () => {
  if (!logEntries.length) return;
  const url = URL.createObjectURL(new Blob([excelCsv(logEntries)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = logFilename($("log-filename").value);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

let activeBasis = "g", manualBasis = "g";
const ratios = new Map();
function switchBasis(next) {
  $("basis").value = next;
  if (next === activeBasis) return;
  ratios.set(activeBasis, [$("a").value, $("b").value]);
  const [a, b] = ratios.get(next) ?? ["100", ""];
  $("a").value = a;
  $("b").value = b;
  activeBasis = next;
}

$("add-layer").addEventListener("click", () => addLayer());
$("add-supply").addEventListener("click", addSupply);
for (const id of ["batch-mode", "basis", "view"]) {
  $(id).addEventListener("change", () => {
    if (id === "basis") {
      manualBasis = $("basis").value;
      switchBasis(manualBasis);
      $("amount").value = "";
    } else if (id === "view") {
      switchBasis($("view").querySelector("input:checked").value === "lam" ? "g" : manualBasis);
    }
    if (id === "batch-mode" || $("batch-mode").value === "max") $("batch-value").value = "";
    render();
  });
}
document.addEventListener("input", (event) => {
  if (event.target.closest("#log-form")) {
    if (["log-total", "log-a", "log-b"].includes(event.target.id)) {
      logMode = event.target.id === "log-total" ? "total" : "manual";
      renderLogForm($("basis").value);
    }
    return;
  }
  if (event.target.closest("#view, #basis, #batch-mode, #supply-type, [data-key=preset]")) return;
  render();
});
loadLog();
renderLogTable();
addLayer(false);
