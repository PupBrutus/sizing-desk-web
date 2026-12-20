// @ts-check
// Sizing Desk, browser variant. Plain DOM, no build step.
// The screens are the Docker version's (sizing/static/app.js); api() is answered locally.
import { $, fill, h, toast, guard, copyText } from "./dom.js";
import { S, units, u, show, range, parseNum, title, opt, mLabel } from "./state.js";
import { api, store, svc, persistent } from "./api.js";
import { buildAiText } from "./ai.js";
import { dataView } from "./data.js";
import { guideView } from "./guide.js";

// ---- remembering where you were -------------------------------------------
function rememberUi() {
  store.doc.ui = { personId: S.person ? S.person.id : null, tab: S.tab };
  store.commit();
}
let draftTimer;
const saveDraftsSoon = () => { clearTimeout(draftTimer); draftTimer = setTimeout(() => store.commit(), 300); };
window.addEventListener("pagehide", () => { clearTimeout(draftTimer); try { store.commit(); } catch { /* nothing to do while closing */ } });

// ---- routes: #/person, #/charts, #/data, #/guide, #/guide/<measurement> ----
function applyRoute() {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const view = ["charts", "data", "guide"].includes(parts[0]) ? parts[0] : "person";
  S.view = view;
  S.guideKey = view === "guide" && parts[1] ? decodeURIComponent(parts[1]) : null;
  renderPeople(); render();
  window.scrollTo(0, 0);
}
const go = (hash) => { if (location.hash === hash) applyRoute(); else location.hash = hash; };
window.addEventListener("hashchange", applyRoute);

// ---- sidebar -------------------------------------------------------------
function renderPeople() {
  const nav = $("#people");
  fill(nav, ...S.people.map((p) =>
    h("button", { type: "button", "aria-current": S.view === "person" && S.person && S.person.id === p.id ? "true" : null,
      onclick: guard(() => openPerson(p.id)) },
      h("span", {}, p.name),
      h("span", { class: "count" }, p.core_missing.length ? `${p.measured} taken` : "core ✓"))));
  for (const a of document.querySelectorAll("#side-nav a")) {
    a.toggleAttribute("aria-current", a.getAttribute("href") === `#/${S.view}`);
  }
  const last = store.doc.last_exported_at;
  $("#backup").textContent = !S.people.length ? "" : last ? `Last exported ${last.slice(0, 10)}.` : "Not exported yet. Export a copy to keep it safe.";
}

async function loadPeople() { S.people = await api("/people"); renderPeople(); }
async function openPerson(id, tab) {
  S.person = await api(`/people/${id}`);
  if (tab) S.tab = tab;
  rememberUi();
  if (S.view !== "person") go("#/person"); else { renderPeople(); render(); }
}
async function refreshPerson() { S.person = await api(`/people/${S.person.id}`); await loadPeople(); }

// ---- main ----------------------------------------------------------------
function render() {
  const main = $("#main");
  const banners = [];
  if (store.loadError) banners.push(h("div", { class: "banner" }, store.loadError));
  if (!persistent) banners.push(h("div", { class: "banner" },
    "This browser is not letting the page store data (private window?). Anything you enter is lost when the tab closes: export it before you leave."));
  const ctx = { openPerson, refreshPerson, loadPeople, render, go };
  if (S.view === "charts") return fill(main, banners, ...chartsView());
  if (S.view === "data") return fill(main, banners, ...dataView(ctx));
  if (S.view === "guide") return fill(main, banners, ...guideView(ctx));
  if (!S.person) {
    return fill(main, banners, h("div", { class: "empty" },
      h("h2", {}, S.people.length ? "Choose a person" : "Add your first person"),
      h("p", {}, "Take their body measurements once, unclothed, and this works out sizes across US, UK, EU and Japanese " +
        "labels, tells you what finished garment measurements to look for, and checks a specific garment against them."),
      h("p", {}, "Everything you enter stays in this browser. Nothing is sent anywhere."),
      h("p", {}, h("a", { href: "#/guide" }, "How to take the measurements"), " · ", h("a", { href: "#/data" }, "Import a file"))));
  }
  const p = S.person;
  const tabs = [["measure", "Measurements"], ["sizes", "Sizes"], ["garment", "Check a garment"], ["fits", "What fits"], ["settings", "Preferences"]];
  const body = h("div", { id: "tab" });
  fill(main, banners,
    h("div", { class: "head" }, h("h2", {}, p.name),
      h("span", { class: "muted" }, `${title(p.cut === "any" ? "any range" : p.cut)} · ${p.fit} fit · ${p.system} sizes`),
      h("button", { type: "button", class: "ghost push", onclick: () => aiDialog(p) }, "Copy for AI")),
    h("div", { class: "tabs", role: "tablist" }, tabs.map(([k, label]) =>
      h("button", { role: "tab", "aria-selected": String(S.tab === k), onclick: () => { S.tab = k; rememberUi(); render(); } }, label))),
    body);
  ({ measure: measureTab, sizes: sizesTab, garment: garmentTab, fits: fitsTab, settings: settingsTab })[S.tab](body);
}

