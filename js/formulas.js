// @ts-check
// Sizes defined by a formula rather than a brand's table: shoes, bras, hats, gloves,
// rings, belts, suit labels. Ported from sizing/formulas.py.
import T from "../data/tables.js";
import { jacketLengthLetter } from "./ease.js";
import { pyRound, fmtG, fmtFixed, pyInt } from "./pyround.js";

const IN = 2.54;
const { WIDTH_LETTERS, EU_CUPS, UK_CUPS, US_CUPS } = T.formulas;

/** Python's round(x) with no digits: a whole number, and never negative zero. */
const rint = (x) => pyRound(x) + 0;
const half = (x) => rint(x * 2) / 2;
const fmt = fmtG;

function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }

/** 7.125 -> "7 1/8". @param {number} x */
function frac8(x) {
  let whole = pyInt(x);
  let eighths = rint((x - whole) * 8);
  if (eighths === 8) { whole += 1; eighths = 0; }
  if (!eighths) return String(whole);
  const g = gcd(eighths, 8);
  return `${whole} ${eighths / g}/${8 / g}`;
}

/**
 * ISO/TS 19407 conversions from foot length, plus the athletic-brand variant.
 * Shoe sizes describe the last, not the foot: the standard assumes about 1.3-1.7 cm
 * of toe allowance, athletic brands about 2 cm.
 * @param {number} footLengthCm @param {number|null} [footWidthCm] @param {string} [cut]
 */
export function shoes(footLengthCm, footWidthCm = null, cut = "any") {
  const L = footLengthCm, Lin = L / IN;
  const system = (allowShift, usUk) => {
    const uk = 3 * Lin - 23 + allowShift * 3 / IN;         // extra allowance, in barleycorns
    const eu = 1.5 * L + 2 + allowShift * 1.5;
    const usM = uk + usUk;
    return { EU: fmt(half(eu)), UK: fmt(half(uk)), US_mens: fmt(half(usM)), US_womens: fmt(half(usM + 1.5)),
      US_womens_brannock: fmt(half(usM + 1)),
      exact: { EU: pyRound(eu, 2), UK: pyRound(uk, 2), US_mens: pyRound(usM, 2) } };
  };
  /** @type {Record<string, any>} */
  const out = {
    foot_length_cm: pyRound(L, 1),
    mondopoint_mm: Math.ceil(L * 10 / 5) * 5,
    JP_cm: fmt(Math.ceil(L * 2 - 1e-9) / 2),
    standard: system(0.0, 1.0),
    athletic_brands: system(0.37, 0.5),        // fits adidas' published anchors (UK = 3 x L_in - 22.56)
    notes: [
      "Standard = ISO/TS 19407 / Brannock: what a fitting-stool device would read.",
      "Athletic brands (adidas-style charts) allow about 5 mm more toe room, so they suggest " +
        "about half a size up from the standard column. Always prefer the brand's own cm/Mondopoint column.",
      "US women's is men's + 1.5 on most retail charts, + 1 on the Brannock scale.",
      "Between sizes, go up. Size to the longer foot.",
    ],
  };
  if (footWidthCm) {
    const mensSize = 3 * Lin - 22;
    const steps = (footWidthCm / IN - 1.625 - mensSize / 8) / (3 / 16);
    const i = Math.min(Math.max(rint(steps), 0), WIDTH_LETTERS.length - 1);
    const letter = WIDTH_LETTERS[i];
    const word = (r) => (r === 0 ? "standard" : r === -1 ? "narrow" : r < -1 ? "extra narrow" : r === 1 || r === 2 ? "wide" : "extra wide");
    out.width = {
      foot_width_cm: pyRound(footWidthCm, 1), US_letter: letter,
      mens: `${letter} (${word(i - 6)}; D is men's standard)`,
      womens: `${letter} (${word(i - 4)}; B is women's standard)`,
      note: "Brannock width formula. UK/EU width letters differ by maker (UK F/G is usually standard).",
    };
    if (cut === "mens") delete out.width.womens;
    else if (cut === "womens") delete out.width.mens;
  }
  return out;
}

