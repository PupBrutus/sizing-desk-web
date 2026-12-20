// @ts-check
// Small DOM helpers. Plain DOM, no framework; all text goes through text nodes, never innerHTML.

export const $ = (sel, root = document) => root.querySelector(sel);
export const fill = (el, ...kids) =>
  el.replaceChildren(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));

const SVG_NS = "http://www.w3.org/2000/svg";

function build(el, attrs, kids) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.setAttribute("class", v);
    else if (k === "style") el.style.cssText = v;          // set through the style object: allowed by the page's CSP
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

/** Create an HTML element: h("button", { class: "ghost", onclick: fn }, "Label"). */
export const h = (tag, attrs, ...kids) => build(document.createElement(tag), attrs, kids);
/** Create an SVG element. */
export const s = (tag, attrs, ...kids) => build(document.createElementNS(SVG_NS, tag), attrs, kids);

let toastTimer;
export function toast(msg, err = false) {
  const t = $("#toast");
  t.textContent = msg.length > 220 ? msg.slice(0, 220) + "…" : msg;
  t.className = "show" + (err ? " err" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = ""), err ? 6000 : 2200);
}

/** Wrap a handler so any error it throws is shown instead of lost. */
export const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message, true); } };

/** Save text as a file through the browser's download mechanism. Nothing is uploaded. */
export function download(filename, text, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  const ta = h("textarea", { style: "position:fixed;opacity:0" }, text);     // fallback for plain http://localhost
  document.body.append(ta);
  ta.select();
  const ok = document.execCommand("copy");
  ta.remove();
  if (!ok) throw new Error("Could not copy. Select the text and copy it by hand.");
}