// ---- measurements --------------------------------------------------------
function measureTab(root) {
  const p = S.person, g = S.ref.guide, dirty = new Map();
  // values typed but not saved are kept in the browser too, so a reload does not lose them
  const drafts = store.doc.drafts[p.id] || {};
  const keepDrafts = () => {
    if (Object.keys(drafts).length) store.doc.drafts[p.id] = drafts; else delete store.doc.drafts[p.id];
    saveDraftsSoon();
  };
  const saveBtn = h("button", { type: "submit", disabled: true }, "Save measurements");
  const status = h("span", { class: "muted small" });
  const coreLeft = p.missing_core.length;
  const unitSel = h("select", { "aria-label": "Units", onchange: guard(async (e) => {
    if (dirty.size && !confirm("Switch units and discard unsaved entries?")) { e.target.value = units(); return; }
    delete store.doc.drafts[p.id];
    await api(`/people/${p.id}`, "PATCH", { units: e.target.value }); await refreshPerson(); render();
  }) }, opt(["cm", "in"], units(), (k) => (k === "cm" ? "Centimetres" : "Inches")));

  const form = h("form", { autocomplete: "off", onsubmit: guard(async (e) => {
    e.preventDefault();
    const values = {};
    for (const [k, v] of dirty) { if (Number.isNaN(v)) throw new Error(`${mLabel(k)}: not a number`); values[k] = v; }
    const res = await api(`/people/${p.id}/measurements`, "PUT", { values, unit: units() });
    delete store.doc.drafts[p.id]; store.commit();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    await refreshPerson(); render();
    toast(res.warnings.length ? res.warnings.join(" ") : "Saved", res.warnings.length > 0);
  }) });

  const restored = h("div", {});
  form.append(h("div", { class: "panel" },
    h("div", { class: "row" },
      h("label", {}, "Units", unitSel),
      h("p", { class: "muted small", style: "flex:1;min-width:240px;margin:0" },
        coreLeft ? `${coreLeft} core measurement${coreLeft > 1 ? "s" : ""} still to take. Click a field to see how to measure it.`
                 : "All core measurements taken. The rest sharpen specific garments.")),
    h("details", {}, h("summary", {}, "Before you measure"),
      h("ul", { class: "notes" }, g.principles.map((t) => h("li", {}, t))),
      h("p", { class: "small" }, h("a", { href: "#/guide" }, "Open the measuring guide")))), restored);

  for (const grp of g.groups) {
    const ms = g.measurements.filter((m) => m.group === grp.key);
    if (!ms.length) continue;
    form.append(h("h3", {}, grp.label), h("div", { class: "grid" }, ms.map((m) => {
      const cur = p.measurements[m.key], est = p.estimated[m.key];
      const unit = m.unit === "kg" ? "kg" : units();
      const start = cur ? show(cur.value, m.unit) : "";
      const draft = drafts[m.key] !== undefined && drafts[m.key] !== start ? drafts[m.key] : null;
      const input = h("input", { id: "m_" + m.key, inputmode: "decimal", value: draft !== null ? draft : start,
        class: draft !== null ? "changed" : null,
        placeholder: est ? `≈ ${show(est.value)} est.` : unit, "aria-describedby": "how_" + m.key,
        oninput: (e) => {
          const raw = e.target.value.trim();
          if (raw === start) { dirty.delete(m.key); delete drafts[m.key]; e.target.classList.remove("changed"); }
          else { dirty.set(m.key, raw === "" ? null : parseNum(raw)); drafts[m.key] = raw; e.target.classList.add("changed"); }
          keepDrafts();
          saveBtn.disabled = !dirty.size;
          status.textContent = dirty.size ? `${dirty.size} unsaved` : "";
        } });
      if (draft !== null) dirty.set(m.key, draft === "" ? null : parseNum(draft));
      return h("div", { class: "field" },
        h("label", { for: "m_" + m.key }, m.label, m.priority === 1 ? h("span", { class: "core" }, "core") : null),
        input,
        h("div", { class: "how", id: "how_" + m.key }, m.how, m.tip ? [" ", h("b", {}, m.tip)] : null,
          est && !cur ? ` Currently estimated from ${est.from}.` : null,
          h("div", {}, h("a", { href: `#/guide/${m.key}` }, "Show me how"), cur ? ` · Last taken ${cur.measured_at.slice(0, 10)}.` : null)));
    })));
  }
  if (dirty.size) {
    saveBtn.disabled = false;
    status.textContent = `${dirty.size} unsaved`;
    restored.append(h("div", { class: "banner info" }, `${dirty.size} unsaved entr${dirty.size === 1 ? "y was" : "ies were"} kept from last time. `,
      h("button", { type: "button", class: "link", onclick: () => { delete store.doc.drafts[p.id]; store.commit(); render(); } }, "Discard them")));
  }
  form.append(h("div", { class: "savebar" }, saveBtn, status,
    h("span", { class: "muted small" }, "Clear a field and save to remove it. Fractions like 34 1/2 are fine.")));
  root.append(form);

  if (p.insights.length) {
    root.append(h("h3", {}, "Proportions"), h("div", { class: "panel" }, h("table", {},
      h("tbody", {}, p.insights.map((i) => h("tr", {},
        h("td", {}, i.label),
        h("td", { class: "num" }, i.value_cm !== undefined ? `${show(i.value_cm)} ${u()}` : i.value),
        h("td", { class: "muted small" }, i.note)))))));
  }
}

