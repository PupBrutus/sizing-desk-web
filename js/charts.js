// @ts-check
// Size-chart model: declarative data only, never code. Ported from sizing/charts.py.
//
// A chart has one or more axes. Each axis is chosen independently (waist and leg
// length; collar and sleeve). Every axis has dims that tie a column to a body measurement.
//
// basis "body":    the chart lists the BODY measurements each size is cut for.
// basis "garment": the chart lists FINISHED GARMENT measurements, compared through ease.
import T from "../data/tables.js";
import * as E from "./ease.js";
import { BY_KEY, canonicalKey } from "./measurements.js";
import { pyRound } from "./pyround.js";

export const IN = 2.54;
export const CHART_SCHEMA_HELP = T.chartSchemaHelp;

/** @typedef {{measure:string|null, role:"primary"|"secondary"|"info", rule:string|null, half:boolean, round:"nearest"|"up", kind:string|null}} DimSpec */
/** @typedef {{name:string, dims:Record<string,DimSpec>, sizes:Array<Record<string, any>>}} Axis */
/** @typedef {{id:string,title:string,brand:string,system:string,cut:string,garment:string,applies_to:string[],basis:string,unit:string,stretch:string,source:string,notes:string,label_format:string|null,axes:Axis[],builtin:boolean}} Chart */

export class ChartError extends Error {}

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const has = E.has;

function str(d, key, loc, dflt) {
  if (!has(d, key) || d[key] === undefined) {
    if (dflt === undefined) throw new ChartError(`${loc}${key}: Field required`);
    return dflt;
  }
  if (typeof d[key] !== "string") throw new ChartError(`${loc}${key}: Input should be a valid string`);
  return d[key];
}
function optStr(d, key, loc) {
  if (!has(d, key) || d[key] === null || d[key] === undefined) return null;
  if (typeof d[key] !== "string") throw new ChartError(`${loc}${key}: Input should be a valid string`);
  return d[key];
}
function oneOf(d, key, loc, allowed, dflt) {
  if (!has(d, key) || d[key] === undefined) return dflt;
  if (!allowed.includes(d[key])) {
    throw new ChartError(`${loc}${key}: Input should be ${allowed.map((a) => `'${a}'`).join(" or ")}`);
  }
  return d[key];
}

/** @returns {{spec: DimSpec, given: Set<string>}} */
function parseDim(d, loc) {
  if (!isObj(d)) throw new ChartError(`${loc}: Input should be an object`);
  let measure = optStr(d, "measure", loc + ".");
  if (measure !== null) {
    const k = canonicalKey(measure);
    if (!k) {
      throw new ChartError(`${loc}.measure: Value error, unknown body measurement '${measure}'. Valid keys: ${Object.keys(BY_KEY).join(", ")}`);
    }
    measure = k;
  }
  let half = false;
  if (has(d, "half") && d.half !== undefined) {
    if (typeof d.half !== "boolean" && d.half !== 0 && d.half !== 1) throw new ChartError(`${loc}.half: Input should be a valid boolean`);
    half = Boolean(d.half);
  }
  return {
    spec: {
      measure,
      role: oneOf(d, "role", loc + ".", ["primary", "secondary", "info"], "primary"),
      rule: optStr(d, "rule", loc + "."),
      half,
      round: oneOf(d, "round", loc + ".", ["nearest", "up"], "nearest"),
      kind: optStr(d, "kind", loc + "."),
    },
    given: new Set(Object.keys(d)),
  };
}

