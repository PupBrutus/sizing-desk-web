// @ts-check
// "Copy for AI": one person's measurements as text, with guidance on how to use
// them, ready to paste into any AI chat. A static site cannot offer the MCP tools
// the Docker version has; this is the manual equivalent. The guidance follows the
// instructions the MCP server gives (sizing/mcp_server.py).
import { CHART_SCHEMA_HELP } from "./charts.js";
import { BY_KEY, MEASURES } from "./measurements.js";

const IN = 2.54;
const both = (cm) => `${+(+cm).toFixed(1)} cm (${+(cm / IN).toFixed(2)} in)`;
const span = (r) => `${+r[0].toFixed(1)}-${+r[1].toFixed(1)} cm (${+(r[0] / IN).toFixed(1)}-${+(r[1] / IN).toFixed(1)} in)`;
const words = (s) => String(s).replace(/_/g, " ");

const GUIDANCE = `You are helping choose clothing sizes for one person. Their details are below, exported from Sizing Desk.

How to use them:
1. Every number is a measurement of the BODY, taken once, unclothed. A garment must be bigger than the body: garment = body + ease. Never add room to these numbers yourself, and never compare them directly with a garment's measurements.
2. For a specific product, do better than generic sizes:
   - If the page lists FINISHED GARMENT measurements (pit-to-pit, waistband, inseam...), that is the most reliable data there is. Compare them with the target garment measurements below, if given. Pit-to-pit and other flat widths are half the circumference.
   - If the page has a SIZE GUIDE in body measurements, choose the size whose ranges contain this body. When the body spans two sizes, fit what cannot be altered first: shoulders then chest for jackets and shirts, seat and thigh then waist for trousers, bust and hip then waist for dresses. Too small is worse than too big.
   - The generic sizes below are only a baseline. A brand's own chart beats them, and finished garment measurements beat both.
3. Known fits (what the person actually wears) are better evidence than any chart. Use them to calibrate.
4. Say so when an answer rests on an estimated measurement, on a measurement that is missing, or on a derived rule of thumb rather than a published chart.
5. These measurements are personal. Use them only in this conversation: do not repeat them elsewhere or send them to other services.`;

/**
 * @param {ReturnType<import("./service.js").createService>} svc
 * @param {number|string} ref
 * @param {{name?: boolean, garment?: string, chartFormat?: boolean, sizes?: boolean}} [opts]
 */
export function buildAiText(svc, ref, { name = true, garment = "", chartFormat = false, sizes = true } = {}) {
  const p = svc.get_person({ ref });
  const L = [GUIDANCE, ""];
  L.push("PERSON");
  L.push(`- Name: ${name ? p.name : "(withheld; call them \"the wearer\")"}`);
  L.push(`- Usually buys from: ${p.cut === "any" ? "men's or women's ranges" : p.cut === "mens" ? "men's ranges" : "women's ranges"}`);
  L.push(`- Preferred fit: ${p.fit}; size labels they shop in: ${p.system}; trouser length: ${words(p.trouser_break)}`);
  if (p.notes.trim()) L.push(`- Notes: ${p.notes.trim().replace(/\s+/g, " ")}`);

  L.push("", "BODY MEASUREMENTS (measured)");
  const taken = MEASURES.filter((m) => p.measurements[m.key]);
  if (!taken.length) L.push("- none yet");
  for (const m of taken) {
    const v = p.measurements[m.key];
    L.push(`- ${m.label} [${m.key}]: ${m.unit === "kg" ? `${v.value} kg` : both(v.value)}`);
  }
  const est = Object.entries(p.estimated);
  if (est.length) {
    L.push("", "ESTIMATED (not measured; treat as approximate)");
    for (const [k, e] of est) L.push(`- ${BY_KEY[k].label} [${k}]: about ${both(e.value)}, from ${e.from}`);
  }
  const missing = p.missing_core.map((m) => m.label);
  if (missing.length) L.push("", `NOT MEASURED (core): ${missing.join(", ")}`);
  if (p.insights.length) {
    L.push("", "PROPORTIONS");
    for (const i of p.insights) L.push(`- ${i.label}: ${i.value_cm !== undefined ? both(i.value_cm) : i.value}. ${i.note}`);
  }
  if (p.fit_notes.length) {
    L.push("", "KNOWN FITS (what they actually wear)");
    for (const n of p.fit_notes) {
      const what = [n.brand, n.item, n.garment && `(${n.garment})`].filter(Boolean).join(" ");
      L.push(`- ${what}${n.size_label ? `, size ${n.size_label}` : ""}: ${words(n.verdict)}${n.notes ? `. ${n.notes}` : ""}`);
    }
  }
  if (sizes) {
    const rec = svc.recommend({ ref, garment: garment || null });
    const done = rec.charts.filter((c) => c.size);
    if (done.length) {
      L.push("", `GENERIC SIZES (baseline only${garment ? `, ${words(garment)}` : ""})`);
      for (const c of done) L.push(`- ${c.title}: ${c.size} (${c.confidence} confidence)`);
    }
    const o = (rec.other_sizes || (garment ? {} : svc.other_sizes({ ref }).sizes));
    const extra = [];
    if (o.shoes) extra.push(`Shoes: EU ${o.shoes.standard.EU}, UK ${o.shoes.standard.UK}, US men's ${o.shoes.standard.US_mens}, US women's ${o.shoes.standard.US_womens}; athletic brands about half a size up`);
    if (o.bra) extra.push(`Bra: EU ${o.bra.EU}, UK ${o.bra.UK}, US ${o.bra.US} (tape estimate only)`);
    if (o.suit) extra.push(`Suit jacket: US/UK ${o.suit.US_UK_jacket}, EU ${o.suit.EU_jacket}`);
    if (o.belt) extra.push(`Belt: ${o.belt.US_UK_in} in / ${o.belt.EU_cm} cm`);
    if (o.hat) extra.push(`Hat: ${o.hat.EU_cm} cm, US ${o.hat.US}, ${o.hat.alpha}`);
    if (o.gloves) extra.push(`Gloves: ${o.gloves.numeric}`);
    if (o.ring) extra.push(`Ring: US ${o.ring.US}, UK ${o.ring.UK}, EU ${o.ring.EU_ISO}`);
    if (extra.length) L.push("", "SHOES AND ACCESSORIES", ...extra.map((x) => `- ${x}`));
  }
  if (garment) {
    const t = svc.target_garment({ ref, garment_type: garment });
    L.push("", `TARGET GARMENT MEASUREMENTS: ${t.label}, ${t.fit} fit`,
      "(what the finished garment should measure; \"flat\" is half the circumference, as shops usually list it)");
    for (const [d, v] of Object.entries(t.targets)) {
      const flat = v.flat_cm ? `; flat ${span(v.flat_cm)}` : "";
      L.push(`- ${words(d)}: ${span(v.garment_cm)}${flat}${v.estimated ? " [from an estimated body measurement]" : ""}`);
    }
    if (t.extra.length_letter) L.push(`- jacket length: ${t.extra.length_letter}`);
    if (t.missing.length) L.push(`- not available (body measurement missing): ${t.missing.join(", ")}`);
    L.push(`- fit these first, in order: ${t.priority.map(words).join(", ")}`, `- these figures are ${t.provenance}`);
  }
  if (chartFormat) {
    L.push("", "IF I GIVE YOU A BRAND'S SIZE GUIDE",
      "Return it as JSON in exactly this format, so I can paste it into Sizing Desk (Size charts > Add or try a chart):", "", CHART_SCHEMA_HELP.trim());
  }
  return L.join("\n") + "\n";
}