// ---- sizes ---------------------------------------------------------------
function sizesTab(root) {
  const p = S.person, f = { garment: "", system: "", fit: "", cut: "" };
  const out = h("div", {});
  const sel = (key, label, options) => h("label", {}, label,
    h("select", { onchange: (e) => { f[key] = e.target.value; load(); } }, options));
  root.append(h("div", { class: "panel row" },
    sel("garment", "Garment", [h("option", { value: "" }, "Everything"), ...opt(S.ref.garment_types)]),
    sel("system", "Label system", [h("option", { value: "" }, "All"), ...opt(S.ref.systems)]),
    sel("cut", "Range", [h("option", { value: "" }, `Their usual (${title(p.cut)})`), ...opt(S.ref.cuts, null, title)]),
    sel("fit", "Fit", [h("option", { value: "" }, `Their usual (${p.fit})`), ...opt(S.ref.fits)])), out);

  const load = guard(async () => {
    const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    const r = await api(`/people/${p.id}/sizes?${q}`);
    const kids = [];
    if (r.known_fits.length) kids.push(h("div", { class: "banner info" },
      "Known fits: ", r.known_fits.slice(0, 4).map((n) => `${n.brand} ${n.item} ${n.size_label} (${title(n.verdict)})`.replace(/\s+/g, " ")).join(" · ")));
    const done = r.charts.filter((c) => c.size), blocked = r.charts.filter((c) => !c.size);
    if (done.length) {
      kids.push(h("div", { class: "panel scroll" }, h("table", {},
        h("thead", {}, h("tr", {}, h("th", {}, "Chart"), h("th", {}, "Size"), h("th", {}, "Confidence"), h("th", {}, "Why"))),
        h("tbody", {}, done.map(chartRow)))));
    } else kids.push(h("p", { class: "muted" }, "No chart could be sized yet. Take the core measurements first."));
    if (blocked.length) kids.push(h("details", {}, h("summary", {}, `${blocked.length} chart(s) need more measurements`),
      h("ul", { class: "notes" }, blocked.map((c) => h("li", {}, `${c.title}: `,
        [...new Set(c.axes.flatMap((a) => a.needs || []))].map(mLabel).join(", "))))));
    if (r.other_sizes) kids.push(h("h3", {}, "Shoes and accessories"), otherCards(r.other_sizes));
    kids.push(h("p", { class: "muted small", style: "margin-top:16px" }, r.caveat));
    fill(out, ...kids);
  });
  load();
}

