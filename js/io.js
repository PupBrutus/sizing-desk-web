// @ts-check
// Getting data in and out as JSON: export to a file, import from a file or pasted text.
// Nothing here touches the network; a "file" is a download or something the user picked.
//
// The Sizing Desk file (format "sizing-desk", version 1):
//   { format, version, exported_at,
//     people: [{ name, notes, cut, fit, system, units, trouser_break, created_at, updated_at,
//                measurements: { chest: { value, measured_at, note } },   current values, cm (weight kg)
//                history: [{ key, value, measured_at, note }],            every entry, oldest first
//                fit_notes: [{ brand, item, garment, size_label, verdict, notes, created_at }] }],
//     charts: [ chart objects in the usual chart format ] }
//
// Import also accepts the Docker app's /api/export output, a single person, a bare
// object of measurements, and one chart or a list of charts.
import T from "../data/tables.js";
import * as E from "./ease.js";
import { ChartError, loadBuiltin, parseChart } from "./charts.js";
import { BY_KEY, canonicalKey, validate } from "./measurements.js";
import { pyRound } from "./pyround.js";
import { FORMAT, VERSION, current, emptyDoc } from "./store.js";

/** @typedef {import("./store.js").Store} Store */
/** @typedef {import("./store.js").Person} Person */
/** @typedef {import("./store.js").Entry} Entry */

const IN = 2.54;
const has = E.has;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const fold = (s) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());
const PREFS = { cut: T.service.CUTS, fit: E.FITS, system: T.service.SYSTEMS, units: ["cm", "in"], trouser_break: Object.keys(E.INSEAM_BREAK) };
const NOTE_FIELDS = ["brand", "item", "garment", "size_label", "verdict", "notes", "created_at"];

// ------------------------------------------------------------------ export

/** @param {Person} p */
function exportPerson(p) {
  const cur = current(p);
  return {
    name: p.name, notes: p.notes, cut: p.cut, fit: p.fit, system: p.system, units: p.units, trouser_break: p.trouser_break,
    created_at: p.created_at, updated_at: p.updated_at,
    measurements: Object.fromEntries(Object.entries(cur).map(([k, e]) => [k, { value: e.value, measured_at: e.measured_at, note: e.note }])),
    history: p.history.map((e) => ({ key: e.key, value: e.value, measured_at: e.measured_at, note: e.note })),
    fit_notes: p.fit_notes.map((n) => Object.fromEntries(NOTE_FIELDS.map((f) => [f, n[f]]))),
  };
}

/**
 * Everything (or one person) as a Sizing Desk file object.
 * @param {Store} store @param {{personId?: number|null, charts?: boolean}} [opts]
 */
export function exportFile(store, { personId = null, charts = true } = {}) {
  const people = store.doc.people.filter((p) => personId === null || p.id === personId);
  return {
    format: FORMAT, version: VERSION, exported_at: store.now(),
    people: people.map(exportPerson),
    charts: charts ? store.doc.charts.map((r) => structuredClone(r.chart)) : [],
  };
}

// ------------------------------------------------------------------ import

/**
 * Work out what a pasted or loaded value is.
 * @returns {{kind: "file"|"people"|"person"|"measurements"|"charts"|"unknown", people: any[], charts: any[], bare: any, own: boolean}}
 */
export function recognise(data) {
  const out = { kind: /** @type {any} */ ("unknown"), people: [], charts: [], bare: null, own: false };
  const looksChart = (x) => isObj(x) && Array.isArray(x.axes);
  const looksPerson = (x) => isObj(x) && typeof x.name === "string" && !looksChart(x);
  if (Array.isArray(data)) {
    if (data.length && data.every(looksChart)) { out.kind = "charts"; out.charts = data; }
    else if (data.length && data.every(looksPerson)) { out.kind = "people"; out.people = data; }
    return out;
  }
  if (!isObj(data)) return out;
  if (Array.isArray(data.people)) {
    out.kind = "file";
    out.own = data.format === FORMAT;
    out.people = data.people.filter(looksPerson);
    out.charts = Array.isArray(data.charts) ? data.charts : [];
    return out;
  }
  if (looksChart(data)) { out.kind = "charts"; out.charts = [data]; return out; }
  if (Array.isArray(data.charts) && data.charts.every(looksChart)) { out.kind = "charts"; out.charts = data.charts; return out; }
  if (looksPerson(data)) { out.kind = "person"; out.people = [data]; return out; }
  const keys = Object.keys(data).filter((k) => k !== "unit" && k !== "units");
  if (keys.length && keys.some((k) => canonicalKey(k))) { out.kind = "measurements"; out.bare = data; }
  return out;
}

/**
 * Read one person's measurements in any accepted shape into history entries (cm).
 * @returns {Entry[]}
 */
