// @ts-check
// Match a body to size charts, and a garment's measurements to a body.
// Ported from sizing/engine.py, function for function.
import T from "../data/tables.js";
import * as E from "./ease.js";
import { BY_KEY, derive } from "./measurements.js";
import { pyRound, fmtFixed, fmtG, pyFloat } from "./pyround.js";

/** @typedef {import("./charts.js").Chart} Chart */
/** @typedef {import("./charts.js").Axis} Axis */
/** @typedef {import("./charts.js").DimSpec} DimSpec */
/** @typedef {Record<string, number>} Body */

const TIGHT_PENALTY = T.engine.TIGHT_PENALTY;      // a size that is too small is worse than one that is too big
const ROLE_WEIGHT = T.engine.ROLE_WEIGHT;
const has = E.has;
const sortedSet = (a) => [...new Set(a)].sort();
const label = (k) => BY_KEY[k].label;

/** Measured values plus estimates. Returns [values, {key: how it was estimated}]. @param {Body} meas @returns {[Body, Record<string,string>]} */
export function resolveBody(meas) {
  const body = { ...meas };
  /** @type {Record<string,string>} */
  const est = {};
  for (const [k, d] of Object.entries(derive(meas))) { body[k] = d.value; est[k] = d.from; }
  return [body, est];
}

/** @returns {[number, string]} */
function ruleOffset(rule, trouserBreak) {
  if (!rule) return [0.0, ""];
  if (rule === "inseam") {
    const [lo, hi] = has(E.INSEAM_BREAK, trouserBreak) ? E.INSEAM_BREAK[trouserBreak] : E.INSEAM_BREAK.slight_break;
    return [(lo + hi) / 2, `body inside leg ${fmtFixed((lo + hi) / 2, 1, true)} cm for a ${trouserBreak.replace(/_/g, " ")}`];
  }
  if (!has(E.LENGTH_RULES, rule)) return [0.0, ""];
  const r = E.LENGTH_RULES[rule];
  return [(r.add[0] + r.add[1]) / 2, r.note];
}

/**
 * Turn a chart column into contiguous [lo, hi] intervals per size label.
 * Published charts leave gaps (86-89, 90-93) or list one nominal value per size.
 * Gaps are split down the middle so every body lands somewhere.
 * @param {Axis} axis @param {string} col @param {DimSpec} spec @returns {Map<string, [number, number]>}
 */
function intervals(axis, col, spec) {
  /** @type {Map<string, [number, number]>} */
  const out = new Map();
  const rows = axis.sizes.filter((s) => has(s, col)).map((s) => /** @type {[string, any]} */ ([s.label, s[col]]));
  if (!rows.length) return out;
  if (rows.every(([, v]) => !Array.isArray(v))) {
    const order = [...rows].sort((a, b) => a[1] - b[1]);
    const vals = order.map((r) => r[1]);
    order.forEach(([lab, v], i) => {
      let prev = null, next = null;
      for (let j = i - 1; j >= 0; j--) if (vals[j] < v) { prev = vals[j]; break; }
      for (let j = i + 1; j < vals.length; j++) if (vals[j] > v) { next = vals[j]; break; }
      const stepLo = prev !== null ? v - prev : next !== null ? next - v : 2.0;
      const stepHi = next !== null ? next - v : stepLo;
      out.set(lab, spec.round === "up" ? [v - stepLo, v] : [v - stepLo / 2, v + stepHi / 2]);
    });
    return out;
  }
  const spans = rows.map(([lab, v]) => (Array.isArray(v) ? [lab, v[0], v[1]] : [lab, v, v]));
  const order = spans.map((_, i) => i).sort((a, b) => spans[a][1] - spans[b][1] || spans[a][2] - spans[b][2]);
  for (let k = 0; k + 1 < order.length; k++) {
    const a = spans[order[k]], b = spans[order[k + 1]];
    if (b[1] > a[2]) {                         // gap between neighbours
      const mid = (a[2] + b[1]) / 2;
      a[2] = mid; b[1] = mid;
    }
  }
  for (const [lab, lo, hi] of spans) out.set(lab, [lo, hi]);
  return out;
}