function chartRow(c) {
  const lines = [];
  for (const a of c.axes) {
    if (a.status !== "ok") continue;
    const dims = Object.entries(a.detail || {}).filter(([, d]) => d.verdict);
    lines.push(h("div", {}, c.axes.length > 1 ? h("b", {}, `${title(a.axis)} ${a.recommended}: `) : null, a.reason,
      a.alternatives && a.alternatives.length ? ` Also try ${a.alternatives.join(" or ")}.` : null));
    lines.push(h("details", {}, h("summary", {}, "Detail"),
      h("table", {}, h("tbody", {}, dims.map(([name, d]) => h("tr", {},
        h("td", {}, title(name)),
        h("td", { class: "num" }, d.body_cm !== undefined ? `body ${show(d.body_cm)}` : ""),
        h("td", { class: "num" }, d.size_range_cm ? `size ${range(d.size_range_cm)}` : d.garment_cm !== undefined ? `garment ${show(d.garment_cm)}` : ""),
        h("td", {}, d.ease_cm !== undefined ? `${d.ease_cm > 0 ? "+" : ""}${show(d.ease_cm)} ${u()} ease · ${d.verdict}` : verdictText(d)))))),
      a.notes.length || (a.advice || []).length ? h("ul", { class: "notes" }, [...a.notes, ...(a.advice || [])].map((n) => h("li", {}, n))) : null,
      c.chart_notes ? h("p", { class: "muted small" }, c.chart_notes) : null));
  }
  return h("tr", {},
    h("td", {}, c.title, c.brand ? h("div", { class: "pill" }, c.brand) : null,
      h("div", { class: "muted small" }, `${c.system} · ${title(c.cut)}${c.basis === "garment" ? " · garment measurements" : ""}`)),
    h("td", { class: "size" }, c.size),
    h("td", {}, c.confidence ? h("span", { class: "pill " + c.confidence }, c.confidence) : null),
    h("td", { class: "small" }, lines));
}
// engine verdicts are written in cm; restate them in the person's units
function verdictText(d) {
  if (d.delta_cm === undefined || units() === "cm" || d.delta_cm === 0) return d.verdict;
  return d.verdict.replace(/^[\d.]+ cm/, `${show(Math.abs(d.delta_cm))} in`);
}

function otherCards(o) {
  const card = (name, rows, notes) => h("div", { class: "card" }, h("h4", {}, name),
    h("dl", {}, rows.filter((r) => r[1] !== undefined && r[1] !== null).flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)])),
    notes && notes.length ? h("details", {}, h("summary", {}, "Notes"), h("ul", { class: "notes" }, notes.map((n) => h("li", {}, n)))) : null);
  const c = [];
  if (o.shoes) {
    const sh = o.shoes, a = sh.standard, b = sh.athletic_brands, both = (x, y) => (x === y ? x : `${x} (sport ${y})`);
    c.push(card("Shoes", [["EU", both(a.EU, b.EU)], ["UK", both(a.UK, b.UK)], ["US men's", both(a.US_mens, b.US_mens)],
      ["US women's", both(a.US_womens, b.US_womens)], ["Japan / cm", sh.JP_cm], ["Mondopoint", sh.mondopoint_mm + " mm"],
      ["Width", sh.width ? (sh.width.mens || sh.width.womens) : null]], sh.notes));
  }
  if (o.bra) c.push(card("Bra", [["EU", o.bra.EU], ["UK", o.bra.UK], ["US", o.bra.US], ["FR / ES", o.bra.FR_ES],
    ["Sister sizes (UK)", o.bra.sister_sizes_UK.join(", ")]], o.bra.notes));
  if (o.suit) c.push(card("Suit jacket", [["US / UK", o.suit.US_UK_jacket], ["EU", o.suit.EU_jacket], ["Length", o.suit.length],
    ["Chest − waist", o.suit.drop_in !== undefined ? o.suit.drop_in + " in" : null]], o.suit.notes));
  if (o.belt) c.push(card("Belt", [["US / UK", o.belt.US_UK_in + " in"], ["EU", o.belt.EU_cm + " cm"]],
    [...o.belt.notes, ...(o.belt.estimated_from ? ["Based on an estimated trouser waist."] : [])]));
  if (o.hat) c.push(card("Hat", [["EU", o.hat.EU_cm + " cm"], ["US", o.hat.US], ["UK", o.hat.UK], ["Letter", o.hat.alpha]], o.hat.notes));
  if (o.gloves) c.push(card("Gloves", [["Numeric", o.gloves.numeric], ["Men's", o.gloves.mens_alpha], ["Women's", o.gloves.womens_alpha]], o.gloves.notes));
  if (o.ring) c.push(card("Ring", [["US", o.ring.US], ["UK", o.ring.UK], ["EU", o.ring.EU_ISO], ["Diameter", o.ring.diameter_mm + " mm"]], o.ring.notes));
  if (o.socks) c.push(card("Socks", [["EU band", o.socks.EU_band], ["US", o.socks.US_sock_size]], o.socks.notes));
  if (o.height_category) c.push(card("Height range", [["Category", o.height_category.category]], [o.height_category.note]));
  return h("div", { class: "cards" }, c);
}