/** Fill in what a column means from its name when the chart did not say. */
function infer(chart, col, spec, given) {
  const c = col.toLowerCase().replace(/ /g, "_");
  const trouserish = chart.garment === "trousers" || chart.garment === "jeans";
  if (chart.basis === "garment") {
    if (spec.kind === null) {
      const alias = { bust: "chest", seat: "hip", hips: "hip", neck: "collar", pit_to_pit: "chest", shoulders: "shoulder",
        shoulder_width: "shoulder", sleeve_length: "sleeve", leg: "inseam", inside_leg: "inseam", front_rise: "rise",
        back_length: "length", upper_arm: "bicep" };
      spec.kind = has(alias, c) ? alias[c] : c;
    }
    if (spec.measure === null) {
      const dims = E.EASE[chart.garment].dims;
      if (has(dims, spec.kind)) spec.measure = dims[spec.kind].body;
      else if (has(E.LENGTH_RULES, spec.kind)) spec.measure = E.LENGTH_RULES[spec.kind].body;
      else if (spec.kind === "inseam") spec.measure = "inseam";
      else spec.role = "info";
    }
    if (["waist", "bicep", "cuff", "rise", "length"].includes(spec.kind) && !given.has("role")) {
      spec.role = spec.measure ? "secondary" : "info";
    }
    return;
  }
  // body basis
  if (spec.measure === null) {
    if (c === "waist") spec.measure = trouserish && chart.cut !== "womens" ? "waist_trouser" : "waist_natural";
    else if (c === "collar") { spec.measure = "neck"; spec.rule = spec.rule || "collar"; }
    else if (c === "sleeve" && chart.garment === "shirt" && (chart.system === "US" || chart.system === "UK")) spec.measure = "cb_sleeve";
    else if (["inseam", "inside_leg", "leg", "length"].includes(c) && trouserish) { spec.measure = "inseam"; spec.rule = spec.rule || "inseam"; }
    else spec.measure = canonicalKey(c);
    if (spec.measure === null) spec.role = "info";
  }
  if (spec.rule === "collar" && !given.has("round")) spec.round = "up";
}

/**
 * Validate and normalise a chart: everything converted to cm, flat measurements
 * doubled, and each column tied to a body measurement. Throws ChartError.
 * @param {unknown} data chart object or JSON text
 * @returns {Chart}
 */