/** @param {number} underbustCm @param {number} bustCm */
export function bra(underbustCm, bustCm) {
  const diff = bustCm - underbustCm;
  const euBand = pyInt(rint(underbustCm / 5) * 5);
  const euI = Math.floor((diff - 10) / 2);
  const euCup = euI < 0 ? "smaller than AA" : EU_CUPS[Math.min(euI, EU_CUPS.length - 1)];
  const ubIn = underbustCm / IN;
  const band = pyInt(rint(ubIn / 2) * 2);
  const cupI = Math.max(pyInt(rint(bustCm / IN - band)), 0);
  const pick = (arr) => arr[Math.min(cupI, arr.length - 1)];
  const legacyBand = band + 4;
  const legacyI = Math.max(pyInt(rint(bustCm / IN - legacyBand)), 0);
  const last = UK_CUPS.length - 1;
  return {
    underbust_cm: pyRound(underbustCm, 1), bust_cm: pyRound(bustCm, 1), difference_cm: pyRound(diff, 1),
    EU: `${euBand}${euCup}`, FR_ES: `${euBand + 15}${euCup}`,
    UK: `${band}${pick(UK_CUPS)}`, US: `${band}${pick(US_CUPS)}`,
    US_legacy_plus4: `${legacyBand}${US_CUPS[Math.min(legacyI, US_CUPS.length - 1)]}`,
    // Clamped at the last cup letter. The Python version raises an error for
    // differences this large (about 45 cm and over); here it stays at the top letter.
    sister_sizes_UK: [`${band - 2}${UK_CUPS[Math.min(cupI + 1, last)]}`, `${band + 2}${UK_CUPS[Math.min(Math.max(cupI - 1, 0), last)]}`],
    notes: [
      "A tape-measure bra size is a starting point only: breast shape matters as much as volume.",
      "UK/US use the modern method (band = underbust in inches, to the nearest even number). " +
        "Some US brands still add 4 inches to the band: that result is listed as US_legacy_plus4.",
      "UK and US cup letters agree up to DD, then diverge (UK E = US DDD/F).",
      "If a band is unavailable, a sister size keeps the cup volume: band down + cup up, or band up + cup down.",
    ],
  };
}

/** @param {number} headCm */
export function hat(headCm) {
  const us = headCm / IN / Math.PI;
  const us8 = rint(us * 8) / 8;
  const alpha = headCm < 54.5 ? "XS" : headCm < 56.5 ? "S" : headCm < 58.5 ? "M" : headCm < 60.5 ? "L" : headCm < 62.5 ? "XL" : "XXL";
  return { head_cm: pyRound(headCm, 1), EU_cm: rint(headCm), US: frac8(us8), UK: frac8(us8 - 0.125), alpha,
    notes: ["Alpha bands: S 55-56, M 57-58, L 59-60, XL 61-62 cm. Between sizes, go up; a hat can be padded but not stretched much."] };
}

/** @param {number} handCm @param {string} [cut] */
export function glove(handCm, cut = "any") {
  const inches = handCm / IN;
  const men = inches < 7 ? "XS" : inches < 8 ? "S" : inches < 9 ? "M" : inches < 9.75 ? "L" : inches < 10.75 ? "XL" : "XXL";
  const women = inches < 6.25 ? "XS" : inches < 7 ? "S" : inches < 7.75 ? "M" : inches < 8.5 ? "L" : "XL";
  /** @type {Record<string, any>} */
  const out = { hand_cm: pyRound(handCm, 1), numeric: fmt(half(inches)), mens_alpha: men, womens_alpha: women,
    notes: ["Numeric glove size = hand circumference in inches at the knuckles (same number in EN sizes).",
      "Alpha bands vary by about half a size between brands; sport gloves run larger than dress gloves."] };
  if (cut === "mens") delete out.womens_alpha;
  else if (cut === "womens") delete out.mens_alpha;
  return out;
}