// ---- garment -------------------------------------------------------------
const LENGTH_DIMS = { shirt: ["shoulder", "sleeve", "sleeve_cb", "collar", "cuff"], jacket: ["shoulder", "sleeve"],
  coat: ["shoulder", "sleeve"], tshirt: ["shoulder"], sweater: ["shoulder", "sleeve"],
  trousers: ["rise", "inseam"], jeans: ["rise", "inseam"], dress: [], skirt: [] };
const DIM_LABEL = { chest: "Chest / bust", waist: "Waist", hip: "Hip / seat", bicep: "Upper arm", thigh: "Thigh",
  shoulder: "Shoulder width", sleeve: "Sleeve (shoulder seam to cuff)", sleeve_cb: "Sleeve (centre back to cuff)",
  collar: "Collar", cuff: "Cuff", rise: "Front rise", inseam: "Inseam" };

function garmentTab(root) {
  const p = S.person;
  const st = { type: "shirt", fit: p.fit, stretch: "none", flat: true };
  const targets = h("div", {}), checkOut = h("div", {}), inputs = h("div", { class: "grid" });
  const dimsFor = () => [...S.ref.garment_types.find((g) => g.key === st.type).dims, ...(LENGTH_DIMS[st.type] || [])];
  const isCirc = (d) => ["chest", "waist", "hip", "bicep", "thigh"].includes(d);

  const loadTargets = guard(async () => {
    const q = new URLSearchParams({ garment_type: st.type, fit: st.fit, stretch: st.stretch });
    const r = await api(`/people/${p.id}/targets?${q}`);
    const rows = Object.entries(r.targets).map(([d, t]) => h("tr", {},
      h("td", {}, DIM_LABEL[d] || title(d), t.estimated ? h("span", { class: "pill medium", style: "margin-left:6px" }, "estimated body") : null),
      h("td", { class: "num" }, show(t.body_cm)),
      h("td", { class: "num" }, h("b", {}, range(t.garment_cm))),
      h("td", { class: "num" }, t.flat_cm ? range(t.flat_cm) : "–"),
      h("td", { class: "num" }, t.ease_cm ? `${show(t.ease_cm[0])} to ${show(t.ease_cm[1])}` : "–")));
    fill(targets,
      h("div", { class: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, ""), h("th", { class: "num" }, `Body (${u()})`),
        h("th", { class: "num" }, "Garment should be"), h("th", { class: "num" }, "Measured flat"), h("th", { class: "num" }, "Ease"))),
        h("tbody", {}, rows))),
      r.targets.inseam && r.targets.inseam.by_break_cm ? h("p", { class: "small muted", style: "margin-top:8px" }, "Inseam by break: ",
        Object.entries(r.targets.inseam.by_break_cm).map(([k, v]) => `${title(k)} ${range(v)}`).join(" · ")) : null,
      r.extra.length_letter ? h("p", { class: "small" }, `Jacket length: ${r.extra.length_letter}; back length about ${range(r.extra.approx_back_length_cm)} ${u()}.`) : null,
      r.missing.length ? h("div", { class: "banner" }, "Not shown, measurement missing: " + r.missing.join(", ")) : null,
      h("p", { class: "small muted" }, `Fit these first, in order: ${r.priority.map(title).join(" → ")}. Figures are ${r.provenance}.`));
  });

  const drawInputs = () => fill(inputs, ...dimsFor().map((d) => h("div", { class: "field" },
    h("label", { for: "g_" + d }, DIM_LABEL[d] || title(d)),
    h("input", { id: "g_" + d, name: d, inputmode: "decimal", placeholder: isCirc(d) && st.flat ? `flat, ${u()}` : u() }))));

  const pick = (key, label, options, after) => h("label", {}, label, h("select", { onchange: (e) => {
    st[key] = e.target.value; if (after) after(); loadTargets(); } }, options));

  root.append(
    h("div", { class: "panel" },
      h("div", { class: "row" },
        pick("type", "Garment", opt(S.ref.garment_types, st.type), () => { drawInputs(); fill(checkOut); }),
        pick("fit", "Wanted fit", opt(S.ref.fits, st.fit)),
        pick("stretch", "Fabric", opt(S.ref.stretch, st.stretch))),
      h("h3", {}, "What to look for"),
      h("p", { class: "muted small" }, "Finished garment measurements that give this fit on this body. Compare with the product page's measurement table."),
      targets),
    h("form", { class: "panel", autocomplete: "off", onsubmit: guard(async (e) => {
      e.preventDefault();
      const m = {};
      for (const el of inputs.querySelectorAll("input")) {
        const v = parseNum(el.value);
        if (Number.isNaN(v)) throw new Error(`${DIM_LABEL[el.name]}: not a number`);
        if (v !== null) m[el.name] = v;
      }
      const r = await api(`/people/${p.id}/check-garment`, "POST",
        { garment_type: st.type, measurements: m, unit: units(), flat: st.flat, stretch: st.stretch, fit: st.fit });
      fill(checkOut,
        h("p", {}, h("b", {}, "Overall: "), r.overall),
        h("div", { class: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, ""), h("th", { class: "num" }, "Garment"),
          h("th", { class: "num" }, "Body"), h("th", { class: "num" }, "Ease"), h("th", {}, "Result"))),
          h("tbody", {}, Object.entries(r.dimensions).map(([d, v]) => h("tr", {},
            h("td", {}, DIM_LABEL[d] || title(d)), h("td", { class: "num" }, show(v.garment_cm)),
            h("td", { class: "num" }, v.body_cm !== undefined ? show(v.body_cm) : "–"),
            h("td", { class: "num" }, v.ease_cm !== undefined ? `${v.ease_cm > 0 ? "+" : ""}${show(v.ease_cm)} (${v.ease_pct}%)` : "–"),
            h("td", {}, h("span", { class: "pill " + (v.fit === "too_tight" || v.fit === "too_big" ? "bad" : v.fit === r.wanted_fit || v.verdict === "good" || v.verdict === "fits" ? "ok" : "") },
              garmentVerdict(v)))))))),
        r.advice.length ? h("ul", { class: "notes" }, r.advice.map((a) => h("li", {}, a))) : null,
        r.missing.length ? h("div", { class: "banner" }, "Could not compare, measurement missing: " + r.missing.join(", ")) : null,
        r.notes.length ? h("ul", { class: "notes" }, r.notes.map((a) => h("li", {}, a))) : null);
    }) },
      h("h3", { style: "margin-top:0" }, "Check a specific garment"),
      h("p", { class: "muted small" }, "Type the finished measurements from a product page (or from a garment laid flat). Leave unknown ones blank."),
      h("label", { class: "small", style: "display:flex;gap:6px;align-items:center;margin-bottom:8px" },
        h("input", { type: "checkbox", checked: st.flat, onchange: (e) => { st.flat = e.target.checked; drawInputs(); } }),
        "Chest, waist, hip, arm and thigh are measured flat across the garment (pit-to-pit style)"),
      inputs, h("div", { style: "margin-top:12px" }, h("button", { type: "submit" }, "Check fit")), checkOut));
  drawInputs(); loadTargets();
}
function garmentVerdict(v) {
  if (units() === "cm" || v.vs_wanted_cm === undefined || v.ease_cm !== undefined) return v.verdict;
  return v.verdict.replace(/^[\d.]+ cm/, `${show(Math.abs(v.vs_wanted_cm))} in`);
}

