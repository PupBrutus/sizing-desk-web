// @ts-check
// What the page is showing, and unit helpers shared by the views.
import { h } from "./dom.js";

export const IN = 2.54;
/** ref: reference tables; people: sidebar list; person: the open person; tab: open tab; view: person | charts | data | guide */
export const S = { ref: null, people: [], person: null, tab: "measure", view: "person", guideKey: null };

export const units = () => (S.person && S.person.units) || "cm";
export const u = units;
/** stored cm -> text in the open person's units */
export function show(cm, unit = "cm") {
  if (cm === null || cm === undefined) return "";
  if (unit !== "cm") return String(+(+cm).toFixed(1));
  return units() === "in" ? String(+(cm / IN).toFixed(2)) : String(+(+cm).toFixed(1));
}
export function range(r) { return Array.isArray(r) ? `${show(r[0])} – ${show(r[1])}` : show(r); }
/** "34.5", "34 1/2", "34,5" -> number; null when empty; NaN when not a number */
export function parseNum(str) {
  str = String(str).trim().replace(",", ".");
  if (!str) return null;
  const m = str.match(/^(\d+(?:\.\d+)?)?\s*(?:(\d+)\s*\/\s*(\d+))?$/);
  if (!m || (m[1] === undefined && m[2] === undefined)) return NaN;
  return (m[1] ? parseFloat(m[1]) : 0) + (m[2] ? Number(m[2]) / Number(m[3]) : 0);
}
export const title = (str) => String(str).replace(/_/g, " ");
export const opt = (list, cur, lab = (x) => x) =>
  list.map((x) => { const k = x.key || x; return h("option", { value: k, selected: k === cur }, x.label || lab(k)); });
export const mLabel = (k) => (S.ref.guide.measurements.find((m) => m.key === k) || { label: k }).label;
