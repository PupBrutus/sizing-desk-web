// @ts-check
// Everything the app can do. Ported from sizing/service.py: same operations, same
// results, but reading and writing the browser store instead of SQLite.
//
// Every operation takes one object of named arguments, with the same names the
// Python functions use, e.g. service.recommend({ ref: "Alex", garment: "jacket" }).
import T from "../data/tables.js";
import * as E from "./ease.js";
import * as engine from "./engine.js";
import * as formulas from "./formulas.js";
import { CHART_SCHEMA_HELP, ChartError, loadBuiltin, parseChart, summary } from "./charts.js";
import { BY_KEY, CORE_KEYS, MEASURES, canonicalKey, derive, guide, insights, validate } from "./measurements.js";
import { pyRound, pyList, pyTuple } from "./pyround.js";
import { current } from "./store.js";

/** @typedef {import("./store.js").Store} Store */
/** @typedef {import("./store.js").Person} Person */

const IN = 2.54;
export const CUTS = T.service.CUTS;
export const SYSTEMS = T.service.SYSTEMS;
export const VERDICTS = T.service.VERDICTS;
const BREAKS = Object.keys(E.INSEAM_BREAK);
const has = E.has;

export class NotFound extends Error {}
export class Invalid extends Error {}

/** SQLite's NOCASE: only A-Z are folded. */
const fold = (s) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const clone = (x) => structuredClone(x);
const PY_FLOAT = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** Python's float(v) for the values a form or pasted JSON can contain. @returns {number|null} null when not a number */
function toFloat(v) {
  if (typeof v === "number") return v;
  if (typeof v === "string" && PY_FLOAT.test(v.trim())) return Number(v.trim());
  return null;
}

