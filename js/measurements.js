// @ts-check
// The body-measurement dictionary. Ported from sizing/measurements.py; the tables
// themselves come from web/data/tables.js, which is generated from the Python.
//
// Every value is a measurement of the BODY in centimetres (weight in kg).
import T from "../data/tables.js";
import { pyRound, fmtG } from "./pyround.js";

/** @typedef {{key:string,label:string,group:string,how:string,tip:string,used_for:string[],lo:number,hi:number,priority:number,unit:string}} Measure */
/** @typedef {Record<string, number>} Body */

/** @type {Measure[]} */
export const MEASURES = T.measures;
export const GROUPS = T.groups;
/** @type {Record<string, Measure>} */
export const BY_KEY = Object.fromEntries(MEASURES.map((m) => [m.key, m]));
/** @type {Record<string, string>} */
export const ALIASES = T.aliases;
export const CORE_KEYS = MEASURES.filter((m) => m.priority === 1).map((m) => m.key);

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** Map whatever someone typed ("Bust", "inside leg", "hip_cm") onto a dictionary key, or null. @param {string} key */
export function canonicalKey(key) {
  let k = String(key).trim().toLowerCase().replace(/ /g, "_").replace(/-/g, "_");
  if (k.endsWith("_cm")) k = k.slice(0, -3);
  if (has(ALIASES, k)) k = ALIASES[k];
  return has(BY_KEY, k) ? k : null;
}

/** A warning if the value is implausible for an adult, else null. @param {string} key @param {number} valueCm */
export function validate(key, valueCm) {
  const m = BY_KEY[key];
  if (valueCm < m.lo || valueCm > m.hi) {
    return `${m.label}: ${fmtG(valueCm)} ${m.unit} is outside the plausible adult range ` +
      `(${fmtG(m.lo)}-${fmtG(m.hi)} ${m.unit}). Check the unit (cm vs inches).`;
  }
  return null;
}

/**
 * Estimate measurements that were not taken from ones that were.
 * Estimates are always reported as estimates; a measured value always wins.
 * @param {Body} meas @returns {Record<string, {value:number, from:string}>}
 */
export function derive(meas) {
  /** @type {Record<string, {value:number, from:string}>} */
  const out = {};
  if (!has(meas, "cb_sleeve") && has(meas, "shoulder_width") && has(meas, "arm_length")) {
    out.cb_sleeve = { value: pyRound(meas.shoulder_width / 2 + meas.arm_length, 1), from: "half shoulder width + arm length" };
  }
  if (!has(meas, "waist_trouser") && has(meas, "waist_natural")) {
    out.waist_trouser = { value: pyRound(meas.waist_natural + 2.5, 1),
      from: "natural waist + 2.5 cm (rough: measure where trousers sit for accuracy)" };
  }
  return out;
}

/** Proportion facts that explain why standard sizes do or do not fit. @param {Body} meas @param {string} [cut] */
export function insights(meas, cut = "any") {
  const out = [];
  const g = (k) => (has(meas, k) ? meas[k] : undefined);
  if (cut !== "womens" && g("chest") && g("waist_natural")) {
    const drop = g("chest") - g("waist_natural");
    out.push({ key: "chest_waist_drop", label: "Chest - waist (drop)", value_cm: pyRound(drop, 1),
      note: "Off-the-rack men's suits assume about 15 cm (6 in) between jacket chest and trouser waist. " +
        (drop > 20 ? "A bigger drop (athletic build): buy suit separates, expect waist suppression/taking in."
          : drop < 10 ? "A smaller drop: look for 'portly'/'classic' cuts or buy separates, jackets may be tight at the waist."
          : "Close to the standard drop.") });
  }
  if (cut !== "mens" && g("hip") && g("waist_natural")) {
    const d = g("hip") - g("waist_natural");
    out.push({ key: "hip_waist_diff", label: "Hip - waist", value_cm: pyRound(d, 1),
      note: "Women's standard sizes assume roughly 24-26 cm. " +
        (d > 29 ? "Larger than that ('curvy' fits; expect waist gaping in straight cuts)."
          : d < 20 ? "Smaller than that ('straight' fits; fit the waist, hips will be roomy)."
          : "Near the standard proportion.") });
  }
  if (cut !== "mens" && g("chest") && g("underbust")) {
    out.push({ key: "bust_underbust_diff", label: "Bust - underbust", value_cm: pyRound(g("chest") - g("underbust"), 1),
      note: "Determines bra cup; a large difference also means tops chosen by full bust run big in the shoulders." });
  }
  if (g("height") && g("inseam")) {
    const r = g("inseam") / g("height");
    out.push({ key: "leg_ratio", label: "Inside leg / height", value: pyRound(r, 3),
      note: "Typical is about 0.45-0.47. " +
        (r > 0.475 ? "Long legs / short torso: may need long trousers but regular tops."
          : r < 0.445 ? "Short legs / long torso: may need short trousers and long/tall tops."
          : "Balanced proportions.") });
  }
  if (g("height") && g("back_length")) {
    const r = g("back_length") / g("height");
    out.push({ key: "torso_ratio", label: "Back length / height", value: pyRound(r, 3),
      note: "About 0.24-0.26 is typical. Higher = long torso (look for tall/long tops)." });
  }
  return out;
}

export function guide() {
  return { principles: T.principles, groups: GROUPS, measurements: MEASURES, core_set: CORE_KEYS };
}