/** 0 inside the range; positive = value is above it. */
function delta(value, lo, hi) {
  if (value > hi) return value - hi;
  if (value < lo) return value - lo;
  return 0.0;
}

function verdict(d) {
  const a = Math.abs(d);
  if (a < 0.05) return "in range";
  if (d > 0) return `${fmtFixed(a, 1)} cm over the range (${a <= 2 ? "snug" : a <= 5 ? "tight" : "too small"})`;
  return `${fmtFixed(a, 1)} cm under the range (${a <= 2 ? "slightly roomy" : a <= 6 ? "loose" : "too big"})`;
}

/** @param {Chart} chart @param {Axis} axis @param {Body} body @param {Record<string,string>} est */
function matchAxisBody(chart, axis, body, est, fit, trouserBreak) {
  /** @type {Map<string, {spec: DimSpec, value: number, intervals: Map<string,[number,number]>}>} */
  const cols = new Map();
  const missing = [], notes = [];
  for (const [col, spec] of Object.entries(axis.dims)) {
    if (spec.role === "info" || !spec.measure) continue;
    if (!has(body, spec.measure)) { missing.push(spec.measure); continue; }
    const [off, why] = ruleOffset(spec.rule, trouserBreak);
    cols.set(col, { spec, value: body[spec.measure] + off, intervals: intervals(axis, col, spec) });
    if (has(est, spec.measure)) notes.push(`${label(spec.measure)} was not measured; estimated from ${est[spec.measure]}.`);
    if (off) notes.push(`${col}: ${why}`);
  }
  const primariesPresent = [...cols].filter(([, d]) => d.spec.role === "primary").map(([c]) => c);
  const primariesAll = Object.entries(axis.dims).filter(([, s]) => s.role === "primary" && s.measure).map(([c]) => c);
  /** @type {Record<string, any>} */
  const res = { axis: axis.name, recommended: null, missing: sortedSet(missing), notes };
  if (!primariesPresent.length) {
    const fromPrimaries = primariesAll.map((c) => axis.dims[c].measure);
    const need = sortedSet(fromPrimaries.length ? fromPrimaries : missing);
    res.status = "needs_measurements";
    res.needs = need;
    res.notes.push("Cannot size this without: " + need.map(label).join(", "));
    return res;
  }

  const scored = [];
  axis.sizes.forEach((s, idx) => {
    let cost = 0.0, usable = true;
    /** @type {Record<string, any>} */
    const dims = {};
    for (const [col, d] of cols) {
      const iv = d.intervals.get(s.label);
      if (!iv) { if (d.spec.role === "primary") usable = false; continue; }
      const dl = delta(d.value, iv[0], iv[1]);
      cost += ROLE_WEIGHT[d.spec.role] * (dl > 0 ? dl * TIGHT_PENALTY : -dl);
      const pos = iv[1] > iv[0] ? (d.value - iv[0]) / (iv[1] - iv[0]) : 0.5;
      dims[col] = { measure: d.spec.measure, body_cm: pyRound(d.value, 1), size_range_cm: [pyRound(iv[0], 1), pyRound(iv[1], 1)],
        delta_cm: pyRound(dl, 1), verdict: verdict(dl), position: pyRound(Math.min(Math.max(pos, 0), 1), 2), role: d.spec.role };
    }
    if (usable && Object.keys(dims).length) scored.push({ label: s.label, index: idx, cost: pyRound(cost, 2), dims });
  });
  if (!scored.length) { res.status = "no_sizes"; return res; }
  let best = scored[0];
  for (const r of scored) if (r.cost < best.cost) best = r;      // ties keep the earlier size
  const byIndex = new Map(scored.map((r) => [r.index, r]));

  // which size each dimension would pick on its own: exposes odd proportions
  const perDim = [];
  for (const [col, d] of cols) {
    let pick = null;
    axis.sizes.forEach((s) => {
      const iv = d.intervals.get(s.label);
      if (!iv) return;
      const a = Math.abs(delta(d.value, iv[0], iv[1]));
      if (pick === null || a < pick[0]) pick = [a, s.label];
    });
    if (pick) perDim.push([col, pick[1]]);
  }
  if (new Set(perDim.map((p) => p[1])).size > 1) {
    res.notes.push("Proportions differ from this chart: " + perDim.map(([c, l]) => `${c} alone points to ${l}`).join(", ") +
      ". The recommendation favours the size that is not too small anywhere; expect the other areas to be roomy.");
  }

  const standard = best;
  let chosen = best, reason = "Best overall match to the chart.";
  const prim = primariesPresent[0];
  const bp = best.dims[prim];
  const p = bp ? bp.position : 0.5;
  const up = byIndex.get(best.index + 1), down = byIndex.get(best.index - 1);
  const inRange = (bp ? bp.delta_cm : 0) === 0;
  // fit preference only moves the size on body-girth axes, never on collars, sleeves or leg lengths
  const pspec = cols.get(prim).spec;
  if (pspec.rule || !["chest", "upper_chest", "hip"].includes(pspec.measure)) {
    // leave the chart match alone
  } else if (fit === "oversized" && up) {
    chosen = up; reason = "One size up from the chart match for an oversized fit.";
  } else if (fit === "relaxed" && up && inRange && p >= 0.6) {
    chosen = up; reason = `Near the top of ${best.label} on ${prim}; sized up for a relaxed fit.`;
  } else if ((fit === "slim" || fit === "close") && down && inRange && p <= 0.3) {
    chosen = down;
    reason = `Near the bottom of ${best.label} on ${prim}; sized down for a ${fit} fit. ` +
      "It will be snug: check the brand's garment measurements if it is a rigid fabric.";
  }
  const alt = [];
  for (const [cand, lim] of /** @type {[any, number][]} */ ([[down, 1.5], [up, -3.0]])) {
    if (!cand || cand === chosen || !has(cand.dims, prim)) continue;
    const dd = cand.dims[prim].delta_cm;
    if ((lim > 0 && dd >= 0 && dd <= lim) || (lim < 0 && lim <= dd && dd <= 0)) alt.push(cand.label);
  }
  if (standard !== chosen && !alt.includes(standard.label)) alt.unshift(standard.label);

  let edge = null;
  const d0 = best.dims[prim];
  if (d0 && d0.delta_cm > 2 && !up) edge = `Above the largest size on this chart by ${pyFloat(d0.delta_cm)} cm at the ${prim}.`;
  else if (d0 && d0.delta_cm < -2 && !down) edge = `Below the smallest size on this chart by ${pyFloat(-d0.delta_cm)} cm at the ${prim}.`;
  let worst = 0;
  for (const v of Object.values(chosen.dims)) if (v.role === "primary") worst = Math.max(worst, Math.abs(v.delta_cm));
  const anyEstimated = [...cols.keys()].some((c) => has(est, axis.dims[c].measure));
  const confidence = worst === 0 && !missing.length && !anyEstimated ? "high" : worst <= 3 ? "medium" : "low";
  /** @type {Record<string, any>} */
  const detail = {};
  for (const [k, v] of Object.entries(chosen.dims)) { const { position, ...rest } = v; detail[k] = rest; }
  Object.assign(res, { status: "ok", recommended: chosen.label, chart_match: standard.label, reason, alternatives: alt, confidence, detail });
  if (edge) res.notes.push(edge);
  if (missing.length) res.notes.push("Not checked (no measurement): " + sortedSet(missing).map(label).join(", "));
  return res;
}

