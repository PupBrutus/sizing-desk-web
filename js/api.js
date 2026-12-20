// @ts-check
// The Docker version's UI calls a REST API. This file answers the same calls
// locally, from the browser store, so the screens work without a server.
// Nothing here uses the network.
import { Store, LocalStorageBackend, MemoryBackend } from "./store.js";
import { createService } from "./service.js";

/** false when the browser refuses localStorage (some private modes): data then lasts only until the tab closes */
export let persistent = true;
let backend;
try {
  const k = "sizingdesk.test";
  localStorage.setItem(k, "1");
  localStorage.removeItem(k);
  backend = new LocalStorageBackend();
} catch {
  backend = new MemoryBackend();
  persistent = false;
}
export const store = new Store(backend);
export const svc = createService(store);

const body0 = (b) => Object.fromEntries(Object.entries(b || {}).filter(([, v]) => v !== null && v !== undefined));
const q0 = (q) => Object.fromEntries([...q].filter(([, v]) => v !== ""));

/** [method, path pattern, handler(pathParams, query, body)] — the same routes as sizing/main.py */
const ROUTES = [
  ["GET", /^\/reference$/, () => ({ ...svc.reference(), guide: svc.measuring_guide() })],
  ["GET", /^\/people$/, () => svc.list_people()],
  ["POST", /^\/people$/, (_, q, b) => svc.create_person(body0(b))],
  ["GET", /^\/people\/(\d+)$/, ([id]) => svc.get_person({ ref: id })],
  ["PATCH", /^\/people\/(\d+)$/, ([id], q, b) => svc.update_person({ ref: id, ...body0(b) })],
  ["DELETE", /^\/people\/(\d+)$/, ([id]) => svc.delete_person({ ref: id })],
  ["PUT", /^\/people\/(\d+)\/measurements$/, ([id], q, b) => svc.set_measurements({ ref: id, values: b.values, unit: b.unit || "cm", note: b.note || "" })],
  ["GET", /^\/people\/(\d+)\/history$/, ([id], q) => svc.measurement_history({ ref: id, key: q.key || null })],
  ["GET", /^\/people\/(\d+)\/sizes$/, ([id], q) => svc.recommend({ ref: id, ...q })],
  ["GET", /^\/people\/(\d+)\/other-sizes$/, ([id]) => svc.other_sizes({ ref: id })],
  ["GET", /^\/people\/(\d+)\/targets$/, ([id], q) => svc.target_garment({ ref: id, ...q })],
  ["POST", /^\/people\/(\d+)\/check-garment$/, ([id], q, b) => svc.check_garment({ ref: id, ...b, fit: b.fit || null })],
  ["POST", /^\/people\/(\d+)\/evaluate-chart$/, ([id], q, b) => svc.evaluate_chart_for({ ref: id, chart: b.chart, fit: b.fit || null, save: Boolean(b.save) })],
  ["POST", /^\/people\/(\d+)\/fit-notes$/, ([id], q, b) => svc.add_fit_note({ ref: id, ...b })],
  ["DELETE", /^\/fit-notes\/(\d+)$/, ([id]) => svc.delete_fit_note({ note_id: id })],
  ["GET", /^\/charts$/, (_, q) => svc.list_charts(q)],
  ["GET", /^\/charts\/([^/]+)$/, ([id]) => svc.get_chart({ chart_id: decodeURIComponent(id) })],
  ["POST", /^\/charts$/, (_, q, b) => svc.save_chart({ chart: b })],
  ["DELETE", /^\/charts\/([^/]+)$/, ([id]) => svc.delete_chart({ chart_id: decodeURIComponent(id) })],
];

/**
 * Same signature as the server UI's api(): api("/people/1/sizes?garment=jacket"), api("/people", "POST", {...}).
 * Errors come back as a rejected promise with the message, exactly as a failed request did.
 */
export async function api(path, method = "GET", body) {
  const [p, qs] = path.split("?");
  const query = q0(new URLSearchParams(qs || ""));
  for (const [m, re, fn] of ROUTES) {
    if (m !== method) continue;
    const hit = p.match(re);
    if (!hit) continue;
    const ids = hit.slice(1).map((x) => (/^\d+$/.test(x) ? Number(x) : x));
    return structuredClone(fn(ids, query, body ? structuredClone(body) : {}));
  }
  throw new Error(`No such operation: ${method} ${path}`);
}
