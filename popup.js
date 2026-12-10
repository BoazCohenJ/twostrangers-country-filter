"use strict";

const DEFAULTS = { enabled: true, mode: "allow", countries: [], unknown: "skip" };

// ISO 3166-1 alpha-2 codes; names come from the browser via Intl.DisplayNames.
const CODES = (
  "AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ " +
  "CA CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR " +
  "GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP " +
  "KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR " +
  "MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA RE RO " +
  "RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW " +
  "TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW"
).split(" ");

const names = new Intl.DisplayNames(["en"], { type: "region" });
const COUNTRIES = CODES.map((code) => {
  let name = code;
  try { name = names.of(code) || code; } catch {}
  return { code, name };
}).sort((a, b) => a.name.localeCompare(b.name));

const flag = (code) => String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0)));
const nameOf = (code) => (COUNTRIES.find((c) => c.code === code) || { name: code }).name;

const $ = (id) => document.getElementById(id);
let state = { ...DEFAULTS };

function save() {
  chrome.storage.sync.set(state);
  renderChips();
}

function renderChips() {
  const chips = $("chips");
  chips.textContent = "";
  $("count").textContent = state.countries.length ? `(${state.countries.length})` : "";
  if (!state.countries.length) {
    const span = document.createElement("span");
    span.className = "empty";
    span.textContent = "None picked yet: search below.";
    chips.appendChild(span);
  }
  for (const code of state.countries) {
    const b = document.createElement("button");
    b.className = "chip";
    b.title = "Remove";
    b.textContent = `${flag(code)} ${nameOf(code)} ✕`;
    b.onclick = () => toggleCountry(code, false);
    chips.appendChild(b);
  }
  $("modeHint").textContent =
    state.mode === "allow"
      ? state.countries.length
        ? "Everyone from other countries is skipped automatically."
        : "Pick at least one country, or the filter does nothing."
      : "Strangers from these countries are skipped automatically.";
}

function renderList() {
  const q = $("search").value.trim().toLowerCase();
  const list = $("list");
  list.textContent = "";
  for (const { code, name } of COUNTRIES) {
    if (q && !name.toLowerCase().includes(q) && code.toLowerCase() !== q) continue;
    const label = document.createElement("label");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = state.countries.includes(code);
    cb.onchange = () => toggleCountry(code, cb.checked);
    const text = document.createElement("span");
    text.textContent = `${flag(code)} ${name}`;
    const c = document.createElement("span");
    c.className = "code";
    c.textContent = code;
    label.append(cb, text, c);
    list.appendChild(label);
  }
}

function toggleCountry(code, on) {
  const set = new Set(state.countries);
  on ? set.add(code) : set.delete(code);
  state.countries = [...set];
  save();
  renderList();
}

chrome.storage.sync.get(DEFAULTS, (s) => {
  state = { ...DEFAULTS, ...s };
  $("enabled").checked = state.enabled;
  document.querySelector(`input[name=mode][value=${state.mode}]`).checked = true;
  $("skipUnknown").checked = state.unknown === "skip";
  renderChips();
  renderList();
});

$("enabled").onchange = (e) => { state.enabled = e.target.checked; save(); };
document.querySelectorAll("input[name=mode]").forEach((r) => {
  r.onchange = () => { state.mode = r.value; save(); };
});
$("skipUnknown").onchange = (e) => { state.unknown = e.target.checked ? "skip" : "allow"; save(); };
$("search").oninput = renderList;

function renderStats() {
  chrome.storage.local.get({ skippedTotal: 0, lastSkipped: null }, ({ skippedTotal, lastSkipped }) => {
    let t = `Skipped: ${skippedTotal}`;
    if (lastSkipped && lastSkipped !== "??") t += ` · last ${flag(lastSkipped)} ${nameOf(lastSkipped)}`;
    $("stats").textContent = t;
  });
}
renderStats();
chrome.storage.onChanged.addListener((_, area) => { if (area === "local") renderStats(); });
$("reset").onclick = () => chrome.storage.local.set({ skippedTotal: 0, lastSkipped: null });