// ---------------------------------------------------------------- garments

/**
 * Compare finished garment measurements with a body, through ease.
 * garmentCm uses dimension names: chest, waist, hip, bicep, thigh (full circumferences)
 * and shoulder, sleeve, sleeve_cb, collar, cuff, rise, inseam.
 * @param {string} gtype @param {Record<string, number|null>} garmentCm @param {Body} body @param {Record<string,string>} est
 * @param {string} [fit] @param {string} [stretch] @param {string} [trouserBreak] @param {Record<string,string>|null} [dimMeasure]
 */
export function analyseGarment(gtype, garmentCm, body, est, fit = "regular", stretch = "none", trouserBreak = "slight_break", dimMeasure = null) {
  const spec = E.EASE[gtype];
  /** @type {Record<string, any>} */
  const dimsOut = {};
  let cost = 0.0;
  const missing = [], notes = [], overallFits = [];
  for (const [dim, g] of Object.entries(garmentCm)) {
    if (g === null || g === undefined) continue;
    const override = dimMeasure && has(dimMeasure, dim) ? dimMeasure[dim] : null;
    if (has(spec.dims, dim)) {
      const bkey = override || spec.dims[dim].body;
      if (!has(body, bkey)) { missing.push(bkey); continue; }
      const b = body[bkey];
      const e = g - b;
      const cls = E.classify(gtype, dim, e, b, stretch);
      const fixed = Boolean(spec.dims[dim].fixed);
      const [lo, hi] = E.targetRange(gtype, dim, fit, b, stretch);
      const d = delta(g, lo, hi);              // + = garment bigger than wanted
      cost += (d < 0 ? -d * TIGHT_PENALTY : d) * (dim === "chest" || dim === "hip" ? 1.0 : 0.6);
      if (cls === "too_tight") cost += 25;
      const v = cls === "too_tight" ? "too tight" : cls === "too_big" ? "far too big" : fixed && cls === "regular" ? "fits" : E.FIT_LABELS[cls];
      dimsOut[dim] = { garment_cm: pyRound(g, 1), body_cm: pyRound(b, 1), body_measure: bkey, ease_cm: pyRound(e, 1),
        ease_pct: pyRound(100 * e / b, 1), fit: cls, verdict: v, ["wanted_for_" + fit]: [lo, hi], vs_wanted_cm: pyRound(d, 1) };
      if (!fixed) overallFits.push(cls);
      if (has(est, bkey)) notes.push(`${label(bkey)} is an estimate (${est[bkey]}).`);
    } else if (has(E.LENGTH_RULES, dim) || dim === "inseam") {
      let bkey, add, note;
      if (dim === "inseam") {
        bkey = override || "inseam";
        add = has(E.INSEAM_BREAK, trouserBreak) ? E.INSEAM_BREAK[trouserBreak] : E.INSEAM_BREAK.slight_break;
        note = `Target is for a ${trouserBreak.replace(/_/g, " ")}.`;
      } else {
        const r = E.LENGTH_RULES[dim];
        bkey = override || r.body; add = r.add; note = r.note;
        if (dim === "shoulder" && gtype === "coat") add = [1.0, 3.0];
      }
      if (!has(body, bkey)) { missing.push(bkey); continue; }
      const b = body[bkey];
      const lo = b + add[0], hi = b + add[1];
      const d = delta(g, lo, hi);
      const narrowish = dim === "shoulder" || dim === "collar" || dim === "cuff";
      let shortWord = narrowish ? "narrow" : "short";
      const longWord = narrowish ? "wide" : "long";
      if ((dim === "collar" || dim === "cuff") && d < 0) shortWord = "tight";
      const v = Math.abs(d) < 0.05 ? "good" : `${fmtFixed(Math.abs(d), 1)} cm ${d > 0 ? longWord : shortWord}`;
      const critical = dim === "shoulder" || dim === "collar";
      cost += Math.abs(d) * (critical ? 1.5 : 0.5) * (d < 0 && critical ? TIGHT_PENALTY : 1);
      dimsOut[dim] = { garment_cm: pyRound(g, 1), body_cm: pyRound(b, 1), body_measure: bkey,
        wanted_cm: [pyRound(lo, 1), pyRound(hi, 1)], vs_wanted_cm: pyRound(d, 1), verdict: v, note };
      if (has(est, bkey)) notes.push(`${label(bkey)} is an estimate (${est[bkey]}).`);
    } else {
      dimsOut[dim] = { garment_cm: pyRound(g, 1), verdict: "not compared (no body rule for this column)" };
    }
  }

  const order = ["too_tight", ...E.FITS, "too_big"];
  let overall;
  if (overallFits.length) {
    let tightest = overallFits[0], loosest = overallFits[0];
    for (const f of overallFits) {
      if (order.indexOf(f) < order.indexOf(tightest)) tightest = f;
      if (order.indexOf(f) > order.indexOf(loosest)) loosest = f;
    }
    if (tightest === "too_tight") overall = "too tight somewhere: see the dimensions marked too tight";
    else if (tightest === loosest) overall = E.FIT_LABELS[tightest];
    else overall = `${E.FIT_LABELS[tightest]} at its tightest point, ${E.FIT_LABELS[loosest]} at its loosest`;
  } else {
    overall = "no circumference could be compared";
  }
  return { garment_type: gtype, wanted_fit: fit, stretch, overall, dimensions: dimsOut, advice: alterationAdvice(gtype, dimsOut, fit),
    missing: sortedSet(missing), notes: sortedSet(notes), cost: pyRound(cost, 2) };
}