// ---- known fits ----------------------------------------------------------
function fitsTab(root) {
  const p = S.person;
  const form = h("form", { class: "panel row", autocomplete: "off", onsubmit: guard(async (e) => {
    e.preventDefault();
    await api(`/people/${p.id}/fit-notes`, "POST", Object.fromEntries(new FormData(e.target)));
    await refreshPerson(); render(); toast("Saved");
  }) },
    h("label", {}, "Brand", h("input", { name: "brand", maxlength: 60 })),
    h("label", {}, "Item / line", h("input", { name: "item", maxlength: 80 })),
    h("label", {}, "Garment", h("select", { name: "garment" }, h("option", { value: "" }, "–"),
      ...opt(S.ref.garment_types), h("option", { value: "shoes" }, "Shoes"), h("option", { value: "other" }, "Other"))),
    h("label", {}, "Size on label", h("input", { name: "size_label", maxlength: 30, size: 8 })),
    h("label", {}, "How it fits", h("select", { name: "verdict" }, opt(S.ref.verdicts, "good", title))),
    h("label", { style: "flex:1;min-width:200px" }, "Notes", h("input", { name: "notes", maxlength: 300 })),
    h("button", { type: "submit" }, "Add"));
  root.append(
    h("p", { class: "muted" }, "What they actually wear, and how it fits. This is better evidence than any chart, and it is included in Copy for AI."),
    form,
    p.fit_notes.length ? h("div", { class: "panel scroll" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "Brand / item"), h("th", {}, "Garment"), h("th", {}, "Size"), h("th", {}, "Fit"), h("th", {}, "Notes"), h("th", {}, ""))),
      h("tbody", {}, p.fit_notes.map((n) => h("tr", {},
        h("td", {}, [n.brand, n.item].filter(Boolean).join(" · ")), h("td", {}, title(n.garment)), h("td", { class: "size" }, n.size_label),
        h("td", {}, h("span", { class: "pill " + (["perfect", "good"].includes(n.verdict) ? "ok" : "medium") }, title(n.verdict))),
        h("td", { class: "small" }, n.notes),
        h("td", {}, h("button", { type: "button", class: "ghost", "aria-label": "Delete note", onclick: guard(async () => {
          await api(`/fit-notes/${n.id}`, "DELETE"); await refreshPerson(); render(); }) }, "Remove"))))))) :
      h("p", { class: "muted" }, "Nothing recorded yet."));
}