export function parseChart(data) {
  if (typeof data === "string") data = JSON.parse(data);      // SyntaxError is reported separately by the caller
  if (!isObj(data)) throw new ChartError("Input should be an object");
  const d = /** @type {Record<string, any>} */ (data);

  const id = str(d, "id", "").trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  if (!id) throw new ChartError("id: Value error, chart id is empty");
  const title = str(d, "title", "");
  const brand = str(d, "brand", "", "");
  const system = str(d, "system", "", "INT").trim().toUpperCase() || "INT";
  const cut = oneOf(d, "cut", "", ["mens", "womens", "unisex"], "unisex");
  let garment = str(d, "garment", "").trim().toLowerCase().replace(/ /g, "_");
  if (has(E.GARMENT_ALIASES, garment)) garment = E.GARMENT_ALIASES[garment];
  let applies_to = [];
  if (has(d, "applies_to") && d.applies_to !== undefined) {
    if (!Array.isArray(d.applies_to) || d.applies_to.some((x) => typeof x !== "string")) {
      throw new ChartError("applies_to: Input should be a list of strings");
    }
    applies_to = [...d.applies_to];
  }
  const basis = oneOf(d, "basis", "", ["body", "garment"], "body");
  const unit = oneOf(d, "unit", "", ["cm", "in"], "cm");
  const stretch = oneOf(d, "stretch", "", ["none", "slight", "moderate", "high"], "none");
  const source = str(d, "source", "", "");
  const notes = str(d, "notes", "", "");
  const label_format = optStr(d, "label_format", "");
  if (!has(d, "axes")) throw new ChartError("axes: Field required");
  if (!Array.isArray(d.axes)) throw new ChartError("axes: Input should be a valid list");
  let builtin = false;
  if (has(d, "builtin") && d.builtin !== undefined) {
    if (typeof d.builtin !== "boolean") throw new ChartError("builtin: Input should be a valid boolean");
    builtin = d.builtin;
  }

  /** @type {Chart} */
  const chart = { id, title, brand, system, cut, garment, applies_to, basis, unit, stretch, source, notes, label_format, axes: [], builtin };

  const given = [];           // per axis: which options each column's spec set explicitly
  d.axes.forEach((a, ai) => {
    const loc = `axes.${ai}.`;
    if (!isObj(a)) throw new ChartError(`axes.${ai}: Input should be an object`);
    const name = str(a, "name", loc, "size");
    /** @type {Record<string, DimSpec>} */
    const dims = {};
    const g = new Map();
    if (has(a, "dims") && a.dims !== undefined) {
      if (!isObj(a.dims)) throw new ChartError(`${loc}dims: Input should be an object`);
      for (const [col, spec] of Object.entries(a.dims)) {
        const p = parseDim(spec, `${loc}dims.${col}`);
        dims[col] = p.spec;
        g.set(col, p.given);
      }
    }
    if (!has(a, "sizes")) throw new ChartError(`${loc}sizes: Field required`);
    if (!Array.isArray(a.sizes)) throw new ChartError(`${loc}sizes: Input should be a valid list`);
    if (!a.sizes.length) throw new ChartError(`${loc}sizes: Value error, an axis needs at least one size`);
    const sizes = a.sizes.map((s) => {
      if (!isObj(s)) throw new ChartError(`${loc}sizes: Input should be a list of objects`);
      if (!has(s, "label")) throw new ChartError(`${loc}sizes: Value error, every size needs a 'label'`);
      /** @type {Record<string, any>} */
      const out = {};
      for (const [k, val] of Object.entries(s)) {
        if (k === "label") { out.label = String(val); continue; }
        if (isNum(val)) { out[k] = val; continue; }
        if (Array.isArray(val) && val.length === 2 && val.every(isNum) && val[0] <= val[1]) { out[k] = [...val]; continue; }
        throw new ChartError(`${loc}sizes: Value error, size ${out.label ?? s.label}: '${k}' must be a number or [min, max], got ${JSON.stringify(val)}`);
      }
      return out;
    });
    chart.axes.push({ name, dims, sizes });
    given.push(g);
  });

  // normalise
  if (chart.basis === "garment" && !has(E.EASE, chart.garment)) {
    throw new ChartError("Value error, garment-measurement charts need a garment type with ease data: " +
      `${Object.keys(E.EASE).join(", ")} (got '${chart.garment}')`);
  }
  chart.axes.forEach((axis, ai) => {
    const cols = [];
    for (const s of axis.sizes) for (const k of Object.keys(s)) if (k !== "label" && !cols.includes(k)) cols.push(k);
    if (!cols.length) throw new ChartError(`Value error, axis '${axis.name}' has no measurement columns`);
    for (const col of cols) {
      const spec = axis.dims[col] || { measure: null, role: "primary", rule: null, half: false, round: "nearest", kind: null };
      infer(chart, col, spec, given[ai].get(col) || new Set());
      axis.dims[col] = spec;
    }
    for (const col of Object.keys(axis.dims)) if (!cols.includes(col)) delete axis.dims[col];
    // convert to cm, double flat measurements
    for (const s of axis.sizes) {
      for (const col of cols) {
        if (!has(s, col)) continue;
        const f = (chart.unit === "in" ? IN : 1.0) * (axis.dims[col].half ? 2 : 1);
        const val = s[col];
        s[col] = Array.isArray(val) ? val.map((x) => pyRound(x * f, 2)) : pyRound(val * f, 2);
      }
    }
    for (const spec of Object.values(axis.dims)) spec.half = false;
  });
  chart.unit = "cm";
  return chart;
}

/** The short description used in chart lists. @param {Chart} c */
export function summary(c) {
  return {
    id: c.id, title: c.title, brand: c.brand, system: c.system, cut: c.cut, garment: c.garment,
    applies_to: c.applies_to, basis: c.basis, builtin: c.builtin, source: c.source, notes: c.notes,
    axes: c.axes.map((a) => ({
      name: a.name, sizes: a.sizes.map((s) => s.label),
      needs: [...new Set(Object.values(a.dims).map((d) => d.measure).filter(Boolean))].sort(),
    })),
  };
}

let builtinCache = null;
/** The built-in charts, parsed once. @returns {Map<string, Chart>} */
export function loadBuiltin() {
  if (!builtinCache) {
    builtinCache = new Map();
    for (const raw of T.builtinCharts) {
      const c = parseChart(structuredClone(raw));
      c.builtin = true;
      builtinCache.set(c.id, c);
    }
  }
  return builtinCache;
}