function alterationAdvice(gtype, dims, fit) {
  const out = [];
  const A = E.ALTERATIONS;
  const f1 = (x) => fmtFixed(x, 1);
  const g = (d) => (has(dims, d) && dims[d].vs_wanted_cm !== undefined ? dims[d].vs_wanted_cm : null);
  const tight = (d) => has(dims, d) && dims[d].fit === "too_tight";
  if (gtype === "trousers" || gtype === "jeans") {
    if (tight("hip") || tight("thigh")) {
      out.push("Too small in the seat or thigh. That cannot be let out meaningfully: size up and have the waist taken in.");
    }
    const w = g("waist");
    if (w !== null && w > 0) {
      const lim = A.trouser_waist.in;
      out.push(`Waist is ${f1(w)} cm bigger than needed: ` +
        (w <= lim ? "an easy alteration." : `more than a tailor can take in cleanly (about ${fmtG(lim)} cm).`));
    }
    if (w !== null && w < 0) {
      out.push(`Waist is ${f1(-w)} cm too small` + (-w <= A.trouser_waist.out ? ": can usually be let out." : ": beyond what can be let out; size up."));
    }
    const i = g("inseam");
    if (i !== null && i > 0) out.push(`Legs are ${f1(i)} cm long for the chosen break: hemming is easy.`);
    if (i !== null && i < -2.5) out.push(`Legs are ${f1(-i)} cm short and cannot normally be lengthened that much: look for a longer length.`);
    const r = g("rise");
    if (r !== null && Math.abs(r) > 0) {
      out.push("Rise cannot be altered. " + (r < 0
        ? "This sits lower than the natural waist (mid/low rise), which is normal for most trousers."
        : "This rise is long; the crotch will sit low unless worn high."));
    }
  }
  if (gtype === "jacket" || gtype === "coat") {
    const s = g("shoulder");
    if (s !== null && Math.abs(s) > 0) {
      out.push(`Shoulders are ${f1(Math.abs(s))} cm ${s > 0 ? "wide" : "narrow"}. Shoulders cannot practically be altered: ` +
        "choose the size by shoulders first.");
    }
    if (tight("chest")) out.push("Chest is too tight; only about 1 cm can be let out. Size up.");
    const w = g("waist");
    if (w !== null && w > 0) {
      out.push(`Waist has ${f1(w)} cm more room than the ${fit} target: taking in a jacket waist is routine (up to about 5 cm).`);
    }
    const sl = g("sleeve");
    if (sl !== null && sl > 0) out.push(`Sleeves ${f1(sl)} cm long: shortening by up to about 2.5 cm is easy; more disturbs the buttons.`);
    if (sl !== null && sl < -1.3) out.push(`Sleeves ${f1(-sl)} cm short; only about 1.3 cm can be let down.`);
  }
  if (gtype === "shirt") {
    if (tight("chest")) out.push("Chest is too tight and shirts cannot be let out: size up.");
    const c = g("collar");
    if (c !== null && c <= -0.75) out.push("Collar is too small to button comfortably: go up a collar size.");
    const w = g("waist");
    if (w !== null && w > 4) out.push(`Waist has ${f1(w)} cm more than the ${fit} target: darts or side seams fix this cheaply.`);
    const sl = g("sleeve_cb") !== null ? g("sleeve_cb") : g("sleeve");
    if (sl !== null && sl > 1) out.push(`Sleeves ${f1(sl)} cm long: can be shortened.`);
    if (sl !== null && sl < -1) out.push(`Sleeves ${f1(-sl)} cm short: cannot be lengthened.`);
  }
  if ((gtype === "tshirt" || gtype === "sweater") && tight("chest")) {
    out.push("Smaller than the body by more than the fabric is likely to stretch comfortably: size up.");
  }
  if (gtype === "dress" || gtype === "skirt") {
    if (tight("hip") || tight("chest")) out.push("Too small at the bust or hip: size up and take in the waist.");
  }
  return out;
}

