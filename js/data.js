// @ts-check
// The Import / export screen. Files are downloads and things you pick or paste;
// nothing is uploaded anywhere.
import { h, fill, toast, guard, download, copyText } from "./dom.js";
import { S } from "./state.js";
import { store, persistent } from "./api.js";
import { exportFile, planImport, describePlan } from "./io.js";
import { emptyDoc, STORAGE_KEY } from "./store.js";

const today = () => new Date().toISOString().slice(0, 10);
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "person";

export function dataView(ctx) {
  const markExported = () => { store.doc.last_exported_at = store.now(); store.commit(); ctx.loadPeople(); };
  const fileText = (personId = null) => JSON.stringify(exportFile(store, { personId, charts: personId === null }), null, 1);

  // ---- export
  const exportPanel = h("div", { class: "panel" },
    h("p", { class: "muted small" }, `${S.people.length} ${S.people.length === 1 ? "person" : "people"} and ${store.doc.charts.length} saved ` +
      `chart${store.doc.charts.length === 1 ? "" : "s"} are stored in this browser` + (persistent ? "." : " (for this tab only).") +
      " An export is a plain JSON file you keep yourself: it is the only backup."),
    h("div", { class: "row" },
      h("button", { type: "button", disabled: !S.people.length && !store.doc.charts.length, onclick: guard(() => {
        download(`sizing-desk-${today()}.json`, fileText()); markExported(); toast("Saved to your downloads");
      }) }, "Export everything"),
      S.person ? h("button", { type: "button", class: "ghost", onclick: guard(() => {
        download(`sizing-desk-${slug(S.person.name)}-${today()}.json`, fileText(S.person.id)); toast("Saved to your downloads");
      }) }, `Export ${S.person.name} only`) : null,
      h("button", { type: "button", class: "ghost", disabled: !S.people.length && !store.doc.charts.length, onclick: guard(async () => {
        await copyText(fileText()); toast("Copied as JSON");
      }) }, "Copy as JSON")),
    h("p", { class: "muted small", style: "margin:10px 0 0" }, "The file contains personal measurements. Keep it somewhere private."));

  // ---- import
  const ta = h("textarea", { "aria-label": "JSON to import", placeholder:
    'Paste a Sizing Desk file, a Docker "Export backup" file, a size chart, or measurements such as\n' +
    '{ "name": "Sam", "unit": "in", "measurements": { "chest": 40, "waist": 34, "hip": 41, "inseam": 32 } }' });
  const out = h("div", {});
  const mode = h("select", { "aria-label": "How to import" },
    h("option", { value: "merge" }, "Merge with what is here"), h("option", { value: "replace" }, "Replace everything here"));
  const unit = h("select", { "aria-label": "Unit of plain numbers" }, h("option", { value: "cm" }, "cm"), h("option", { value: "in" }, "inches"));
  const args = () => ({ mode: mode.value, targetPersonId: S.person ? S.person.id : null, unit: unit.value });
  const parsed = () => {
    if (!ta.value.trim()) throw new Error("Paste some JSON or choose a file first.");
    try { return JSON.parse(ta.value); } catch (e) { throw new Error("Not valid JSON: " + e.message); }
  };
  const list = (cls, items) => (items.length ? h("ul", { class: "notes " + cls }, items.map((t) => h("li", {}, t))) : null);

  const check = guard(() => {
    const plan = planImport(store, parsed(), args());
    const nothing = !plan.peopleAdded.length && !plan.peopleUpdated.length && !plan.chartsAdded.length && !plan.chartsReplaced.length;
    fill(out, h("div", { class: "panel", style: "margin-top:12px" },
      h("p", {}, h("b", {}, "This import would: "), describePlan(plan) || "do nothing."),
      plan.errors.length ? [h("p", { class: "small bad" }, "Not imported:"), list("bad", plan.errors)] : null,
      plan.warnings.length ? [h("p", { class: "small muted" }, "Worth checking:"), list("", plan.warnings)] : null,
      h("div", { class: "row", style: "margin-top:10px" },
        h("button", { type: "button", disabled: nothing && plan.mode !== "replace" || (plan.mode === "replace" && plan.errors.length > 0 && nothing), onclick: guard(async () => {
          if (plan.mode === "replace" && !confirm("Replace everything stored in this browser with this file? This cannot be undone.")) return;
          planImport(store, parsed(), args()).apply();           // planned again so it applies to the data as it is now
          S.person = null;
          await ctx.loadPeople();
          const first = plan.peopleAdded[0] || plan.peopleUpdated[0];
          const hit = first && S.people.find((p) => p.name === first);
          ta.value = ""; fill(out);
          toast("Imported");
          if (hit) await ctx.openPerson(hit.id, "measure"); else ctx.render();
        }) }, "Import"),
        h("button", { type: "button", class: "ghost", onclick: () => fill(out) }, "Cancel"))));
  });

  const readFile = guard(async (file) => {
    if (!file) return;
    if (file.size > 5_000_000) throw new Error("That file is too large to be a Sizing Desk file.");
    ta.value = await file.text();
    check();
  });
  const picker = h("input", { type: "file", accept: ".json,application/json", "aria-label": "Choose a JSON file",
    onchange: (e) => { readFile(e.target.files[0]); e.target.value = ""; } });
  const drop = h("div", { class: "drop",
    ondragover: (e) => { e.preventDefault(); drop.classList.add("over"); },
    ondragleave: () => drop.classList.remove("over"),
    ondrop: (e) => { e.preventDefault(); drop.classList.remove("over"); readFile(e.dataTransfer.files[0]); } },
    ta);

  const importPanel = h("div", { class: "panel" },
    h("p", { class: "muted small" }, "Paste JSON below, drop a file on the box, or choose a file. You see what it would change before anything is saved."),
    drop,
    h("div", { class: "row", style: "margin-top:10px" },
      h("label", {}, "File", picker),
      h("label", {}, "How", mode),
      h("label", {}, "Plain numbers are in", unit),
      h("button", { type: "button", onclick: check }, "Check it")),
    h("p", { class: "muted small", style: "margin:10px 0 0" }, S.person
      ? `Measurements pasted without a name go to ${S.person.name}.`
      : "Measurements pasted without a name need a person chosen in the sidebar first."),
    out);

  // ---- erase
  const erasePanel = h("div", { class: "panel" },
    h("p", { class: "small muted" }, `Removes every person, measurement, note and saved chart from this browser (storage key "${STORAGE_KEY}"). ` +
      "Export first if you want to keep anything."),
    h("button", { type: "button", class: "danger", disabled: !S.people.length && !store.doc.charts.length, onclick: guard(async () => {
      if (!confirm("Erase everything stored in this browser? This cannot be undone.")) return;
      store.replace(emptyDoc());
      S.person = null;
      await ctx.loadPeople(); ctx.render(); toast("Erased");
    }) }, "Erase everything"));

  return [
    h("div", { class: "head" }, h("h2", {}, "Import and export")),
    h("p", { class: "muted" }, "There is no server and no account. Your data lives in this browser on this device, and moves only as files you save or paste yourself."),
    h("h3", {}, "Export"), exportPanel,
    h("h3", {}, "Import"), importPanel,
    h("h3", {}, "Erase"), erasePanel,
  ];
}
