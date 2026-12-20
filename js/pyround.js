// @ts-check
// Python-compatible rounding and number formatting.
//
// The server version is written in Python, whose round() sends exact halves to the
// nearest EVEN digit (round(2.5) == 2), while JavaScript's Math.round and toFixed
// send them up. These helpers reproduce Python exactly, so both versions of the app
// give the same sizes. They work on the exact decimal expansion of the number.

/**
 * Digits of |x| rounded half-to-even at n decimals, as [integerDigits, fractionDigits].
 * @param {number} x @param {number} n
 * @returns {[string, string]}
 */
function roundedDigits(x, n) {
  const s = Math.abs(x).toFixed(100);              // exact: a double has a finite decimal expansion
  const dot = s.indexOf(".");
  const ip = s.slice(0, dot), fp = s.slice(dot + 1);
  const kept = ip + fp.slice(0, n), rest = fp.slice(n);
  let up;
  if (rest[0] > "5") up = true;
  else if (rest[0] < "5") up = false;
  else if (/[1-9]/.test(rest.slice(1))) up = true;
  else up = (kept.charCodeAt(kept.length - 1) - 48) % 2 === 1;     // exact half: go to the even digit
  let digits = kept;
  if (up) digits = (BigInt(kept) + 1n).toString().padStart(kept.length, "0");
  const cut = digits.length - n;
  return [digits.slice(0, cut), digits.slice(cut)];
}

/** Python's round(x, n). @param {number} x @param {number} [n] @returns {number} */
export function pyRound(x, n = 0) {
  if (!Number.isFinite(x) || Math.abs(x) >= 1e21) return x;
  const [ip, fp] = roundedDigits(x, n);
  const v = Number(ip + (n ? "." + fp : ""));
  return x < 0 || Object.is(x, -0) ? -v : v;
}

/** Python's f"{x:.nf}" (and f"{x:+.nf}" with plus = true). @param {number} x @param {number} n @param {boolean} [plus] */
export function fmtFixed(x, n, plus = false) {
  const [ip, fp] = roundedDigits(x, n);
  const sign = x < 0 || Object.is(x, -0) ? "-" : plus ? "+" : "";
  return sign + ip + (n ? "." + fp : "");
}

/** Python's f"{x:g}": six significant digits, trailing zeros removed. @param {number} x */
export function fmtG(x) {
  if (x === 0) return Object.is(x, -0) ? "-0" : "0";
  const exp = Number(x.toExponential(5).split("e")[1]);
  if (exp < -4 || exp >= 6) {
    const [m, e] = x.toExponential(5).split("e");
    const mant = m.includes(".") ? m.replace(/0+$/, "").replace(/\.$/, "") : m;
    const en = Number(e);
    return `${mant}e${en < 0 ? "-" : "+"}${String(Math.abs(en)).padStart(2, "0")}`;
  }
  const s = fmtFixed(x, Math.max(0, 5 - exp));
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

/** Python's str() of a float: whole numbers keep ".0" (4.0, not 4). @param {number} x */
export function pyFloat(x) {
  if (Number.isInteger(x) && Math.abs(x) < 1e16) return (Object.is(x, -0) ? "-0" : String(x)) + ".0";
  return String(x);
}

/** Python's repr of a list of strings: ['a', 'b']. @param {readonly string[]} a */
export const pyList = (a) => "[" + a.map((s) => `'${s}'`).join(", ") + "]";
/** Python's repr of a tuple of strings: ('a', 'b'). @param {readonly string[]} a */
export const pyTuple = (a) => "(" + a.map((s) => `'${s}'`).join(", ") + (a.length === 1 ? "," : "") + ")";

/** Python's int(): cut towards zero. */
export const pyInt = Math.trunc;