/** @param {Chart} chart @param {Axis} axis @param {Body} body @param {Record<string,string>} est */
function matchAxisGarment(chart, axis, body, est, fit, trouserBreak) {
  const rows = axis.sizes.map((s, idx) => {
    /** @type {Record<string, number>} */
    const garment = {};
    /** @type {Record<string, string>} */
    const dm = {};
    for (const [col, spec] of Object.entries(axis.dims)) {
      if (!has(s, col) || !spec.kind) continue;
      const v = s[col];
      garment[spec.kind] = Array.isArray(v) ? (v[0] + v[1]) / 2 : v;
      if (spec.measure) dm[spec.kind] = spec.measure;
    }
    const a = analyseGarment(chart.garment, garment, body, est, fit, chart.stretch, trouserBreak, dm);
    const compared = Object.values(a.dimensions).filter((d) => has(d, "body_cm")).length;
    return { label: s.label, index: idx, analysis: a, compared };
  });
  const usable = rows.filter((r) => r.compared);
  /** @type {Record<string, any>} */
  const res = { axis: axis.name, recommended: null, notes: [] };
  if (!usable.length) {
    const need = sortedSet(rows.flatMap((r) => r.analysis.missing));
    Object.assign(res, { status: "needs_measurements", needs: need, missing: need });
    res.notes.push("Cannot compare without: " + need.map(label).join(", "));
    return res;
  }
  let best = usable[0];
  for (const r of usable) if (r.analysis.cost < best.analysis.cost) best = r;
  const alts = usable.filter((r) => r !== best && Math.abs(r.index - best.index) === 1 && r.analysis.cost <= best.analysis.cost + 8)
    .map((r) => r.label);
  const a = best.analysis;
  const tight = Object.values(a.dimensions).some((d) => d.fit === "too_tight");
  Object.assign(res, {
    status: "ok", recommended: best.label, chart_match: best.label,
    reason: `Closest finished measurements to a ${fit} fit on this body: ${a.overall}.`,
    alternatives: alts,
    confidence: tight ? "low" : a.cost < 4 && !a.missing.length ? "high" : "medium",
    detail: a.dimensions, advice: a.advice, missing: a.missing,
    by_size: usable.map((r) => ({ label: r.label, overall: r.analysis.overall,
      ease_cm: Object.fromEntries(Object.entries(r.analysis.dimensions).filter(([, v]) => has(v, "ease_cm")).map(([k, v]) => [k, v.ease_cm])) })),
  });
  res.notes.push(...a.notes);
  return res;
}

