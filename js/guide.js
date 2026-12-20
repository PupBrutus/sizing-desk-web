// @ts-check
// The measuring guide: a start page, and one page per measurement.
import { h, toast, guard } from "./dom.js";
import { S, units, show, parseNum } from "./state.js";
import { api } from "./api.js";
import { diagramFor, DIAGRAM_KEYS } from "./diagrams.js";
import { PAGES, SOURCES, COMMON } from "../data/guide.js";

const NEEDS = [
  "A soft tailor's tape. A steel tape or a ruler cannot follow the body.",
  "A full-length mirror, to check the tape is level, or a helper. A helper is needed for the back and arm measurements.",
  "Underwear or close-fitting thin clothes only. Measuring over clothing adds 2 to 5 cm.",
  "A wall, a hard book and a pencil for height and inside leg; a sheet of paper for the feet; a hard chair for the rise.",
];

function entry(m, ctx) {
  const p = S.person;
  if (!p) return h("p", { class: "muted small" }, "Choose a person in the sidebar to record this measurement here.");
  const cur = p.measurements[m.key];
  const unit = m.unit === "kg" ? "kg" : units();
  const input = h("input", { id: "ge_" + m.key, inputmode: "decimal", value: cur ? show(cur.value, m.unit) : "", placeholder: unit, size: 8 });
  return h("form", { class: "row entry", autocomplete: "off", onsubmit: guard(async (e) => {
    e.preventDefault();
    const v = parseNum(input.value);
    if (Number.isNaN(v)) throw new Error("That is not a number.");
    const res = await api(`/people/${p.id}/measurements`, "PUT", { values: { [m.key]: v }, unit: units() });
    await ctx.refreshPerson(); ctx.render();
    toast(res.warnings.length ? res.warnings.join(" ") : v === null ? "Removed" : `Saved for ${p.name}`, res.warnings.length > 0);
  }) },
    h("label", { for: "ge_" + m.key }, `${p.name}'s ${m.label.toLowerCase()} (${unit})`, input),
    h("button", { type: "submit" }, "Save"),
    cur ? h("span", { class: "muted small" }, `Last taken ${cur.measured_at.slice(0, 10)}.`) : null);
}

function page(m, ctx, { solo = true } = {}) {
  const extra = PAGES[m.key] || {};
  const all = S.ref.guide.measurements;
  const i = all.indexOf(m);
  const fig = diagramFor(m.key);
  const group = S.ref.guide.groups.find((g) => g.key === m.group);
  const list = (items) => h("ul", { class: "steps" }, items.map((t) => h("li", {}, t)));
  return h("article", { class: "guide-page" },
    solo ? h("p", { class: "small" }, h("a", { href: "#/guide" }, "Measuring guide"), ` › ${group ? group.label : ""}`) : null,
    h("div", { class: "head" }, h(solo ? "h2" : "h3", {}, m.label),
      m.priority === 1 ? h("span", { class: "pill ok" }, "core") : m.priority === 3 ? h("span", { class: "pill" }, "specialist") : null),
    h("div", { class: "guide-cols" },
      h("div", { class: "figure" }, fig || h("p", { class: "muted small" }, "No diagram for this one.")),
      h("div", {},
        extra.steps ? [h("h4", {}, "How to take it"), h("ol", { class: "steps" }, extra.steps.map((t) => h("li", {}, t)))]
          : [h("h4", {}, "How to take it"), h("p", {}, m.how)],
        extra.landmarks ? [h("h4", {}, "Find these first"), list(extra.landmarks)] : null,
        m.tip || extra.mistakes ? [h("h4", {}, "Watch out"), list([...(m.tip ? [m.tip] : []), ...(extra.mistakes || [])])] : null,
        extra.differs ? [h("h4", {}, "Other definitions you may meet"), h("p", {}, extra.differs)] : null,
        extra.unsourced ? h("p", { class: "small banner info" }, "No official definition of this measurement was found in the references. " +
          "The method here follows common tailoring practice, with the landmarks taken from the references listed below.") : null,
        m.used_for.length ? h("p", { class: "small muted" }, `Used for: ${m.used_for.join(", ")}.`) : null,
        h("p", { class: "small muted" }, m.unit === "kg" ? `Usual adult range: ${m.lo}–${m.hi} kg.`
          : `Usual adult range: ${m.lo}–${m.hi} cm (${(m.lo / 2.54).toFixed(1)}–${(m.hi / 2.54).toFixed(1)} in). Outside it, check the unit.`),
        solo ? entry(m, ctx) : null,
        extra.sources ? h("p", { class: "small muted" }, "Based on: ",
          extra.sources.map((k, n) => [n ? "; " : "", SOURCES[k] ? h("a", { href: SOURCES[k].url, rel: "noopener noreferrer", target: "_blank" }, SOURCES[k].title) : k])) : null)),
    solo ? h("p", { class: "small pager" },
      i > 0 ? h("a", { href: `#/guide/${all[i - 1].key}` }, `‹ ${all[i - 1].label}`) : h("span", {}),
      i < all.length - 1 ? h("a", { href: `#/guide/${all[i + 1].key}` }, `${all[i + 1].label} ›`) : h("span", {})) : null);
}

