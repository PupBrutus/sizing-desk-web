// @ts-check
// Storage with no server: one JSON document, kept in the browser's localStorage.
// This replaces sizing/db.py (SQLite). Nothing here talks to the network.
//
// The document:
//   { format: "sizing-desk", version: 1, nextPersonId, nextNoteId,
//     people: [{ id, name, notes, cut, fit, system, units, trouser_break, created_at, updated_at,
//                history:   [{ key, value, measured_at, note }]   oldest first; the newest entry per key is current
//                fit_notes: [{ id, brand, item, garment, size_label, verdict, notes, created_at }] }],
//     charts: [{ id, chart, created_at }]      chart = the normalised chart object
//     drafts: { [personId]: { [key]: text } }  values typed but not yet saved
//     ui: { personId, tab }                    what was open last time
//     last_exported_at }

export const STORAGE_KEY = "sizingdesk.v1";
export const FORMAT = "sizing-desk";
export const VERSION = 1;

/** @typedef {{key:string, value:number, measured_at:string, note:string}} Entry */
/** @typedef {{id:number, brand:string, item:string, garment:string, size_label:string, verdict:string, notes:string, created_at:string}} FitNote */
/** @typedef {{id:number, name:string, notes:string, cut:string, fit:string, system:string, units:string, trouser_break:string, created_at:string, updated_at:string, history:Entry[], fit_notes:FitNote[]}} Person */
/** @typedef {{format:string, version:number, nextPersonId:number, nextNoteId:number, people:Person[], charts:Array<{id:string, chart:any, created_at:string}>, drafts:Record<string, Record<string,string>>, ui:{personId:number|null, tab:string}, last_exported_at:string|null}} Doc */

/** @returns {Doc} */
export function emptyDoc() {
  return { format: FORMAT, version: VERSION, nextPersonId: 1, nextNoteId: 1, people: [], charts: [], drafts: {}, ui: { personId: null, tab: "measure" }, last_exported_at: null };
}

/** UTC timestamp in the same form the server uses: 2026-12-19T10:00:00Z */
export const nowIso = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

/** Keeps the document in memory only. Used by the tests, and as a fallback when the browser blocks storage. */
export class MemoryBackend {
  constructor(text = null) { this.text = text; }
  load() { return this.text; }
  save(text) { this.text = text; }
}

/** Keeps the document in the browser's localStorage, under one key. */
export class LocalStorageBackend {
  constructor(key = STORAGE_KEY) { this.key = key; }
  load() { return globalThis.localStorage.getItem(this.key); }
  save(text) { globalThis.localStorage.setItem(this.key, text); }
}

export class Store {
  /** @param {{load():string|null, save(text:string):void}} backend @param {() => string} [now] */
  constructor(backend = new MemoryBackend(), now = nowIso) {
    this.backend = backend;
    this.now = now;
    /** @type {Doc} */
    this.doc = emptyDoc();
    /** Set when stored data could not be read; the UI shows it instead of silently starting empty. */
    this.loadError = null;
    try {
      const text = backend.load();
      if (text) {
        const d = JSON.parse(text);
        if (d && d.format === FORMAT && Array.isArray(d.people)) this.doc = { ...emptyDoc(), ...d };
        else this.loadError = "Stored data was not in the expected format and was left untouched.";
      }
    } catch (e) {
      this.loadError = "Stored data could not be read: " + (e instanceof Error ? e.message : String(e));
    }
  }

  /** Write the document back. Call after every change. */
  commit() {
    this.backend.save(JSON.stringify(this.doc));
  }

  /** Replace everything (used by "replace" imports and "erase all"). @param {Doc} doc */
  replace(doc) {
    this.doc = doc;
    this.loadError = null;
    this.commit();
  }
}

/** The newest entry per measurement key. @param {Person} p @returns {Record<string, Entry>} */
export function current(p) {
  /** @type {Record<string, Entry>} */
  const out = {};
  for (const e of p.history) out[e.key] = e;
  return out;
}