/** Python's "…{name}…".format(**labels); null when a name is missing, as Python falls back there. */
function formatLabel(fmt, labels) {
  let failed = false;
  const out = fmt.replace(/\{\{|\}\}|\{([^{}]*)\}/g, (m, name) => {
    if (m === "{{") return "{";
    if (m === "}}") return "}";
    if (!labels.has(name)) { failed = true; return ""; }
    return labels.get(name);
  });
  return failed ? null : out;
}

/**
 * Run one chart against a body. One result per axis, plus the combined size label.
 * @param {Chart} chart @param {Body} meas @param {string} [fit] @param {string} [trouserBreak]
 */
export function evaluateChart(chart, meas, fit = "regular", trouserBreak = "slight_break") {
  const [body, est] = resolveBody(meas);
  const fn = chart.basis === "garment" ? matchAxisGarment : matchAxisBody;
  const axes = chart.axes.map((ax) => fn(chart, ax, body, est, fit, trouserBreak));
  const labels = new Map(axes.map((a) => [a.axis, a.recommended ?? null]));
  const values = [...labels.values()];
  const complete = values.every(Boolean);
  let size;
  if (complete) {
    size = chart.label_format ? formatLabel(chart.label_format, labels) : null;
    if (size === null) size = values.join(" / ");
  } else {
    const got = [...labels].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
    size = got.length ? "partial: " + got.join(", ") : null;
  }
  const confOrder = ["high", "medium", "low"];
  let confidence = null;
  for (const a of axes) {
    if (a.confidence && (confidence === null || confOrder.indexOf(a.confidence) > confOrder.indexOf(confidence))) confidence = a.confidence;
  }
  return { chart: chart.id, title: chart.title, brand: chart.brand, system: chart.system, cut: chart.cut, garment: chart.garment,
    basis: chart.basis, size, complete, confidence, axes, source: chart.source, chart_notes: chart.notes };
}