// ---- preferences ---------------------------------------------------------
function settingsTab(root) {
  const p = S.person;
  root.append(h("form", { class: "panel stack", style: "max-width:520px", autocomplete: "off", onsubmit: guard(async (e) => {
    e.preventDefault();
    await api(`/people/${p.id}`, "PATCH", Object.fromEntries(new FormData(e.target)));
    await refreshPerson(); render(); toast("Saved");
  }) },
    h("label", {}, "Name", h("input", { name: "name", value: p.name, required: true, maxlength: 60 })),
    h("label", {}, "Usually buys from", h("select", { name: "cut" }, opt(S.ref.cuts, p.cut, (k) => ({ mens: "Men's ranges", womens: "Women's ranges", any: "Either / both" })[k]))),
    h("label", {}, "Preferred fit", h("select", { name: "fit" }, opt(S.ref.fits, p.fit))),
    h("label", {}, "Size labels they shop in", h("select", { name: "system" }, opt(S.ref.systems, p.system))),
    h("label", {}, "Trouser length", h("select", { name: "trouser_break" }, opt(S.ref.trouser_breaks, p.trouser_break, title))),
    h("label", {}, "Notes (style, colours, things to avoid)", h("textarea", { name: "notes", style: "font-family:inherit;min-height:90px" }, p.notes)),
    h("div", {}, h("button", { type: "submit" }, "Save preferences"))),
    h("div", { class: "panel", style: "max-width:520px" },
      h("p", { class: "small muted" }, "Deleting removes this person, their measurement history and fit notes from this browser. It cannot be undone."),
      h("button", { type: "button", class: "danger", onclick: guard(async () => {
        if (!confirm(`Delete ${p.name} and all their measurements?`)) return;
        await api(`/people/${p.id}`, "DELETE"); S.person = null; rememberUi(); await loadPeople(); render(); toast("Deleted");
      }) }, `Delete ${p.name}`)));
}