export function guideView(ctx) {
  const g = S.ref.guide, p = S.person;
  if (S.guideKey === "all") {
    return [
      h("div", { class: "head" }, h("h2", {}, "Measuring guide, all measurements"),
        h("button", { type: "button", class: "ghost push noprint", onclick: () => window.print() }, "Print")),
      h("p", { class: "small noprint" }, h("a", { href: "#/guide" }, "Back to the guide")),
      h("ul", { class: "notes" }, g.principles.map((t) => h("li", {}, t))),
      ...g.measurements.map((m) => page(m, ctx, { solo: false })),
    ];
  }
  if (S.guideKey === "sources") {
    return [
      h("p", { class: "small" }, h("a", { href: "#/guide" }, "Measuring guide"), " › Sources"),
      h("div", { class: "head" }, h("h2", {}, "What the guide is based on")),
      h("p", {}, "The procedures in this guide are restated in our own words from the references below. The drawings are original; " +
        "no text, photo or figure from these documents is reproduced."),
      h("div", { class: "panel" }, h("ul", { class: "steps" }, Object.values(SOURCES).map((x) =>
        h("li", {}, h("a", { href: x.url, rel: "noopener noreferrer", target: "_blank" }, x.title))))),
      h("p", { class: "small muted" }, "These are body-survey and health-survey manuals, a summary of the European clothing standard, and maker and retailer " +
        "instructions. The international clothing standard ISO 8559-1 is a paid document and was not consulted. All of the official procedures assume " +
        "a trained second person does the measuring; none describes measuring yourself."),
      h("p", { class: "small muted" }, "Measurements with no official definition found: " +
        g.measurements.filter((x) => (PAGES[x.key] || {}).unsourced).map((x) => x.label).join("; ") + ". Their pages say so."),
    ];
  }
  if (S.guideKey === "figures") {
    return [
      h("p", { class: "small" }, h("a", { href: "#/guide" }, "Measuring guide"), " › All diagrams"),
      h("div", { class: "head" }, h("h2", {}, "All diagrams")),
      h("div", { class: "fig-grid" }, g.measurements.filter((x) => DIAGRAM_KEYS.includes(x.key)).map((x) =>
        h("a", { class: "card link-card", href: `#/guide/${x.key}` }, h("h4", {}, x.label), h("div", { class: "figure plain" }, diagramFor(x.key))))),
    ];
  }
  const m = S.guideKey && g.measurements.find((x) => x.key === S.guideKey);
  if (m) return [page(m, ctx)];
  return [
    h("div", { class: "head" }, h("h2", {}, "How to measure"),
      h("a", { class: "push small", href: "#/guide/all" }, "All on one page, for printing")),
    h("p", { class: "muted" }, "Each measurement is taken once, on the body, not on clothes. Start with the core set: it is enough for most sizes. " +
      (p ? `Values you save here go to ${p.name}.` : "Choose a person in the sidebar to record values as you go.")),
    h("div", { class: "panel" },
      h("h3", { style: "margin-top:0" }, "Before you start"),
      h("ul", { class: "notes" }, g.principles.map((t) => h("li", {}, t))),
      h("h3", {}, "How to stand and how to hold the tape"),
      h("ul", { class: "notes" }, COMMON.map((t) => h("li", {}, t))),
      h("h3", {}, "What you need"),
      h("ul", { class: "notes" }, NEEDS.map((t) => h("li", {}, t))),
      h("p", { class: "small", style: "margin:12px 0 0" }, h("a", { href: "#/guide/figures" }, "All diagrams"), " · ",
        h("a", { href: "#/guide/sources" }, "What this guide is based on"))),
    h("h3", {}, "Points on the body the guide refers to"),
    h("div", { class: "figure landmarks" }, diagramFor("_landmarks")),
    ...g.groups.flatMap((grp) => {
      const ms = g.measurements.filter((x) => x.group === grp.key);
      return ms.length ? [h("h3", {}, grp.label), h("div", { class: "cards" }, ms.map((x) => {
        const cur = p && p.measurements[x.key];
        return h("a", { class: "card link-card", href: `#/guide/${x.key}` },
          h("h4", {}, x.label, x.priority === 1 ? h("span", { class: "core" }, "core") : null),
          h("p", { class: "small muted" }, x.used_for.length ? x.used_for.join(", ") : "optional"),
          h("p", { class: "small" }, cur ? `${show(cur.value, x.unit)} ${x.unit === "kg" ? "kg" : units()}` : p ? "not taken" : ""));
      }))] : [];
    }),
  ];
}