/** @param {number} fingerCm */
export function ring(fingerCm) {
  const c = fingerCm * 10;
  const us = (c - 36.5) / 2.55;
  const idx = (c - 36.25) / 1.25;              // A = 1
  let whole = Math.floor(idx + 0.25);
  const isHalf = idx - whole >= 0.25 && idx - whole < 0.75;
  whole = Math.min(Math.max(whole, 1), 26);
  const uk = String.fromCharCode(65 + whole - 1) + (isHalf ? " 1/2" : "");
  return { circumference_mm: pyRound(c, 1), diameter_mm: pyRound(c / Math.PI, 2), US: fmt(rint(us * 4) / 4), UK: uk,
    EU_ISO: rint(c), CH_IT_ES: rint(c - 40),
    notes: ["Wide bands (6 mm+) need about half a US size more.",
      "Fingers swell through the day and in heat: measure in the evening, and confirm it passes the knuckle."] };
}

/** @param {number} waistTrouserCm */
export function belt(waistTrouserCm) {
  const inches = waistTrouserCm / IN;
  return { waist_where_worn_cm: pyRound(waistTrouserCm, 1), length_to_middle_hole_cm: pyRound(waistTrouserCm + 5, 0),
    US_UK_in: rint((inches + 2) / 2) * 2, EU_cm: rint((waistTrouserCm + 5) / 5) * 5,
    notes: ["Belt size = distance from buckle fold to the middle hole: the body at belt level plus about 5 cm " +
      "for the trousers underneath. This is usually 'trouser label size + 2 inches'."] };
}

/** @param {number} footLengthCm */
export function socks(footLengthCm) {
  const eu = 1.5 * footLengthCm + 2;
  const band = eu < 38.5 ? "35-38" : eu < 42.5 ? "39-42" : eu < 46.5 ? "43-46" : "47-50";
  return { EU_band: band, US_sock_size: fmt(half(footLengthCm / IN)), notes: ["US sock size is roughly foot length in inches."] };
}

/** @param {number} chestCm @param {number|null} [waistTrouserCm] @param {number|null} [heightCm] */
export function suit(chestCm, waistTrouserCm = null, heightCm = null) {
  const us = rint(chestCm / IN);
  const eu = rint(chestCm / 2 / 2) * 2;
  /** @type {Record<string, any>} */
  const out = { US_UK_jacket: String(us) + (!heightCm ? "" : jacketLengthLetter(heightCm)[0]), EU_jacket: String(eu),
    notes: ["Jacket number = chest in inches (US/UK) or chest cm / 2 (EU). Odd US sizes are rarely stocked: " +
      "try the even size either side and judge by the shoulders."] };
  if (heightCm) {
    out.length = jacketLengthLetter(heightCm);
    out.notes.push("Length letter by height is a first guess; long arms or torso can move it by one.");
  }
  if (waistTrouserCm) {
    const dropIn = chestCm / IN - waistTrouserCm / IN;
    out.drop_in = pyRound(dropIn, 1);
    out.paired_trouser_waist_in = us - 6;
    out.actual_trouser_waist_in = pyRound(waistTrouserCm / IN, 1);
    if (Math.abs(dropIn - 6) > 2) {
      out.notes.push(`Nested suits pair a ${us} jacket with a ${us - 6} waist (drop 6). This body's drop is ` +
        `${fmtFixed(dropIn, 1)} in, so the trousers would be ${dropIn > 6 ? "too big" : "too small"}: buy separates.`);
    }
  }
  return out;
}

/** @param {number} heightCm @param {string} cut */
export function heightCategory(heightCm, cut) {
  if (cut === "womens") {
    const cat = heightCm < 160 ? "petite" : heightCm >= 173 ? "tall" : "regular";
    return { category: cat, note: "Women's ranges are usually cut for about 165-168 cm. Petite is under ~160 cm, tall from ~173 cm." };
  }
  if (cut === "mens") {
    const cat = heightCm < 173 ? "short" : heightCm >= 183 ? "tall / long" : "regular";
    return { category: cat, note: "Men's regular lengths assume about 173-183 cm." };
  }
  return null;
}