// ---- size charts ---------------------------------------------------------
function chartsView() {
  const list = h("div", {}), result = h("div", {});
  const ta = h("textarea", { "aria-label": "Chart JSON", placeholder: '{ "id": "brand_item", "title": "…", "garment": "shirt", "basis": "body", "unit": "cm", "axes": [ … ] }' });
  const who = h("select", { "aria-label": "Person" }, S.people.map((p) => h("option", { value: p.id, selected: S.person && S.person.id === p.id }, p.name)));
  const parse = () => { try { return JSON.parse(ta.value); } catch (e) { throw new Error("Not valid JSON: " + e.message); } };
  const load = guard(async () => {
    const charts = await api("/charts");
    fill(list, h("div", { class: "panel scroll" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "Chart"), h("th", {}, "Sizes"), h("th", {}, "Needs"), h("th", {}, ""))),
      h("tbody", {}, charts.map((c) => h("tr", {},
        h("td", {}, c.title, h("div", { class: "muted small" }, `${c.brand || "generic"} · ${c.system} · ${title(c.cut)} · ${c.basis} measurements`),
          c.source ? h("div", { class: "muted small" }, c.source) : null),
        h("td", { class: "small" }, c.axes.map((a) => h("div", {}, `${c.axes.length > 1 ? a.name + ": " : ""}${a.sizes[0]} … ${a.sizes[a.sizes.length - 1]}`))),
        h("td", { class: "small" }, [...new Set(c.axes.flatMap((a) => a.needs))].map(mLabel).join(", ")),
        h("td", {}, h("button", { type: "button", class: "ghost", onclick: guard(async () => {
          ta.value = JSON.stringify(await api(`/charts/${encodeURIComponent(c.id)}`), null, 1); ta.scrollIntoView({ behavior: "smooth" }); }) }, "View"),
          c.builtin ? null : [" ", h("button", { type: "button", class: "danger", onclick: guard(async () => {
            if (!confirm(`Delete chart "${c.title}"?`)) return; await api(`/charts/${encodeURIComponent(c.id)}`, "DELETE"); load(); }) }, "Delete")])))))));
  });
  load();
  return [
    h("div", { class: "head" }, h("h2", {}, "Size charts")),
    h("p", { class: "muted" }, "Built-in charts are published standards and typical retail tables. Add a brand's own chart to get an answer for that brand. " +
      "An AI chat can write one from a product page: use Copy for AI on a person and tick the chart format."),
    list,
    h("h3", {}, "Add or try a chart"),
    h("div", { class: "panel" }, ta,
      h("div", { class: "row", style: "margin-top:10px" },
        h("button", { type: "button", onclick: guard(async () => { await api("/charts", "POST", parse()); toast("Chart saved"); load(); }) }, "Save chart"),
        S.people.length ? [h("label", {}, "Try it on", who),
          h("button", { type: "button", class: "ghost", onclick: guard(async () => {
            const r = await api(`/people/${who.value}/evaluate-chart`, "POST", { chart: parse() });
            fill(result, h("div", { class: "panel scroll", style: "margin-top:12px" }, h("table", {}, h("tbody", {}, chartRow(r)))));
          }) }, "Evaluate without saving")] : null),
      result,
      h("details", {}, h("summary", {}, "Chart format"), h("pre", { class: "small", style: "white-space:pre-wrap" }, S.ref.chart_format))),
  ];
}

// ---- copy for AI ---------------------------------------------------------
function aiDialog(p) {
  const o = { name: true, garment: "", sizes: true, chartFormat: false };
  const ta = h("textarea", { readonly: true, "aria-label": "Text to copy", style: "min-height:280px" });
  const redraw = guard(() => { ta.value = buildAiText(svc, p.id, o); });
  const check = (key, label) => h("label", { class: "check" },
    h("input", { type: "checkbox", checked: o[key], onchange: (e) => { o[key] = e.target.checked; redraw(); } }), label);
  const dlg = h("dialog", { "aria-label": "Copy for AI", onclose: () => dlg.remove() },
    h("h3", { style: "margin-top:0" }, `Copy ${p.name}'s details for an AI chat`),
    h("p", { class: "muted small" }, "This site cannot connect to an AI by itself. This copies the measurements with instructions on how to use them, " +
      "to paste into any AI chat along with a product link or size table."),
    h("div", { class: "row" },
      h("label", {}, "Shopping for", h("select", { onchange: (e) => { o.garment = e.target.value; redraw(); } },
        h("option", { value: "" }, "Anything"), ...opt(S.ref.garment_types))),
      check("name", "Include their name"), check("sizes", "Include generic sizes"), check("chartFormat", "Ask for size charts as JSON")),
    ta,
    h("div", { class: "banner", style: "margin-top:10px" }, "This text contains personal body measurements. It goes wherever you paste it, " +
      "and that service's privacy terms apply."),
    h("div", { class: "row" },
      h("button", { type: "button", onclick: guard(async () => { await copyText(ta.value); toast("Copied"); }) }, "Copy"),
      h("button", { type: "button", class: "ghost", onclick: () => dlg.close() }, "Close")));
  document.body.append(dlg);
  redraw();
  dlg.showModal();
}

// ---- boot ----------------------------------------------------------------
$("#add-person").addEventListener("submit", guard(async (e) => {
  e.preventDefault();
  const input = e.target.elements.name;
  const p = await api("/people", "POST", { name: input.value.trim() });
  input.value = "";
  await loadPeople(); await openPerson(p.id, "settings");
  toast("Added. Set their preferences, then take measurements.");
}));

guard(async () => {
  S.ref = await api("/reference");
  await loadPeople();
  const ui = store.doc.ui || {};
  const last = S.people.find((p) => p.id === ui.personId) || (S.people.length === 1 ? S.people[0] : null);
  if (last) { S.person = await api(`/people/${last.id}`); if (ui.tab) S.tab = ui.tab; }
  applyRoute();
})();
