// @ts-check
// Ease: the gap between a finished garment and the body inside it.
//
//     garment measurement = body measurement + wearing ease + design ease
//
// Ported from sizing/ease.py. The numbers live in web/data/tables.js (generated).
import T from "../data/tables.js";
import { pyRound } from "./pyround.js";

const E = T.ease;
/** @type {string[]} */
export const FITS = E.FITS;
/** @type {Record<string,string>} */
export const FIT_LABELS = E.FIT_LABELS;
/** @type {Record<string, {label:string, fabric:string, src:string, dims:Record<string,{body:string,t:number[],fixed?:boolean}>}>} */
export const EASE = E.EASE;
/** @type {Record<string,string>} */
export const GARMENT_ALIASES = E.GARMENT_ALIASES;
/** @type {Record<string,{label:string,pct:number,flat:number}>} */
export const STRETCH = E.STRETCH;
export const MIN_WEARING_EASE_WOVEN = E.MIN_WEARING_EASE_WOVEN;
/** @type {Record<string,{body:string,add:number[],src:string,note:string}>} */
export const LENGTH_RULES = E.LENGTH_RULES;
/** @type {Record<string,number[]>} */
export const INSEAM_BREAK = E.INSEAM_BREAK;
export const JACKET_LENGTH_BY_HEIGHT = E.JACKET_LENGTH_BY_HEIGHT;
/** @type {Record<string,{in:number,out:number,ease:string}>} */
export const ALTERATIONS = E.ALTERATIONS;
/** @type {Record<string,string[]>} */
export const PRIORITY = E.PRIORITY;

export const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** "Dress Shirt" -> "shirt"; null if there is no ease data for it. @param {string} name */
export function garmentType(name) {
  let k = (name || "").trim().toLowerCase().replace(/ /g, "_");
  if (has(GARMENT_ALIASES, k)) k = GARMENT_ALIASES[k];
  return has(EASE, k) ? k : null;
}

/**
 * The six ease thresholds for a garment dimension on this body, after stretch.
 * Stretch lets a garment be smaller; it does not make a big garment less big.
 * @param {string} gtype @param {string} dim @param {number} bodyCm @param {string} [stretch]
 */
export function thresholds(gtype, dim, bodyCm, stretch = "none") {
  const spec = EASE[gtype].dims[dim];
  const s = has(STRETCH, stretch) ? STRETCH[stretch] : STRETCH.none;
  const shift = s.flat + s.pct * bodyCm;
  const t = spec.t;
  return [pyRound(t[0] - shift, 1), pyRound(t[1] - shift, 1), pyRound(t[2] - shift / 2, 1), t[3], t[4], t[5]];
}

/** Which fit a given amount of ease produces. @returns {string} */
export function classify(gtype, dim, easeCm, bodyCm, stretch = "none") {
  const t = thresholds(gtype, dim, bodyCm, stretch);
  if (easeCm < t[0]) return "too_tight";
  if (easeCm > t[5]) return "too_big";
  if (EASE[gtype].dims[dim].fixed) {           // waistbands: within t0..t3 is simply "fits"
    if (easeCm <= t[3]) return "regular";
    return easeCm <= t[4] ? "relaxed" : "oversized";
  }
  for (let i = 0; i < FITS.length; i++) {
    if (easeCm < t[i + 1] || i === FITS.length - 1) return FITS[i];
  }
  return "oversized";
}

/** Finished garment measurement range that gives `fit` on this body. @returns {[number, number]} */
export function targetRange(gtype, dim, fit, bodyCm, stretch = "none") {
  const t = thresholds(gtype, dim, bodyCm, stretch);
  if (EASE[gtype].dims[dim].fixed) return [pyRound(bodyCm + t[1], 1), pyRound(bodyCm + t[3], 1)];
  const i = FITS.indexOf(fit);
  return [pyRound(bodyCm + t[i], 1), pyRound(bodyCm + t[i + 1], 1)];
}

/** @param {number} heightCm */
export function jacketLengthLetter(heightCm) {
  for (const [lo, hi, name] of JACKET_LENGTH_BY_HEIGHT) if (lo <= heightCm && heightCm < hi) return name;
  return "Regular (R)";
}