function readMeasurements(src, unit, when, who, warnings) {
  /** @type {Entry[]} */
  const out = [];
  if (!isObj(src)) return out;
  for (const [rawKey, raw] of Object.entries(src)) {
    const key = canonicalKey(rawKey);
    if (!key) { warnings.push(`${who}: '${rawKey}' is not a known measurement and was skipped.`); continue; }
    const rec = isObj(raw) ? raw : { value: raw };
    if (rec.value === null || rec.value === undefined || rec.value === "") continue;
    const v = typeof rec.value === "string" ? Number(rec.value.trim()) : rec.value;
    if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) {
      warnings.push(`${who}: ${BY_KEY[key].label} '${rec.value}' is not a positive number and was skipped.`);
      continue;
    }
    const value = pyRound(unit === "in" && BY_KEY[key].unit === "cm" ? v * IN : v, 2);
    const w = validate(key, value);
    if (w) warnings.push(`${who}: ${w}`);
    out.push({ key, value, measured_at: typeof rec.measured_at === "string" ? rec.measured_at : when, note: typeof rec.note === "string" ? rec.note : "" });
  }
  return out;
}

/** Turn an incoming person in any accepted shape into the store's shape (without an id). */
function readPerson(raw, own, when, warnings) {
  const name = String(raw.name).trim();
  const who = name || "(no name)";
  /** @type {Record<string, any>} */
  const prefs = {};
  for (const [k, allowed] of Object.entries(PREFS)) {
    if (raw[k] === undefined || raw[k] === null) continue;
    const v = k === "system" ? String(raw[k]).toUpperCase() : String(raw[k]);
    if (allowed.includes(v)) prefs[k] = v;
    else warnings.push(`${who}: ${k} '${raw[k]}' is not one of ${allowed.join(", ")} and was ignored.`);
  }
  if (typeof raw.notes === "string") prefs.notes = raw.notes;
  // "unit" on a simple person says what the plain numbers are in; a full file is always cm
  const unit = raw.unit === "in" || raw.unit === "inches" ? "in" : "cm";
  const cur = readMeasurements(raw.measurements, unit, when, who, warnings);
  /** @type {Entry[]} */
  let history = [];
  if (Array.isArray(raw.history)) {
    for (const e of raw.history) {
      if (!isObj(e)) continue;
      history.push(...readMeasurements({ [e.key]: { value: e.value, measured_at: e.measured_at, note: e.note } }, "cm", when, who, []));
    }
  }
  // the current value of each measurement must be the newest entry for it
  for (const e of cur) {
    const last = [...history].reverse().find((h) => h.key === e.key);
    if (!last || Math.abs(last.value - e.value) >= 0.005) history.push(e);
  }
  let notes = Array.isArray(raw.fit_notes) ? raw.fit_notes.filter(isObj) : [];
  if (!own) notes = [...notes].reverse();          // the Docker export lists the newest note first
  const fit_notes = notes.map((n) => ({
    brand: String(n.brand ?? ""), item: String(n.item ?? ""), garment: String(n.garment ?? ""), size_label: String(n.size_label ?? ""),
    verdict: T.service.VERDICTS.includes(n.verdict) ? n.verdict : "other", notes: String(n.notes ?? ""),
    created_at: typeof n.created_at === "string" ? n.created_at : when,
  }));
  return { name, prefs, history, fit_notes, created_at: typeof raw.created_at === "string" ? raw.created_at : when,
    updated_at: typeof raw.updated_at === "string" ? raw.updated_at : when };
}

const sameEntry = (a, b) => a.key === b.key && a.measured_at === b.measured_at && Math.abs(a.value - b.value) < 0.005;
const sameNote = (a, b) => NOTE_FIELDS.every((f) => a[f] === b[f]);

/**
 * Work out what an import would do, without changing anything. Call .apply() to do it.
 * mode "merge": people are matched by name (ignoring case); new measurements and notes are added.
 * mode "replace": everything stored is replaced by the file (only for whole files).
 * @param {Store} store @param {unknown} data parsed JSON
 * @param {{mode?: "merge"|"replace", targetPersonId?: number|null, unit?: "cm"|"in"}} [opts]
 */