/** @param {Store} store */
export function createService(store) {
  const doc = () => store.doc;

  // ---------------------------------------------------------------- people

  /** Find a person by id or by name (exact, then unique part of the name). @returns {Person} */
  function personRow(ref) {
    let row = null;
    const isId = (typeof ref === "number" && Number.isInteger(ref)) || (typeof ref === "string" && /^\d+$/.test(ref.trim()));
    if (isId) row = doc().people.find((p) => p.id === Number(ref)) || null;
    if (!row && typeof ref === "string") {
      const name = fold(ref.trim());
      row = doc().people.find((p) => fold(p.name) === name) || null;
      if (!row) {
        const rows = doc().people.filter((p) => fold(p.name).includes(name));
        if (rows.length === 1) row = rows[0];
        else if (rows.length > 1) throw new Invalid(`'${ref}' matches several people: ${rows.map((r) => r.name).join(", ")}`);
      }
    }
    if (!row) {
      const names = sortedPeople().map((p) => p.name);
      throw new NotFound(`No person '${ref}'. Known people: ${names.join(", ") || "(none yet)"}`);
    }
    return row;
  }

  const sortedPeople = () => [...doc().people].sort((a, b) => cmp(fold(a.name), fold(b.name)));
  const values = (cur) => Object.fromEntries(Object.entries(cur).map(([k, v]) => [k, v.value]));
  const publicRow = (p) => ({ id: p.id, name: p.name, notes: p.notes, cut: p.cut, fit: p.fit, system: p.system, units: p.units,
    trouser_break: p.trouser_break, created_at: p.created_at, updated_at: p.updated_at });
  const notesOf = (p) => [...p.fit_notes].reverse().map((n) => ({ id: n.id, person_id: p.id, brand: n.brand, item: n.item,
    garment: n.garment, size_label: n.size_label, verdict: n.verdict, notes: n.notes, created_at: n.created_at }));

  function list_people() {
    return sortedPeople().map((p) => {
      const cur = current(p);
      const times = Object.values(cur).map((v) => v.measured_at);
      return { ...publicRow(p), measured: Object.keys(cur).length, core_missing: CORE_KEYS.filter((k) => !has(cur, k)),
        last_measured: times.length ? times.reduce((a, b) => (a > b ? a : b)) : null };
    });
  }

  function get_person({ ref }) {
    const p = personRow(ref);
    const cur = current(p);
    const vals = values(cur);
    /** @type {Record<string, any>} */
    const measurements = {};
    for (const [k, v] of Object.entries(cur)) {
      if (!has(BY_KEY, k)) continue;
      measurements[k] = { value: v.value, measured_at: v.measured_at, note: v.note, label: BY_KEY[k].label, unit: BY_KEY[k].unit,
        ...(BY_KEY[k].unit === "cm" ? { inches: pyRound(v.value / IN, 2) } : {}) };
    }
    return {
      ...publicRow(p), measurements,
      estimated: Object.fromEntries(Object.entries(derive(vals)).map(([k, d]) => [k, { ...d, label: BY_KEY[k].label }])),
      insights: insights(vals, p.cut),
      missing_core: CORE_KEYS.filter((k) => !has(cur, k)).map((k) => ({ key: k, label: BY_KEY[k].label })),
      missing_other: MEASURES.filter((m) => m.priority > 1 && !has(cur, m.key)).map((m) => ({ key: m.key, label: m.label })),
      fit_notes: notesOf(p),
    };
  }

  function checkPrefs(d) {
    /** @type {Record<string, string>} */
    const out = {};
    for (const k of ["name", "notes", "cut", "fit", "system", "units", "trouser_break"]) {
      if (d[k] !== null && d[k] !== undefined) out[k] = k !== "notes" ? String(d[k]).trim() : String(d[k]);
    }
    if (has(out, "name") && !out.name) throw new Invalid("Name is required.");
    if (has(out, "cut") && !CUTS.includes(out.cut)) throw new Invalid(`cut must be one of ${pyTuple(CUTS)}`);
    if (has(out, "fit") && !E.FITS.includes(out.fit)) throw new Invalid(`fit must be one of ${pyList(E.FITS)}`);
    if (has(out, "system")) {
      out.system = out.system.toUpperCase();
      if (!SYSTEMS.includes(out.system)) throw new Invalid(`system must be one of ${pyTuple(SYSTEMS)}`);
    }
    if (has(out, "units") && out.units !== "cm" && out.units !== "in") throw new Invalid("units must be cm or in");
    if (has(out, "trouser_break") && !BREAKS.includes(out.trouser_break)) {
      throw new Invalid(`trouser_break must be one of ${pyList(BREAKS)}`);
    }
    return out;
  }

  const nameTaken = (name, except = null) => doc().people.some((p) => p !== except && fold(p.name) === fold(name));

  function create_person(fields) {
    const f = checkPrefs(fields);
    if (!has(f, "name")) throw new Invalid("Name is required.");
    if (nameTaken(f.name)) throw new Invalid(`A person named '${f.name}' already exists.`);
    const t = store.now();
    /** @type {Person} */
    const p = { id: doc().nextPersonId++, name: f.name, notes: "", cut: "any", fit: "regular", system: "US", units: "cm",
      trouser_break: "slight_break", created_at: t, updated_at: t, history: [], fit_notes: [] };
    Object.assign(p, f);
    doc().people.push(p);
    store.commit();
    return get_person({ ref: p.id });
  }

  function update_person({ ref, ...fields }) {
    const f = checkPrefs(fields);
    const p = personRow(ref);
    if (Object.keys(f).length) {
      if (has(f, "name") && nameTaken(f.name, p)) throw new Invalid(`A person named '${f.name}' already exists.`);
      Object.assign(p, f, { updated_at: store.now() });
      store.commit();
    }
    return get_person({ ref: p.id });
  }

  function delete_person({ ref }) {
    const p = personRow(ref);
    doc().people = doc().people.filter((x) => x !== p);
    delete doc().drafts[p.id];
    store.commit();
    return { deleted: p.name };
  }

  // ---------------------------------------------------------- measurements

  /**
   * Record measurements. `unit` applies to every length given (weight is always kg).
   * A value of null or "" removes that measurement, and its history.
   */
  function set_measurements({ ref, values: vals, unit = "cm", note = "" }) {
    if (unit !== "cm" && unit !== "in") throw new Invalid("unit must be 'cm' or 'in'");
    /** @type {Record<string, number>} */
    const saved = {};
    const warnings = [], removed = [], rows = [];
    for (const [rawKey, raw] of Object.entries(vals)) {
      const key = canonicalKey(rawKey);
      if (!key) throw new Invalid(`Unknown measurement '${rawKey}'. Valid keys: ${Object.keys(BY_KEY).join(", ")}`);
      if (raw === null || raw === undefined || raw === "") { removed.push(key); continue; }
      const v = toFloat(raw);
      if (v === null) throw new Invalid(`${rawKey}: '${raw}' is not a number`);
      if (v <= 0) throw new Invalid(`${rawKey}: must be greater than zero`);
      const val = pyRound(unit === "in" && BY_KEY[key].unit === "cm" ? v * IN : v, 2);
      const w = validate(key, val);
      if (w) warnings.push(w);
      rows.push([key, val]);
      saved[key] = val;
    }
    const t = store.now();
    const p = personRow(ref);
    const cur = current(p);
    for (const [key, val] of rows) {
      if (has(cur, key) && Math.abs(cur[key].value - val) < 0.005) continue;       // unchanged: no new history entry
      p.history.push({ key, value: val, measured_at: t, note });
    }
    if (removed.length) p.history = p.history.filter((e) => !removed.includes(e.key));
    p.updated_at = t;
    store.commit();
    return { saved_cm: saved, removed, warnings, person: get_person({ ref: p.id }) };
  }

  function measurement_history({ ref, key = null }) {
    const p = personRow(ref);
    let rows = p.history;
    if (key) {
      const k = canonicalKey(key);
      if (!k) throw new Invalid(`Unknown measurement '${key}'`);
      rows = rows.filter((e) => e.key === k);
    }
    return [...rows].reverse().map((e) => ({ key: e.key, value: e.value, measured_at: e.measured_at, note: e.note }));
  }

  /** @returns {[Person, Record<string, number>]} */
  function load(ref) {
    const p = personRow(ref);
    return [p, values(current(p))];
  }

  // ---------------------------------------------------------------- charts

  /** Built-in charts, then saved ones. @returns {Map<string, import("./charts.js").Chart>} */
  function allCharts() {
    const out = new Map(loadBuiltin());
    for (const row of doc().charts) {
      try { out.set(row.id, parseChart(clone(row.chart))); } catch { /* a chart that no longer validates is skipped */ }
    }
    return out;
  }

  const garmentKey = (g) => { const k = g.toLowerCase().replace(/ /g, "_"); return has(E.GARMENT_ALIASES, k) ? E.GARMENT_ALIASES[k] : k; };

  function list_charts({ brand = null, garment = null } = {}) {
    const gl = (garment || "").toLowerCase();
    const g = (has(E.GARMENT_ALIASES, gl) ? E.GARMENT_ALIASES[gl] : gl) || null;
    const out = [];
    for (const c of allCharts().values()) {
      if (brand && !(c.brand || "").toLowerCase().includes(brand.toLowerCase())) continue;
      if (g && g !== c.garment && !c.applies_to.includes(g)) continue;
      out.push(summary(c));
    }
    return out.sort((a, b) => Number(a.builtin) - Number(b.builtin) || cmp(a.brand, b.brand) || cmp(a.title, b.title));
  }

  function get_chart({ chart_id }) {
    const c = allCharts().get(chart_id);
    if (!c) throw new NotFound(`No chart '${chart_id}'`);
    return clone(c);
  }

  function parse(chart) {
    try {
      return parseChart(typeof chart === "string" ? chart : clone(chart));
    } catch (e) {
      if (e instanceof SyntaxError) throw new Invalid(`Chart is not valid JSON: ${e.message}`);
      if (e instanceof ChartError) throw new Invalid(`Chart is not valid: ${e.message}\n\n${CHART_SCHEMA_HELP}`);
      throw e;
    }
  }

  function save_chart({ chart }) {
    const c = parse(chart);
    if (loadBuiltin().has(c.id)) throw new Invalid(`'${c.id}' is a built-in chart id; choose another id.`);
    c.builtin = false;
    const existing = doc().charts.find((r) => r.id === c.id);
    if (existing) existing.chart = c;
    else doc().charts.push({ id: c.id, chart: c, created_at: store.now() });
    store.commit();
    return summary(c);
  }

  function delete_chart({ chart_id }) {
    if (loadBuiltin().has(chart_id)) throw new Invalid("Built-in charts cannot be deleted.");
    const n = doc().charts.length;
    doc().charts = doc().charts.filter((r) => r.id !== chart_id);
    if (doc().charts.length === n) throw new NotFound(`No saved chart '${chart_id}'`);
    store.commit();
    return { deleted: chart_id };
  }

  // ---------------------------------------------------------------- sizing

  /** @returns {[string, string]} */
  function prefs(person, fit, trouserBreak) {
    fit = fit || person.fit;
    if (!E.FITS.includes(fit)) throw new Invalid(`fit must be one of ${pyList(E.FITS)}`);
    const tb = trouserBreak || person.trouser_break;
    if (!BREAKS.includes(tb)) throw new Invalid(`trouser_break must be one of ${pyList(BREAKS)}`);
    return [fit, tb];
  }

  function notesFor(p, garment, brand) {
    let rows = notesOf(p);
    if (brand) {
      const hit = rows.filter((r) => r.brand.toLowerCase().includes(brand.toLowerCase()));
      if (hit.length) rows = hit;
    }
    if (garment) {
      const hit = rows.filter((r) => (has(E.GARMENT_ALIASES, r.garment) ? E.GARMENT_ALIASES[r.garment] : r.garment) === garment);
      if (hit.length) rows = hit;
    }
    return rows.slice(0, 20);
  }

  /** Sizes across every applicable chart, plus formula sizes (shoes, bra, hat...). */
  function recommend({ ref, garment = null, system = null, cut = null, fit = null, brand = null, trouser_break = null }) {
    const [person, meas] = load(ref);
    const [f, tb] = prefs(person, fit, trouser_break);
    const c0 = (cut || person.cut).toLowerCase();
    const sys = system ? system.toUpperCase() : null;
    const g = garment ? garmentKey(garment) : null;
    const results = [];
    for (const c of allCharts().values()) {
      if (g && g !== c.garment && !c.applies_to.includes(g)) continue;
      if (sys && c.system !== sys && !c.brand) continue;
      if ((c0 === "mens" || c0 === "womens") && c.cut !== c0 && c.cut !== "unisex") continue;
      if (brand && !(c.brand || "").toLowerCase().includes(brand.toLowerCase())) continue;
      results.push(engine.evaluateChart(c, meas, f, tb));
    }
    results.sort((a, b) => Number(!a.brand) - Number(!b.brand) || Number(!a.complete) - Number(!b.complete) ||
      Number(a.system !== person.system) - Number(b.system !== person.system) || cmp(a.title, b.title));
    /** @type {Record<string, any>} */
    const out = {
      person: person.name, fit: f, cut: c0, trouser_break: tb, preferred_system: person.system, charts: results,
      known_fits: notesFor(person, g, brand),
      caveat: "Generic charts are a baseline. A brand's own chart (add it with save/evaluate chart) and " +
        "especially the finished garment measurements are more reliable than any standard.",
    };
    if (!g || ["shoes", "accessories", "other"].includes(g)) out.other_sizes = other_sizes({ ref, cut: c0 }).sizes;
    return out;
  }

  function other_sizes({ ref, cut = null }) {
    const [person, meas] = load(ref);
    const c = (cut || person.cut).toLowerCase();
    const [body, est] = engine.resolveBody(meas);
    /** @type {Record<string, any>} */
    const s = {};
    /** @type {Record<string, string[]>} */
    const need = {};
    const add = (name, keys, fn) => {
      const miss = keys.filter((k) => !has(body, k));
      if (miss.length) need[name] = miss.map((k) => BY_KEY[k].label);
      else s[name] = fn();
    };
    const opt = (k) => (has(body, k) ? body[k] : null);
    add("shoes", ["foot_length"], () => formulas.shoes(body.foot_length, opt("foot_width"), c));
    add("socks", ["foot_length"], () => formulas.socks(body.foot_length));
    if (c !== "mens") add("bra", ["underbust", "chest"], () => formulas.bra(body.underbust, body.chest));
    add("hat", ["head"], () => formulas.hat(body.head));
    add("gloves", ["hand"], () => formulas.glove(body.hand, c));
    add("ring", ["ring_finger"], () => formulas.ring(body.ring_finger));
    add("belt", ["waist_trouser"], () => ({ ...formulas.belt(body.waist_trouser),
      ...(has(est, "waist_trouser") ? { estimated_from: est.waist_trouser } : {}) }));
    if (c !== "womens") add("suit", ["chest"], () => formulas.suit(body.chest, opt("waist_trouser"), opt("height")));
    if (has(body, "height")) {
      const hc = formulas.heightCategory(body.height, c);
      if (hc) s.height_category = hc;
    }
    return { person: person.name, sizes: s, needs_measurements: need };
  }

  /** Run one chart (a saved id, or chart JSON) against a person. */
  function evaluate_chart_for({ ref, chart, fit = null, trouser_break = null, save = false }) {
    const [person, meas] = load(ref);
    const [f, tb] = prefs(person, fit, trouser_break);
    let c;
    if (typeof chart === "string" && !chart.trimStart().startsWith("{")) {
      c = allCharts().get(chart);
      if (!c) throw new NotFound(`No chart '${chart}'`);
    } else {
      c = parse(chart);
      if (save) save_chart({ chart: clone(c) });
    }
    /** @type {Record<string, any>} */
    const res = engine.evaluateChart(c, meas, f, tb);
    res.person = person.name;
    res.fit = f;
    res.known_fits = notesFor(person, c.garment, c.brand || null);
    return res;
  }

  function garment(gtype) {
    const g = E.garmentType(gtype);
    if (!g) throw new Invalid(`Unknown garment type '${gtype}'. Use one of: ${Object.keys(E.EASE).join(", ")}`);
    return g;
  }

  /**
   * Compare ONE garment's finished measurements with a person's body.
   * flat = true means circumference columns (chest, waist, hip, bicep, thigh) were
   * measured flat across the garment and are doubled.
   */
  function check_garment({ ref, garment_type, measurements, unit = "cm", flat = false, stretch = "none", fit = null, trouser_break = null }) {
    const [person, meas] = load(ref);
    const [f, tb] = prefs(person, fit, trouser_break);
    const g = garment(garment_type);
    if (!has(E.STRETCH, stretch)) throw new Invalid(`stretch must be one of ${pyList(Object.keys(E.STRETCH))}`);
    if (unit !== "cm" && unit !== "in") throw new Invalid("unit must be cm or in");
    const alias = { bust: "chest", seat: "hip", hips: "hip", neck: "collar", pit_to_pit: "chest", shoulders: "shoulder",
      shoulder_width: "shoulder", sleeve_length: "sleeve", inside_leg: "inseam", leg: "inseam", front_rise: "rise", upper_arm: "bicep" };
    const circ = ["chest", "waist", "hip", "bicep", "thigh"];
    /** @type {Record<string, number>} */
    const gm = {};
    for (const [k, v] of Object.entries(measurements)) {
      if (v === null || v === undefined || v === "") continue;
      const k0 = k.toLowerCase().trim();
      const kk = has(alias, k0) ? alias[k0] : k0;
      const num = toFloat(v);
      if (num === null) throw new Invalid(`${k}: '${v}' is not a number`);
      let val = num * (unit === "in" ? IN : 1);
      if ((flat || k0 === "pit_to_pit") && circ.includes(kk)) val *= 2;
      gm[kk] = val;
    }
    if (!Object.keys(gm).length) throw new Invalid('Give at least one garment measurement, e.g. {"chest": 108, "shoulder": 46}');
    const [body, est] = engine.resolveBody(meas);
    /** @type {Record<string, any>} */
    const res = engine.analyseGarment(g, gm, body, est, f, stretch, tb);
    delete res.cost;
    res.person = person.name;
    res.missing = res.missing.map((k) => BY_KEY[k].label);
    return res;
  }

  function target_garment({ ref, garment_type, fit = null, stretch = "none", trouser_break = null }) {
    const [person, meas] = load(ref);
    const [f, tb] = prefs(person, fit, trouser_break);
    if (!has(E.STRETCH, stretch)) throw new Invalid(`stretch must be one of ${pyList(Object.keys(E.STRETCH))}`);
    /** @type {Record<string, any>} */
    const res = engine.targetGarment(garment(garment_type), meas, f, stretch, tb);
    res.person = person.name;
    res.missing = res.missing.map((k) => BY_KEY[k].label);
    return res;
  }

  // -------------------------------------------------------------- fit notes

  function add_fit_note({ ref, brand = "", item = "", garment: g = "", size_label = "", verdict = "good", notes = "" }) {
    if (!VERDICTS.includes(verdict)) throw new Invalid(`verdict must be one of ${pyTuple(VERDICTS)}`);
    if (!(brand || item || size_label)) throw new Invalid("Give at least a brand, item or size.");
    const p = personRow(ref);
    const n = { id: doc().nextNoteId++, brand: brand.trim(), item: item.trim(), garment: g.trim().toLowerCase(),
      size_label: size_label.trim(), verdict, notes, created_at: store.now() };
    p.fit_notes.push(n);
    store.commit();
    return { id: n.id, person_id: p.id, brand: n.brand, item: n.item, garment: n.garment, size_label: n.size_label,
      verdict: n.verdict, notes: n.notes, created_at: n.created_at };
  }

  function delete_fit_note({ note_id }) {
    for (const p of doc().people) {
      const i = p.fit_notes.findIndex((n) => n.id === Number(note_id));
      if (i >= 0) { p.fit_notes.splice(i, 1); store.commit(); return { deleted: note_id }; }
    }
    throw new NotFound(`No fit note ${note_id}`);
  }

  // -------------------------------------------------------------- reference

  function reference() {
    return {
      fits: E.FITS.map((f) => ({ key: f, label: E.FIT_LABELS[f] })),
      garment_types: Object.entries(E.EASE).map(([k, v]) => ({ key: k, label: v.label, dims: Object.keys(v.dims), priority: E.PRIORITY[k] || [] })),
      stretch: Object.entries(E.STRETCH).map(([k, v]) => ({ key: k, label: v.label })),
      trouser_breaks: BREAKS, systems: [...SYSTEMS], cuts: [...CUTS], verdicts: [...VERDICTS],
      ease_table_cm: Object.fromEntries(Object.entries(E.EASE).map(([k, v]) =>
        [k, Object.fromEntries(Object.entries(v.dims).map(([d, s]) => [d, s.t]))])),
      ease_table_help: "Six thresholds of total circumference ease in cm: below the first is too tight, " +
        "then close, slim, regular, relaxed, oversized, and above the last is far too big.",
      min_wearing_ease_woven_cm: E.MIN_WEARING_EASE_WOVEN,
      length_rules: Object.fromEntries(Object.entries(E.LENGTH_RULES).map(([k, v]) => [k, { body: v.body, add_cm: v.add, note: v.note }])),
      inseam_break_offsets_cm: E.INSEAM_BREAK,
      alteration_limits_cm: E.ALTERATIONS,
      fit_priority: E.PRIORITY,
      chart_format: CHART_SCHEMA_HELP,
    };
  }

  const measuring_guide = () => guide();

  return { list_people, get_person, create_person, update_person, delete_person, set_measurements, measurement_history,
    list_charts, get_chart, save_chart, delete_chart, recommend, other_sizes, evaluate_chart_for, check_garment,
    target_garment, add_fit_note, delete_fit_note, reference, measuring_guide };
}