/**
 * The finished garment measurements to look for on a product page.
 * @param {string} gtype @param {Body} meas @param {string} [fit] @param {string} [stretch] @param {string} [trouserBreak]
 */
export function targetGarment(gtype, meas, fit = "regular", stretch = "none", trouserBreak = "slight_break") {
  const [body, est] = resolveBody(meas);
  const spec = E.EASE[gtype];
  /** @type {Record<string, any>} */
  const out = {};
  const missing = [];
  for (const [dim, d] of Object.entries(spec.dims)) {
    if (!has(body, d.body)) { missing.push(d.body); continue; }
    const b = body[d.body];
    const [lo, hi] = E.targetRange(gtype, dim, fit, b, stretch);
    out[dim] = { body_measure: d.body, body_cm: pyRound(b, 1), garment_cm: [lo, hi], flat_cm: [pyRound(lo / 2, 1), pyRound(hi / 2, 1)],
      ease_cm: [pyRound(lo - b, 1), pyRound(hi - b, 1)], estimated: has(est, d.body) };
  }
  const rules = { shirt: ["collar", "sleeve_cb", "sleeve", "shoulder", "cuff"], jacket: ["shoulder", "sleeve"], coat: ["shoulder", "sleeve"],
    tshirt: ["shoulder"], sweater: ["shoulder", "sleeve"], trousers: ["rise"], jeans: ["rise"] }[gtype] || [];
  for (const r of rules) {
    const rule = E.LENGTH_RULES[r];
    if (!has(body, rule.body)) { missing.push(rule.body); continue; }
    const b = body[rule.body];
    let add = r === "shoulder" && gtype === "coat" ? [1.0, 3.0] : rule.add;
    if (r === "sleeve" && (gtype === "jacket" || gtype === "coat")) add = [-0.5, 1.0];
    out[r] = { body_measure: rule.body, body_cm: pyRound(b, 1), garment_cm: [pyRound(b + add[0], 1), pyRound(b + add[1], 1)],
      note: rule.note, estimated: has(est, rule.body) };
  }
  const trouserish = gtype === "trousers" || gtype === "jeans";
  if (trouserish && has(body, "inseam")) {
    out.inseam = { body_measure: "inseam", body_cm: pyRound(body.inseam, 1),
      by_break_cm: Object.fromEntries(Object.entries(E.INSEAM_BREAK).map(([k, [lo, hi]]) => [k, [pyRound(body.inseam + lo, 1), pyRound(body.inseam + hi, 1)]])),
      garment_cm: E.INSEAM_BREAK[trouserBreak].map((x) => pyRound(body.inseam + x, 1)) };
  } else if (trouserish) {
    missing.push("inseam");
  }
  /** @type {Record<string, any>} */
  const extra = {};
  if ((gtype === "jacket" || gtype === "coat") && has(body, "height")) {
    extra.length_letter = E.jacketLengthLetter(body.height);
    extra.approx_back_length_cm = [pyRound(body.height * 0.43 - 2, 1), pyRound(body.height * 0.43 + 2, 1)];
  }
  return { garment_type: gtype, label: spec.label, fit, stretch, targets: out, extra, missing: sortedSet(missing),
    priority: E.PRIORITY[gtype] || [],
    provenance: { P: "published ease chart", D: "derived guidance", "P+D": "published for chest, derived elsewhere" }[spec.src],
    how_to_read: "garment_cm is the full circumference to look for; flat_cm is the same thing measured " +
      "flat across the garment (pit-to-pit, waistband laid flat), which is how most shops list it." };
}