export function planImport(store, data, { mode = "merge", targetPersonId = null, unit = "cm" } = {}) {
  const rec = recognise(data);
  const when = store.now();
  const plan = { kind: rec.kind, mode, peopleAdded: [], peopleUpdated: [], measurementsAdded: 0, notesAdded: 0,
    chartsAdded: [], chartsReplaced: [], warnings: [], errors: [], apply: () => {} };
  if (rec.kind === "unknown") {
    plan.errors.push("This does not look like a Sizing Desk file, a person, a set of measurements or a size chart.");
    return plan;
  }
  if (mode === "replace" && rec.kind !== "file") {
    plan.errors.push("Replace everything needs a whole Sizing Desk file. Use merge for a single person, measurements or charts.");
    return plan;
  }

  // work on a copy; only .apply() writes it back
  const doc = mode === "replace" ? emptyDoc() : structuredClone(store.doc);
  const findPerson = (name) => doc.people.find((p) => fold(p.name) === fold(name));

  if (rec.kind === "measurements") {
    const target = doc.people.find((p) => p.id === targetPersonId);
    if (!target) {
      plan.errors.push("These are measurements with no name. Choose a person first, or paste them as {\"name\": \"…\", \"measurements\": {…}}.");
      return plan;
    }
    const u = rec.bare.unit === "in" || rec.bare.units === "in" ? "in" : rec.bare.unit === "cm" || rec.bare.units === "cm" ? "cm" : unit;
    const { unit: _u, units: _us, ...vals } = rec.bare;
    const cur = current(target);
    for (const e of readMeasurements(vals, u, when, target.name, plan.warnings)) {
      if (has(cur, e.key) && Math.abs(cur[e.key].value - e.value) < 0.005) continue;
      target.history.push(e);
      plan.measurementsAdded++;
    }
    target.updated_at = when;
    if (!plan.peopleUpdated.includes(target.name)) plan.peopleUpdated.push(target.name);
  }

  for (const raw of rec.people) {
    const inc = readPerson(raw, rec.own, when, plan.warnings);
    if (!inc.name) { plan.warnings.push("A person with no name was skipped."); continue; }
    const existing = findPerson(inc.name);
    if (!existing) {
      doc.people.push({ id: doc.nextPersonId++, name: inc.name, notes: "", cut: "any", fit: "regular", system: "US", units: "cm",
        trouser_break: "slight_break", ...inc.prefs, created_at: inc.created_at, updated_at: inc.updated_at,
        history: inc.history, fit_notes: inc.fit_notes.map((n) => ({ id: doc.nextNoteId++, ...n })) });
      plan.peopleAdded.push(inc.name);
      plan.measurementsAdded += new Set(inc.history.map((e) => e.key)).size;
      plan.notesAdded += inc.fit_notes.length;
      continue;
    }
    Object.assign(existing, inc.prefs);
    const before = current(existing);
    const fresh = inc.history.filter((e) => !existing.history.some((h) => sameEntry(h, e)));
    // entries are kept in date order, so the newest value of each measurement is the current one
    existing.history = [...existing.history, ...fresh].map((e, i) => ({ e, i }))
      .sort((a, b) => (a.e.measured_at < b.e.measured_at ? -1 : a.e.measured_at > b.e.measured_at ? 1 : a.i - b.i)).map((x) => x.e);
    const after = current(existing);
    for (const k of Object.keys(after)) if (!has(before, k) || Math.abs(before[k].value - after[k].value) >= 0.005) plan.measurementsAdded++;
    for (const n of inc.fit_notes) {
      if (existing.fit_notes.some((x) => sameNote(x, n))) continue;
      existing.fit_notes.push({ id: doc.nextNoteId++, ...n });
      plan.notesAdded++;
    }
    existing.updated_at = when;
    plan.peopleUpdated.push(existing.name);
  }

  for (const raw of rec.charts) {
    let c;
    try {
      c = parseChart(structuredClone(raw));
    } catch (e) {
      const what = isObj(raw) && (raw.title || raw.id) ? `'${raw.title || raw.id}'` : "A chart";
      plan.errors.push(`${what} is not valid: ${e instanceof ChartError || e instanceof SyntaxError ? e.message : String(e)}`);
      continue;
    }
    if (loadBuiltin().has(c.id)) {
      if (!(isObj(raw) && raw.builtin)) plan.errors.push(`'${c.id}' is a built-in chart id; give the chart another id.`);
      continue;
    }
    c.builtin = false;
    const existing = doc.charts.find((r) => r.id === c.id);
    if (existing) { existing.chart = c; plan.chartsReplaced.push(c.title); }
    else { doc.charts.push({ id: c.id, chart: c, created_at: when }); plan.chartsAdded.push(c.title); }
  }

  if (mode === "replace") { doc.last_exported_at = store.doc.last_exported_at; }
  plan.apply = () => store.replace(doc);
  return plan;
}

/** A one-paragraph description of a plan, for the confirmation step. */
export function describePlan(plan) {
  const parts = [];
  const list = (a) => a.join(", ");
  if (plan.mode === "replace") parts.push("Everything stored in this browser will be replaced.");
  if (plan.peopleAdded.length) parts.push(`Add ${plan.peopleAdded.length} ${plan.peopleAdded.length === 1 ? "person" : "people"}: ${list(plan.peopleAdded)}.`);
  if (plan.peopleUpdated.length) parts.push(`Update ${list(plan.peopleUpdated)}.`);
  if (plan.measurementsAdded) parts.push(`${plan.measurementsAdded} measurement${plan.measurementsAdded === 1 ? "" : "s"} new or changed.`);
  if (plan.notesAdded) parts.push(`${plan.notesAdded} fit note${plan.notesAdded === 1 ? "" : "s"} added.`);
  if (plan.chartsAdded.length) parts.push(`Add chart${plan.chartsAdded.length === 1 ? "" : "s"}: ${list(plan.chartsAdded)}.`);
  if (plan.chartsReplaced.length) parts.push(`Replace chart${plan.chartsReplaced.length === 1 ? "" : "s"}: ${list(plan.chartsReplaced)}.`);
  if (!parts.length && !plan.errors.length) parts.push("Nothing new: everything in it is already stored.");
  return parts.join(" ");
}
