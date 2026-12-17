/* Einkommensverlauf · offline-fähige Web-App
   Daten liegen nur auf dem Gerät (localStorage). In Claude geöffnet nutzt die App stattdessen den Artifact-Speicher. */
(() => {
"use strict";

const VERSION = "1.0.1";
const SCHEMA = 2;                       // Datenformat. Bei Änderungen erhöhen und migrate() ergänzen.
const KEY = "eink.data", META = "eink.meta", UIK = "eink.ui3", PREV = "eink.prev";
const DAY = 864e5, YEAR = 365.25 * DAY;

/* ================================================================ Hilfsfunktionen */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const pd = s => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const ds = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const dfmt = s => pd(s).toLocaleDateString("de-DE", {day: "2-digit", month: "2-digit", year: "numeric"});
const MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
const MONL = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const my = t => { const d = new Date(t); return MON[d.getMonth()] + " " + d.getFullYear(); };
const myS = t => { const d = new Date(t); return MON[d.getMonth()] + " " + String(d.getFullYear()).slice(2); };
const todayT = () => { const d = new Date(); return +new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const nn = v => (v === null || v === undefined || v === "" || !isFinite(+v)) ? null : +v;
const NF0 = new Intl.NumberFormat("de-DE", {maximumFractionDigits: 0});
const NF1 = new Intl.NumberFormat("de-DE", {minimumFractionDigits: 1, maximumFractionDigits: 1});
const NF2 = new Intl.NumberFormat("de-DE", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const minus = s => s.replace("-", "−");
const eur = v => v == null || !isFinite(v) ? "–" : minus(NF0.format(Math.round(v) || 0)) + " €";
const eur2 = v => v == null || !isFinite(v) ? "–" : minus(NF2.format(v)) + " €";
const sgn = v => (v > 0 ? "+" : v < 0 ? "−" : "±");
const eurD = v => sgn(Math.round(v)) + NF0.format(Math.abs(Math.round(v))) + " €";
const pct = (v, d = 0) => v == null || !isFinite(v) ? "–" : sgn(+v.toFixed(d + 2)) + (d ? NF1 : NF0).format(Math.abs(v * 100)) + " %";
const pctPlain = v => NF0.format(Math.round(v * 100)) + " %";
const svgI = (d, w = 20) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I_EYE = svgI('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>');
const I_EYEOFF = svgI('<path d="M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>');
const I_SET = svgI('<path d="M4 6h9M19 6h1M4 12h3M13 12h7M4 18h11M21 18h-1"/><circle cx="16" cy="6" r="2.5"/><circle cx="10" cy="12" r="2.5"/><circle cx="18" cy="18" r="2.5"/>');
const I_BACK = svgI('<path d="M15 6l-6 6 6 6"/>', 20);
const CHEV = `<svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
const LOGO = `<span class="logo"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17h5v-4h5V9h5V5"/></svg></span>`;

/* Verbraucherpreisindex Deutschland, 2020 = 100 (Destatis). 2015–2019 aus Jahresraten umgerechnet, 2026 monatlich bis Oktober. */
const CPI_Y = {2015: 94.5, 2016: 95.0, 2017: 96.4, 2018: 98.1, 2019: 99.5, 2020: 100, 2021: 103.1, 2022: 110.2, 2023: 116.7, 2024: 119.3, 2025: 121.9};
const CPI_26 = [122.8, 123.1, 124.5, 125.2, 125.0, 124.6, 125.6, 125.8, 126.6, 126.4];
const CPI = Object.entries(CPI_Y).map(([y, v]) => [+new Date(+y, 6, 1), v]).concat(CPI_26.map((v, i) => [+new Date(2026, i, 15), v])).sort((a, b) => a[0] - b[0]);
const CPI_NOW = CPI[CPI.length - 1][1];
const CPI_LAST = "Okt. 2026";
function cpi(t) {
  if (t <= CPI[0][0]) return CPI[0][1];
  for (let i = 1; i < CPI.length; i++) if (t <= CPI[i][0]) { const [a, va] = CPI[i - 1], [b, vb] = CPI[i]; return va + (vb - va) * (t - a) / (b - a); }
  return CPI_NOW;
}

/* Sozialleistungen u. ä. zählen nicht zum Stundenlohn */
const BENEFIT = /baf(ö|oe|o)g|kindergeld|unterhalt|wohngeld|stipendium|elterngeld|bürgergeld|arbeitslosengeld|waisenrente|\brente\b/i;

/* Beispieldaten (nur Ansicht, werden nie gespeichert) */
const DEMO = [
  {id: "d1", kind: "inc", date: "2019-10-01", title: "Student", employer: "", hours: 10, note: "", rows: [{name: "BAföG", b: null, n: 580}, {name: "Minijob Café", b: 450, n: 450}]},
  {id: "d2", kind: "inc", date: "2021-04-01", title: "Student", employer: "Studentenwerk", hours: 10, note: "", rows: [{name: "BAföG", b: null, n: 620}, {name: "Studentenwerk-Job", b: 520, n: 520}]},
  {id: "d3", kind: "inc", date: "2022-10-01", title: "Werkstudent", employer: "Softwarehaus Nord", hours: 20, note: "", rows: [{name: "Werkstudentenstelle", b: 1300, n: 1150}]},
  {id: "d4", kind: "inc", date: "2023-09-01", title: "Junior-Entwickler", employer: "Softwarehaus Nord", hours: 40, note: "Berufseinstieg", rows: [{name: "Gehalt", b: 3500, n: 2290}]},
  {id: "d5", kind: "inc", date: "2025-01-01", title: "Projektmanager", employer: "Agentur Ost", hours: 40, note: "Jobwechsel", rows: [{name: "Gehalt", b: 4100, n: 2620}, {name: "13. Gehalt (/12)", b: 340, n: 180}]},
  {id: "d6", kind: "inc", date: "2026-04-01", title: "Projektmanager", employer: "Agentur Ost", hours: 40, note: "Gehaltserhöhung", rows: [{name: "Gehalt", b: 4400, n: 2780}, {name: "13. Gehalt (/12)", b: 365, n: 190}]},
  {id: "d7", kind: "inc", date: "2027-04-01", title: "Senior-Projektmanager", employer: "Agentur Ost", hours: 40, note: "geplante Beförderung", rows: [{name: "Gehalt", b: 4900, n: 3050}, {name: "13. Gehalt (/12)", b: 410, n: 210}]},
  {id: "f1", kind: "fix", date: "2019-10-01", title: "WG-Zimmer", note: "", rows: [{name: "WG-Zimmer", a: 340}, {name: "Handy", a: 15}, {name: "Semesterbeitrag (/6)", a: 45}]},
  {id: "f2", kind: "fix", date: "2023-09-01", title: "Eigene Wohnung", note: "", rows: [{name: "Miete warm", a: 720}, {name: "Strom", a: 55}, {name: "Internet", a: 40}, {name: "Handy", a: 20}, {name: "Versicherungen", a: 60}, {name: "Deutschlandticket", a: 49}]},
  {id: "f3", kind: "fix", date: "2025-03-01", title: "Größere Wohnung", note: "", rows: [{name: "Miete warm", a: 760}, {name: "Strom", a: 60}, {name: "Internet", a: 40}, {name: "Handy", a: 20}, {name: "Haftpflicht & Hausrat", a: 22}, {name: "Berufsunfähigkeit", a: 53}, {name: "Auto", a: 85}, {name: "Streaming", a: 18}, {name: "Boulderhalle", a: 45}]},
  {id: "settings", kind: "cfg", goal: 3200, basis: "n", until: "2027-12", line: false}
];

/* ================================================================ Zustand */
let items = [], demo = false, mode = "local", col = null, ready = false, SEL = null, DRAG = false;
const UI = {range: "max", focus: "", yrs: "b", tab: "inc", priv: false, still: false, dm: {kaufkraft: "n", stundenlohn: "b", wachstum: "n"}, snooze: 0};
try { const o = JSON.parse(localStorage.getItem(UIK) || "{}"); Object.assign(UI, o, {dm: {...UI.dm, ...(o.dm || {})}}); } catch (e) {}
const saveUI = () => { try { localStorage.setItem(UIK, JSON.stringify(UI)); } catch (e) {} };

const all = () => demo ? DEMO : items;
const cfgDoc = () => all().find(i => i.kind === "cfg") || {};
const goalCfg = () => { const c = cfgDoc(); return {goal: nn(c.goal) || 0, basis: c.basis === "b" ? "b" : "n", until: /^\d{4}-\d{2}$/.test(c.until || "") ? c.until : "", line: !!c.line}; };
const list = k => all().filter(i => i.kind === k && /^\d{4}-\d{2}-\d{2}$/.test(i.date || "")).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.ts || 0) - (b.ts || 0));
const incTot = e => {
  let b = 0, n = 0, wb = 0, wn = 0;
  for (const r of e.rows || []) {
    const rb = nn(r.b) ?? nn(r.n) ?? 0, rn = nn(r.n) ?? nn(r.b) ?? 0;
    b += rb; n += rn;
    if (!BENEFIT.test(r.name || "")) { wb += rb; wn += rn; }
  }
  return {b, n, wb, wn};
};
const fixTot = e => (e.rows || []).reduce((s, r) => s + (nn(r.a) ?? 0), 0);
let DC = null;
function data() {
  if (DC) return DC;
  const I = list("inc").map(e => ({t: +pd(e.date), e, h: nn(e.hours), ...incTot(e)}));
  const F = list("fix").map(e => ({t: +pd(e.date), e, f: fixTot(e)}));
  const ts = I.concat(F).map(p => p.t);
  return (DC = {I, F, first: ts.length ? Math.min(...ts) : null, last: ts.length ? Math.max(...ts) : null});
}
const at = (arr, t) => { let r = null; for (const p of arr) { if (p.t <= t) r = p; else break; } return r; };
const vAt = (arr, t, k) => { const p = at(arr, t); return p ? p[k] : null; };
function monthsBetween(a, b) {
  const o = []; let d = new Date(a); d = new Date(d.getFullYear(), d.getMonth(), 15);
  if (+d < a) d = new Date(d.getFullYear(), d.getMonth() + 1, 15);
  while (+d <= b) { o.push(+d); d = new Date(d.getFullYear(), d.getMonth() + 1, 15); }
  return o;
}
/* Jahreswerte: Summe (sum) bzw. Monatsdurchschnitt (avg) von Brutto, Netto, Fixkosten */
function yearly() {
  const D = data(), now = todayT(), out = {};
  if (!D.I.length) return out;
  const firstI = D.I[0].t;
  for (const t of monthsBetween(new Date(new Date(firstI).getFullYear(), new Date(firstI).getMonth(), 1), now)) {
    const p = at(D.I, t); if (!p) continue;
    const y = new Date(t).getFullYear(), r = out[y] || (out[y] = {b: 0, n: 0, f: 0, c: 0, lastM: 0});
    r.b += p.b; r.n += p.n; r.f += vAt(D.F, t, "f") || 0; r.c++; r.lastM = new Date(t).getMonth();
  }
  return out;
}

/* ================================================================ Speicher */
function readMeta() { try { return JSON.parse(localStorage.getItem(META) || "{}") || {}; } catch (e) { return {}; } }
function writeMeta(m) { try { localStorage.setItem(META, JSON.stringify(m)); } catch (e) {} }
function sanitizeRows(kind, rows) {
  return (Array.isArray(rows) ? rows : []).map(r => {
    r = r || {};
    if (kind === "fix") { const o = {name: String(r.name || "").slice(0, 80), a: nn(r.a)}; if (r.c) o.c = String(r.c).slice(0, 20); return o; }
    return {name: String(r.name || "").slice(0, 80), b: nn(r.b), n: nn(r.n)};
  }).filter(r => r.name || r.a != null || r.b != null || r.n != null);
}
/* Bringt Daten aus älteren Versionen auf das aktuelle Format. Neue Versionen ergänzen hier einen Schritt. */
function migrate(arr, from) {
  let out = (Array.isArray(arr) ? arr : []).filter(x => x && typeof x === "object");
  if (from < 2) {
    out = out.map(x => {
      const o = {...x};
      if (o.kind === "cfg") { o.id = "settings"; if (o.basis !== "b") o.basis = "n"; if (typeof o.line !== "boolean") o.line = false; if (typeof o.until !== "string") o.until = ""; }
      else if (!o.id) o.id = newId();
      return o;
    });
  }
  return out;
}
function sanitize(arr) {
  const out = [];
  for (const x of arr) {
    if (x.kind === "cfg") { out.push({id: "settings", kind: "cfg", goal: Math.max(0, nn(x.goal) || 0), basis: x.basis === "b" ? "b" : "n", until: /^\d{4}-\d{2}$/.test(x.until || "") ? x.until : "", line: !!x.line, ts: nn(x.ts) || Date.now()}); continue; }
    if (!/^(inc|fix)$/.test(x.kind) || !/^\d{4}-\d{2}-\d{2}$/.test(x.date || "")) continue;
    const id = /^[A-Za-z0-9_-]{1,60}$/.test(String(x.id || "")) && x.id !== "settings" ? String(x.id) : newId();
    const doc = {id, kind: x.kind, date: x.date, title: String(x.title || "").slice(0, 80), note: String(x.note || "").slice(0, 300), rows: sanitizeRows(x.kind, x.rows), ts: nn(x.ts) || Date.now()};
    if (x.kind === "inc") { doc.employer = String(x.employer || "").slice(0, 80); doc.hours = nn(x.hours); }
    out.push(doc);
  }
  return out;
}
function readLocal() {
  let arr = [];
  try { arr = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { arr = []; }
  const meta = readMeta(), from = meta.schema || 1;
  arr = migrate(arr, from);
  if (from !== SCHEMA) { meta.schema = SCHEMA; writeMeta(meta); writeLocal(arr, true); }
  return arr;
}
function writeLocal(arr, quiet) {
  try { localStorage.setItem(KEY, JSON.stringify(arr)); }
  catch (e) { toast("Speichern auf dem Gerät ist fehlgeschlagen. Bitte eine Sicherung speichern."); return false; }
  if (!quiet) { const m = readMeta(); m.schema = SCHEMA; m.lastChange = Date.now(); writeMeta(m); }
  return true;
}
function snapshotPrev(reason) { try { localStorage.setItem(PREV, JSON.stringify({at: Date.now(), reason, items})); } catch (e) {} }
const strip = o => { const {id, ...r} = o; return r; };
async function putMany(docs) {
  if (mode === "db") {
    try { for (const d of docs) await col.doc(d.id).set(strip(d)); return true; }
    catch (e) { toast("Speichern hat nicht geklappt. Bitte nochmal versuchen."); return false; }
  }
  const ids = new Set(docs.map(d => d.id));
  const next = items.filter(i => !ids.has(i.id)).concat(docs);
  if (!writeLocal(next)) return false;
  items = next; DC = null; return true;
}
const put = doc => putMany([doc]);
async function rm(id) {
  if (mode === "db") { try { await col.doc(id).delete(); return true; } catch (e) { toast("Löschen hat nicht geklappt."); return false; } }
  const next = items.filter(i => i.id !== id);
  if (!writeLocal(next)) return false;
  items = next; DC = null; return true;
}
async function restorePrev(p) {
  const cur = items.slice();
  if (mode === "db") { for (const i of cur) if (!p.items.some(x => x.id === i.id)) await rm(i.id); await putMany(p.items); }
  else { writeLocal(p.items); items = p.items; DC = null; }
  try { localStorage.setItem(PREV, JSON.stringify({at: Date.now(), reason: "Wiederherstellen", items: cur})); } catch (e) {}
  render(); toast("Stand wiederhergestellt.");
}
async function wipeAll() {
  snapshotPrev("Alle Daten gelöscht");
  if (mode === "db") { for (const i of items) { try { await col.doc(i.id).delete(); } catch (e) {} } return; }
  writeLocal([]); items = []; DC = null;
}

/* ================================================================ Diagramm-Bausteine */
const W = 340, GL = 54, TOP = 15, BOT = 180;
const C = {n: "#5eead4", b: "#c7d2fe", f: "#fb7185"};
const TAGTXT = {n: "#0b1a17", b: "#0b1a17", f: "#1f0a0e"};
const niceStep = x => { const p = 10 ** Math.floor(Math.log10(x)), m = x / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
function scaleY(maxV, lines = 3.2, head = 1.26) {
  const st = niceStep(Math.max(maxV, 1) / lines);
  const vmax = Math.max(maxV * head, st);
  const steps = []; for (let v = st; v < vmax * .97; v += st) steps.push(v);
  return {vmax, steps, st};
}
const mkX = (t0, t1, gl = GL) => t => gl + (t - t0) / (t1 - t0) * (W - gl);
const mkY = (vmax, top = TOP, bot = BOT) => v => bot - v / vmax * (bot - top);
const P = pts => "M" + pts.map(([x, y]) => x.toFixed(1) + " " + y.toFixed(1)).join("L");
const A = (pts, bot = BOT) => P(pts) + `L${pts[pts.length - 1][0].toFixed(1)} ${bot}L${pts[0][0].toFixed(1)} ${bot}Z`;
function ROUND(pts, r = 6) {
  if (pts.length < 3) return P(pts);
  let o = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const d1 = Math.hypot(x1 - x0, y1 - y0), d2 = Math.hypot(x2 - x1, y2 - y1), rr = Math.min(r, d1 / 2, d2 / 2);
    if (rr < .6) { o += `L${x1.toFixed(1)} ${y1.toFixed(1)}`; continue; }
    const ax = x1 - (x1 - x0) / d1 * rr, ay = y1 - (y1 - y0) / d1 * rr, bx = x1 + (x2 - x1) / d2 * rr, by = y1 + (y2 - y1) / d2 * rr;
    o += `L${ax.toFixed(1)} ${ay.toFixed(1)}Q${x1.toFixed(1)} ${y1.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
  }
  const l = pts[pts.length - 1]; return o + `L${l[0].toFixed(1)} ${l[1].toFixed(1)}`;
}
/* Stufenpunkte [t, v] einer Reihe zwischen t0 und t1 */
function stepPts(arr, key, t0, t1) {
  const pts = []; let cur = at(arr, t0), start = t0;
  if (!cur) { cur = arr.find(p => p.t > t0 && p.t <= t1); if (!cur) return pts; start = cur.t; }
  let v = cur[key]; pts.push([start, v]);
  for (const p of arr) if (p.t > start && p.t <= t1 && p[key] !== v) { pts.push([p.t, v]); pts.push([p.t, p[key]]); v = p[key]; }
  pts.push([t1, v]); return pts;
}
function defs(id) {
  return `<defs><filter id="${id}gl" filterUnits="userSpaceOnUse" x="-30" y="-30" width="${W + 60}" height="270"><feGaussianBlur stdDeviation="4"/></filter>
<linearGradient id="${id}ln" gradientUnits="userSpaceOnUse" x1="${GL}" y1="0" x2="${W}" y2="0"><stop offset="0" stop-color="#2dd4bf"/><stop offset="1" stop-color="#60a5fa"/></linearGradient>
<linearGradient id="${id}an" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2dd4bf" stop-opacity=".34"/><stop offset="1" stop-color="#3b82f6" stop-opacity="0"/></linearGradient>
<linearGradient id="${id}ab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c7d2fe" stop-opacity=".22"/><stop offset="1" stop-color="#c7d2fe" stop-opacity="0"/></linearGradient>
<linearGradient id="${id}af" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fb7185" stop-opacity=".36"/><stop offset="1" stop-color="#fb7185" stop-opacity=".02"/></linearGradient>
<linearGradient id="${id}wb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5eead4"/><stop offset="1" stop-color="#2563eb"/></linearGradient></defs>`;
}
function ygrid(Y, steps, fmt = v => eur(v), gl = GL, bot = BOT) {
  let s = `<g stroke="rgb(255 255 255 / .07)">` + steps.map(v => `<line x1="${gl}" x2="${W}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/>`).join("") + `</g>`;
  s += `<line x1="${gl}" x2="${W}" y1="${bot}" y2="${bot}" stroke="rgb(255 255 255 / .16)"/>`;
  s += `<g font-size="10.5" fill="rgb(232 238 252 / .45)" text-anchor="end" class="m">` + [0, ...steps].map(v => `<text x="${gl - 7}" y="${(Y(v) + 3.8).toFixed(1)}">${fmt(v)}</text>`).join("") + `</g>`;
  return s;
}
function xticks(t0, t1, X) {
  const mo = (t1 - t0) / (DAY * 30.44);
  const st = [1, 2, 3, 6, 12, 24, 36, 60, 120].find(s => mo / s <= 4.6) || 120;
  let d = new Date(t0); d = new Date(d.getFullYear(), d.getMonth(), 1);
  if (+d < t0) d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  if (st >= 12) { while (d.getMonth() !== 0) d = new Date(d.getFullYear(), d.getMonth() + 1, 1); while (d.getFullYear() % (st / 12)) d = new Date(d.getFullYear() + 1, 0, 1); }
  else while (d.getMonth() % st) d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  let s = `<g font-size="11.5" fill="rgb(232 238 252 / .55)">`;
  while (+d <= t1) {
    const x = X(+d), anchor = x - 18 < 0 ? "start" : x + 18 > W ? "end" : "middle";
    s += `<text x="${x.toFixed(1)}" y="198" text-anchor="${anchor}">${st >= 12 ? d.getFullYear() : myS(+d)}</text>`;
    d = new Date(d.getFullYear(), d.getMonth() + st, 1);
  }
  return s + `</g>`;
}
function tag(x, y, text, fill, tc = "#0b1a17", minTop = 0) {
  const w = text.length * 7.6 + 18, right = Math.min(x + 10, W), left = Math.max(0, right - w);
  const top = y - 38 >= minTop ? y - 38 : y + 12;
  return `<rect x="${left.toFixed(1)}" y="${top.toFixed(1)}" width="${w.toFixed(1)}" height="26" rx="13" fill="${fill}"/><text class="m" x="${(left + w / 2).toFixed(1)}" y="${(top + 17.5).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="${tc}">${esc(text)}</text>`;
}
const endDot = (x, y, c, r = 5.5) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="#fff" stroke="${c}" stroke-width="3"/>`;

/* ================================================================ Hauptdiagramm (Übersicht) */
function range() {
  const D = data(), now = todayT();
  if (D.first == null) return null;
  const yrs = {"1j": 1, "3j": 3, "5j": 5, "10j": 10}[UI.range];
  let t0 = yrs ? Math.max(D.first, now - yrs * YEAR) : D.first;
  if (now - t0 < 45 * DAY) t0 = Math.min(t0, now - 45 * DAY);
  const planned = Math.max(...D.I.concat(D.F).map(p => p.t));
  const span = Math.max(now, planned) - t0;
  const t1 = planned > now ? planned + span * .06 : now + span * .035;
  return {t0, t1, now};
}
function stations(R) {
  const D = data(); const set = new Set();
  const startT = Math.max(R.t0, D.first);
  set.add(startT);
  for (const p of D.I.concat(D.F)) if (p.t > R.t0 && p.t <= R.t1) set.add(p.t);
  return [...set].sort((a, b) => a - b);
}
let CH = null;   /* aktuelle Geometrie des Hauptdiagramms */
function mainChart(R) {
  const D = data(), {t0, t1, now} = R, g = goalCfg();
  const ser = [["b", D.I, "b"], ["f", D.F, "f"], ["n", D.I, "n"]].filter(([, arr]) => arr.length);
  let mx = 0;
  for (const [, arr, k] of ser) for (const [, v] of stepPts(arr, k, t0, t1)) mx = Math.max(mx, v);
  const showGoal = g.line && g.goal > 0 && D.I.length;
  if (showGoal) mx = Math.max(mx, g.goal);
  const {vmax, steps} = scaleY(mx);
  const X = mkX(t0, t1), Y = mkY(vmax), XN = X(now);
  let areas = "", glows = "", lines = "", futs = "", dots = "", ends = "", tags = "";
  for (const [k, arr] of ser) {
    const past = stepPts(arr, k, t0, Math.min(now, t1)).map(([t, v]) => [X(t), Y(v)]);
    const fut = now < t1 ? stepPts(arr, k, now, t1).map(([t, v]) => [X(t), Y(v)]) : [];
    const stroke = k === "n" ? `url(#mcln)` : C[k], w = k === "n" ? 3.4 : 2.4;
    if (past.length) {
      areas += `<path class="tr" data-s="${k}" data-p="area" d="${A(past)}" fill="url(#mca${k})"/>`;
      glows += `<path class="tr" data-s="${k}" data-p="glow" d="${ROUND(past)}" fill="none" stroke="${C[k]}" stroke-width="9" filter="url(#mcgl)"/>`;
      lines += `<path class="tr" data-s="${k}" data-p="line" d="${ROUND(past)}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    if (fut.length > 1) futs += `<path class="tr" data-s="${k}" data-p="fut" d="${P(fut)}" fill="none" stroke="${C[k]}" stroke-width="2" stroke-dasharray="3 4" stroke-linecap="round"/>`;
    const st = arr.filter(p => p.t >= t0 && p.t <= now);
    dots += `<g class="tr" data-s="${k}" data-p="dots">` + st.map(p => `<circle cx="${Math.max(X(p.t), GL + 4).toFixed(1)}" cy="${Y(p[k]).toFixed(1)}" r="3.6" fill="#070a12" stroke="${C[k]}" stroke-width="2"/>`).join("") + `</g>`;
    const vn = vAt(arr, now, k);
    if (vn != null && now >= t0) {
      ends += `<g class="tr" data-s="${k}" data-p="end">${endDot(XN, Y(vn), C[k], 5)}</g>`;
      tags += `<g class="tr" data-s="${k}" data-p="tag">${tag(XN, Y(vn), eur(vn), C[k], TAGTXT[k])}</g>`;
    }
  }
  let goal = "";
  if (showGoal) { const yg = Y(g.goal); goal = `<line x1="${GL}" x2="${W}" y1="${yg.toFixed(1)}" y2="${yg.toFixed(1)}" stroke="#fcd34d" stroke-opacity=".8" stroke-width="1.4" stroke-dasharray="6 5"/><text class="m" x="${GL + 4}" y="${(yg - 6).toFixed(1)}" font-size="11" font-weight="600" fill="#fcd34d">Ziel ${eur(g.goal)} ${g.basis === "b" ? "brutto" : "netto"}</text>`; }
  CH = {X, Y, t0, t1, now, st: stations(R)};
  return `<svg class="chart" id="mchart" viewBox="0 0 ${W} 202" role="img" aria-label="Verlauf von Netto, Brutto und Fixkosten. Antippen zeigt die Werte zu einem Zeitpunkt.">${defs("mc")}
${ygrid(Y, steps)}${xticks(t0, t1, X)}${goal}${areas}${glows}${lines}${futs}${dots}${ends}${tags}<g id="selg"></g>
<rect id="hit" x="${GL - 10}" y="0" width="${W - GL + 10}" height="190" fill="transparent"/></svg>`;
}
/* Hervorheben einer Linie, ohne das Diagramm neu zu zeichnen */
function applyFocus() {
  const fo = UI.focus;
  for (const el of $$("#mchart [data-s]")) {
    const k = el.dataset.s, p = el.dataset.p, on = fo === k, al = !fo;
    let op = 1, st = "";
    if (p === "area") op = al || on ? 1 : 0;
    else if (p === "glow") op = on ? .7 : al ? .32 : 0;
    else if (p === "line") { if (on) st = "stroke-width:3.8"; else if (!al) { st = "stroke-dasharray:.1 6;stroke-width:2.2"; op = .5; } }
    else if (p === "fut") op = al || on ? .75 : .3;
    else if (p === "dots") op = on ? 1 : 0;
    else if (p === "end") op = al || on ? 1 : 0;
    else if (p === "tag") op = on && !SEL ? 1 : 0;
    el.style.cssText = st + ";opacity:" + op;
  }
  for (const b of $$(".lg")) { const on = fo === b.dataset.k; b.setAttribute("aria-pressed", on ? "true" : "false"); b.classList.toggle("dim", !!fo && !on); }
}
/* Antippen / Ziehen im Diagramm */
function selectAt(clientX) {
  const svg = $("#mchart"); if (!svg || !CH || !CH.st.length) return;
  const r = svg.getBoundingClientRect(), x = (clientX - r.left) / r.width * W;
  let best = CH.st[0], bd = Infinity;
  for (const t of CH.st) { const d = Math.abs(CH.X(t) - x); if (d < bd) { bd = d; best = t; } }
  if (SEL !== best) { SEL = best; drawSel(); }
}
function drawSel() {
  const g = $("#selg"), card = $("#selc");
  if (!g) return;
  if (SEL == null || !CH) { g.innerHTML = ""; if (card) card.hidden = true; applyFocus(); return; }
  const D = data(), t = SEL, x = CH.X(t);
  const ip = at(D.I, t), fp = at(D.F, t);
  const vals = {n: ip && ip.n, b: ip && ip.b, f: fp && fp.f};
  let s = `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="8" y2="${BOT}" stroke="#fff" stroke-opacity=".55" stroke-width="1.2"/>`;
  for (const k of ["b", "f", "n"]) if (vals[k] != null) s += `<circle cx="${x.toFixed(1)}" cy="${CH.Y(vals[k]).toFixed(1)}" r="${k === "n" ? 6.5 : 5}" fill="${C[k]}" stroke="#070a12" stroke-width="2"/>`;
  g.innerHTML = s;
  const exact = D.I.find(p => p.t === t) || D.F.find(p => p.t === t);
  const src = exact ? exact.e : ip ? ip.e : fp ? fp.e : null;
  const planned = t > todayT();
  const head = exact ? "ab " + dfmt(exact.e.date) : "Stand " + my(t);
  const who = ip ? [ip.e.title, ip.e.employer].filter(Boolean).join(" · ") : "";
  const row = (k, l, v) => v == null ? "" : `<div class="l"><span><i style="background:${C[k]}"></i>${l}</span><b class="m">${eur(v)}</b></div>`;
  const frei = vals.n != null ? vals.n - (vals.f || 0) : null;
  card.innerHTML = `<button type="button" class="x" data-act="sel-close" aria-label="Schließen">×</button>
<div class="k">${head}${planned ? '<span class="tag-plan">geplant</span>' : ""}</div>${who ? `<div class="t">${esc(who)}</div>` : ""}
${row("n", "Netto", vals.n)}${row("b", "Brutto", vals.b)}${row("f", "Fixkosten", vals.f)}${frei != null && vals.f != null ? `<div class="l"><span><i style="background:var(--frei)"></i>Frei</span><b class="m pos">${eur(frei)}</b></div>` : ""}
${src && !demo ? `<button type="button" class="open" data-act="edit" data-id="${esc(src.id)}">Eintrag öffnen</button>` : ""}`;
  card.hidden = false;
  const cw = card.parentElement.clientWidth, px = x / W * cw;
  card.style.left = card.style.right = "";
  if (px > cw / 2) card.style.left = "14px"; else card.style.right = "14px";
  applyFocus();
}

/* ================================================================ Ansichten */
const ROUTES = ["uebersicht", "analyse", "eintraege", "kaufkraft", "stundenlohn", "wachstum", "brutto", "ziel", "einstellungen"];
const PARENT = {kaufkraft: "analyse", stundenlohn: "analyse", wachstum: "analyse", brutto: "analyse", ziel: "analyse", einstellungen: "uebersicht"};
const route = () => { const h = location.hash.replace(/^#\/?/, ""); return ROUTES.includes(h) ? h : "uebersicht"; };
const toggle = (key, val, a = "Brutto", b = "Netto") => `<div class="tog" role="group" aria-label="Brutto oder Netto"><button type="button" data-act="dm" data-k="${key}" data-v="b" aria-pressed="${val === "b"}">${a}</button><button type="button" data-act="dm" data-k="${key}" data-v="n" aria-pressed="${val === "n"}">${b}</button></div>`;
const backHdr = (title, sub, to = "analyse") => `<header class="back"><a href="#/${to}" class="ib g" data-act="back" aria-label="Zurück">${I_BACK}</a><div><h1>${title}</h1><div class="k14" style="margin-top:2px">${sub}</div></div></header>`;
const foot = txt => `<p class="k foot">${txt}</p>`;
const demoNote = () => demo ? "Beispieldaten" : "";

function demoBanner() {
  return demo ? `<div class="banner g"><span><b>Beispieldaten</b> · nichts davon wird gespeichert</span><button type="button" data-act="demo-off">Beenden</button></div>` : "";
}
function backupBanner() {
  if (demo || mode !== "local" || !items.some(i => i.kind !== "cfg")) return "";
  const m = readMeta(), now = Date.now();
  if (UI.snooze > now) return "";
  const last = m.lastBackup || 0, changed = (m.lastChange || 0) > last;
  if (!changed) return "";
  const age = last ? Math.floor((now - last) / DAY) : null;
  if (age != null && age < 30) return "";
  return `<div class="banner g"><span>${age == null ? "<b>Noch keine Sicherung.</b> Sichere deine Daten, damit nichts verloren geht." : `<b>Letzte Sicherung vor ${age} Tagen.</b> Es gibt neue Einträge.`}</span><span style="display:flex;gap:4px"><button type="button" data-act="backup">Sichern</button><button type="button" class="x" data-act="snooze" aria-label="Später erinnern">×</button></span></div>`;
}

function vUebersicht() {
  const D = data(), R = range();
  const hdr = `<header class="hdr"><div style="display:flex;align-items:center;gap:12px">${LOGO}<h1 style="font-size:24px;letter-spacing:-.4px">Einkommen</h1></div>
<div style="display:flex;gap:10px"><button type="button" class="ib g" data-act="priv" aria-label="${UI.priv ? "Beträge zeigen" : "Beträge verbergen"}" aria-pressed="${UI.priv}">${UI.priv ? I_EYEOFF : I_EYE}</button><a href="#/einstellungen" class="ib g" aria-label="Einstellungen">${I_SET}</a></div></header>`;
  if (!R || !D.I.length && !D.F.length) {
    return hdr + demoBanner() + `<section class="empty"><div class="hero" style="margin-top:72px"><div class="k14">Netto pro Monat · heute</div><div class="val" style="opacity:.35">– €</div></div>
<p class="k14" style="margin:28px auto 0;max-width:300px;line-height:1.55">Trag ein, was du verdienst – ab wann, brutto und netto. Jeder neue Eintrag gilt, bis der nächste kommt.</p>
<div style="display:grid;gap:12px;margin-top:28px"><button type="button" class="btn" data-act="add" data-kind="inc">Ersten Eintrag anlegen</button><button type="button" class="btn sec" data-act="demo-on">Beispieldaten ansehen</button><a class="btn sec" href="#/einstellungen">Sicherung laden</a></div></section>`;
  }
  if ((UI.focus === "f" && !D.F.length) || ((UI.focus === "n" || UI.focus === "b") && !D.I.length)) UI.focus = "";
  const now = R.now, nNow = vAt(D.I, now, "n");
  const baseT = Math.max(R.t0, D.I.length ? D.I[0].t : R.t0), nBase = vAt(D.I, baseT, "n");
  const delta = nNow != null && nBase != null ? nNow - nBase : null;
  const pill = delta != null && baseT < now - DAY ? `<span class="pill ${delta < 0 ? "down" : ""}"><span class="m">${delta < 0 ? "↓" : "↑"} ${eurD(delta)}${nBase ? " · " + pct(delta / nBase) : ""}</span></span><span class="k14">seit ${my(baseT)}</span>` : `<span class="k14">${D.I.length ? "ab " + my(D.I[0].t) : "Noch kein Einkommen eingetragen"}</span>`;
  const chip = (k, l, sw) => `<button type="button" class="lg" data-act="focus" data-k="${k}" aria-pressed="false"><i style="background:${sw}"></i>${l}</button>`;
  const chips = (D.I.length ? chip("n", "Netto", "linear-gradient(90deg,#2dd4bf,#60a5fa)") + chip("b", "Brutto", C.b) : "") + (D.F.length ? chip("f", "Fixkosten", C.f) : "");
  const rng = [["1j", "1J"], ["3j", "3J"], ["5j", "5J"], ["10j", "10J"], ["max", "Max"]].map(([v, l]) => `<button type="button" data-act="range" data-v="${v}" aria-pressed="${UI.range === v}">${l}</button>`).join("");
  return hdr + demoBanner() + backupBanner() + `
<section class="hero"><div class="k14">Netto pro Monat · heute</div><div class="val m">${eur(nNow)}</div>
<div style="display:flex;align-items:center;gap:12px;margin-top:22px;flex-wrap:wrap">${pill}</div></section>
<div class="chips">${chips}</div>
<div class="chartcard g">${mainChart(R)}<div id="selc" class="selc" hidden></div>
<div class="seg" style="margin-top:18px" role="group" aria-label="Zeitraum">${rng}</div></div>
${vJahre()}
${foot(demo ? "Beispieldaten" : "Tippe auf das Diagramm für die Werte zu einem Zeitpunkt.")}`;
}
function vJahre() {
  const Y = yearly(), years = Object.keys(Y).map(Number).sort((a, b) => b - a);
  if (!years.length) return "";
  const isB = UI.yrs === "b";
  const mx = Math.max(...years.map(y => isB ? Y[y].b : Y[y].n)) || 1;
  const rows = years.map(y => {
    const r = Y[y], tot = isB ? r.b : r.n, fx = Math.min(r.f, r.n), fr = Math.max(0, r.n - r.f), ab = isB ? Math.max(0, r.b - r.n) : 0;
    return `<div class="yr"><b style="font-weight:600">${y}</b><div class="bar" style="width:${(tot / mx * 100).toFixed(1)}%"><span style="flex:${fx};background:#e5484d"></span><span style="flex:${fr};background:#2457f5"></span><span style="flex:${ab};background:rgb(255 255 255 / .18)"></span></div><b class="m" style="text-align:right;font-weight:700">${eur(tot)}</b></div>`;
  }).join("");
  const cur = new Date().getFullYear(), part = Y[cur] && Y[cur].lastM < 11 ? `<div class="k" style="margin-top:14px">${cur}: bis einschließlich ${MONL[Y[cur].lastM]}</div>` : "";
  return `<section class="g card mt24"><div class="row"><h2 style="white-space:nowrap">Jahre im Vergleich</h2>${toggle("yrs", UI.yrs)}</div>
<div style="display:grid;gap:22px;margin-top:26px;font-size:15px">${rows}</div>${part}
<div class="k leg" style="margin-top:22px"><span><i style="background:#e5484d"></i>Fixkosten</span><span><i style="background:#2457f5"></i>Frei</span>${isB ? '<span><i style="background:rgb(255 255 255 / .3)"></i>Abzüge</span>' : ""}</div></section>`;
}

/* ---------------- Analyse */
const C_FIX = "#ff7a7a", C_FREI = "#4ade80", C_ABZ = "rgb(255 255 255 / .28)";
function nowVals() {
  const D = data(), now = todayT(), ip = at(D.I, now), fp = at(D.F, now);
  return {ip, B: ip ? ip.b : null, N: ip ? ip.n : null, F: fp ? fp.f : null, hasF: !!D.F.length};
}
function donut(size, B, N, F) {
  const Cc = 2 * Math.PI * 38, f = Math.min(F || 0, N), fr = Math.max(0, N - (F || 0)), ab = Math.max(0, B - N);
  const parts = [[f, C_FIX], [fr, C_FREI], [ab, C_ABZ]];
  let off = 0, s = `<svg viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="Brutto ${eur(B)}: Fixkosten ${pctPlain(f / B)}, frei ${pctPlain(fr / B)}, Abzüge ${pctPlain(ab / B)}" style="flex:none"><g transform="rotate(-90 50 50)" fill="none" stroke-width="10">`;
  for (const [v, c] of parts) { if (v <= 0) continue; const L = v / B * Cc; s += `<circle cx="50" cy="50" r="38" stroke="${c}" stroke-dasharray="${Math.max(.1, L - 2).toFixed(2)} ${(Cc - L + 2).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"/>`; off += L; }
  return s + `</g><text class="m" x="50" y="48" text-anchor="middle" font-weight="700" font-size="13.5" fill="#fff">${eur(B)}</text><text x="50" y="62" text-anchor="middle" font-size="9" fill="rgb(255 255 255 / .6)">brutto</text></svg>`;
}
function donutLegend(B, N, F, withPct) {
  const f = Math.min(F || 0, N), fr = Math.max(0, N - (F || 0)), ab = Math.max(0, B - N);
  const row = (l, c, v, cls = "") => `<div><div class="n"><i style="background:${c}"></i>${l}</div><b class="m ${cls}">${eur(v)}</b>${withPct ? ` <span class="k">${pctPlain(v / B)}</span>` : ""}</div>`;
  return row("Fixkosten", C_FIX, f) + row("Frei", C_FREI, fr, "pos") + row("Abzüge", "rgb(255 255 255 / .4)", ab);
}
function kaufkraft(k) {
  const D = data(), now = todayT(); if (!D.I.length) return null;
  const p0 = D.I[0], cur = at(D.I, now); if (!cur || now - p0.t < 60 * DAY || !p0[k]) return null;
  return {real: (cur[k] / CPI_NOW) / (p0[k] / cpi(p0.t)) - 1, nom: cur[k] / p0[k] - 1, price: CPI_NOW / cpi(p0.t) - 1, p0, cur};
}
const wageOf = (p, k) => p && p.h > 0 && p[k === "b" ? "wb" : "wn"] > 0 ? p[k === "b" ? "wb" : "wn"] / (p.h * 52 / 12) : null;
function growth(k) {
  const D = data(), now = todayT(); if (!D.I.length) return null;
  const p0 = D.I[0], cur = at(D.I, now); if (!cur || !p0[k]) return null;
  const span = (now - p0.t) / YEAR; if (span < .08) return null;
  return span >= 1 ? {v: (cur[k] / p0[k]) ** (1 / span) - 1, cagr: true, p0, total: cur[k] / p0[k] - 1} : {v: cur[k] / p0[k] - 1, cagr: false, p0, total: cur[k] / p0[k] - 1};
}
function vAnalyse() {
  const D = data(), {B, N, F, ip, hasF} = nowVals(), g = goalCfg();
  const hdr = `<header class="hdr" style="align-items:flex-start"><div><h1>Analyse</h1><div class="k14" style="margin-top:6px">Stand heute · Kachel antippen für Details</div></div><button type="button" class="ib g" data-act="priv" aria-label="${UI.priv ? "Beträge zeigen" : "Beträge verbergen"}" aria-pressed="${UI.priv}">${UI.priv ? I_EYEOFF : I_EYE}</button></header>`;
  if (!D.I.length) return hdr + demoBanner() + `<section class="g card mt36" style="text-align:center"><p class="k14" style="line-height:1.55;margin:0">Sobald du dein Einkommen einträgst, siehst du hier Aufteilung, Kaufkraft, Stundenlohn, Wachstum und dein Gehaltsziel.</p><button type="button" class="btn mt24" data-act="add" data-kind="inc">Eintrag anlegen</button></section>`;
  if (!B) return hdr + demoBanner() + `<section class="g card mt36" style="text-align:center"><p class="k14" style="line-height:1.55;margin:0">Aktuell gilt noch kein Einkommen – dein erster Eintrag liegt in der Zukunft. Die Auswertung startet an diesem Datum.</p></section>`;
  const kk = kaufkraft("n"), wb = wageOf(ip, "b"), gr = growth("n");
  const Yv = yearly(), ys = Object.keys(Yv).map(Number).sort((a, b) => a - b).slice(-7), ymx = Math.max(...ys.map(y => Yv[y].n / Yv[y].c)) || 1;
  const bars = ys.map((y, i) => `<i class="${i === ys.length - 1 ? "last" : ""}" style="height:${Math.max(4, Yv[y].n / Yv[y].c / ymx * 100).toFixed(0)}%"></i>`).join("");
  const cur = g.basis === "b" ? B : N, fill = g.goal ? Math.round(Math.min(1, cur / g.goal) * 20) : 0;
  const segs = Array.from({length: 20}, (_, i) => `<i class="${i < fill ? "on" : ""}"></i>`).join("");
  return hdr + demoBanner() + `
<a href="#/brutto" class="g tile mt36" style="border-radius:28px;padding:24px 22px"><div class="row"><span class="k14">Dein Brutto</span>${CHEV}</div>
<div style="display:flex;align-items:center;gap:24px;margin-top:18px">${donut(128, B, N, F)}<div class="donut-legend">${donutLegend(B, N, F, false)}</div></div>
${hasF ? "" : '<div class="k mt16">Noch keine Fixkosten eingetragen.</div>'}</a>
<div class="grid2 mt16">
<a href="#/kaufkraft" class="g tile"><div class="row"><span class="k">Kaufkraft</span>${CHEV}</div><div class="v ${kk ? (kk.real >= 0 ? "pos" : "neg") : ""}">${kk ? pct(kk.real) : "–"}</div><div class="k" style="margin-top:2px">${kk ? "inflationsbereinigt" : "ab zwei Monaten Verlauf"}</div></a>
<a href="#/stundenlohn" class="g tile"><div class="row"><span class="k">Stundenlohn</span>${CHEV}</div><div class="v m">${wb ? eur2(wb) : "–"}</div><div class="k" style="margin-top:2px">${wb ? "brutto · " + NF0.format(ip.h) + " h" : "Wochenstunden fehlen"}</div></a></div>
<a href="#/ziel" class="g tile mt16" style="padding:22px">${g.goal ? `<div class="row"><span style="font-weight:600;font-size:15px">Gehaltsziel <span class="m">${eur(g.goal)}</span></span><span style="display:flex;align-items:center;gap:8px"><b style="font-size:20px">${pctPlain(cur / g.goal)}</b>${CHEV}</span></div>
<div class="segs">${segs}</div><div class="k" style="margin-top:12px">${cur >= g.goal ? "Ziel erreicht" : `noch <span class="m">${eur(g.goal - cur)}</span> ${g.basis === "b" ? "brutto" : "netto"} pro Monat`} · antippen zum Ändern</div>` : `<div class="row"><span style="font-weight:600;font-size:15px">Gehaltsziel</span>${CHEV}</div><div class="k" style="margin-top:8px">Noch kein Ziel festgelegt – antippen zum Einrichten</div>`}</a>
<a href="#/wachstum" class="g tile mt16" style="padding:22px"><div class="row"><span style="font-weight:600;font-size:15px">${gr && !gr.cagr ? "Wachstum bisher" : "Ø Wachstum pro Jahr"}</span><span style="display:flex;align-items:center;gap:8px"><b style="font-size:20px;white-space:nowrap" class="${gr ? (gr.v >= 0 ? "pos" : "neg") : ""}">${gr ? pct(gr.v, 1) : "–"}</b>${CHEV}</span></div>
<div class="minibars">${bars}</div><div class="k" style="display:flex;justify-content:space-between;margin-top:8px"><span>${ys[0] || ""}</span><span>${ys.length > 1 ? ys[ys.length - 1] : ""}</span></div></a>
${foot(demoNote())}`;
}

/* ---------------- Detailseiten */
function vKaufkraft() {
  const k = UI.dm.kaufkraft, D = data(), kk = kaufkraft(k), lab = k === "b" ? "Brutto" : "Netto";
  let body = backHdr("Kaufkraft", "Was dein Einkommen heute wirklich wert ist");
  body += `<section class="mt36"><div class="row"><span class="k14">${kk ? "Kaufkraft seit " + my(kk.p0.t) : "Kaufkraft"}</span>${toggle("kaufkraft", k)}</div>`;
  if (!kk) return body + `<p class="k14" style="line-height:1.55;margin-top:20px">Sobald dein erster Eintrag mindestens zwei Monate zurückliegt, siehst du hier, wie sich dein Einkommen nach Abzug der Inflation entwickelt hat.</p></section>`;
  body += `<div class="big mt16 ${kk.real >= 0 ? "pos" : "neg"}">${pct(kk.real)}</div><div class="k14" style="margin-top:12px">${lab} nominal ${pct(kk.nom)} · Preise ${pct(kk.price)}</div></section>`;
  const now = todayT(), t0 = kk.p0.t, t1 = now + (now - t0) * .04, X = mkX(t0, t1);
  const nom = stepPts(D.I, k, t0, now);
  const tsR = new Set(monthsBetween(t0, now)); tsR.add(t0); tsR.add(now); for (const p of D.I) if (p.t > t0 && p.t <= now) { tsR.add(p.t - 1); tsR.add(p.t); }
  const real = [...tsR].sort((a, b) => a - b).map(t => { const p = at(D.I, t); return p ? [t, p[k] * CPI_NOW / cpi(t)] : null; }).filter(Boolean);
  const mx = Math.max(...nom.map(p => p[1]), ...real.map(p => p[1]));
  const {vmax, steps} = scaleY(mx), Y = mkY(vmax);
  const nomP = nom.map(([t, v]) => [X(t), Y(v)]), realP = real.map(([t, v]) => [X(t), Y(v)]);
  const vN = kk.cur[k], r0 = realP[0][1];
  const svg = `<svg class="chart" viewBox="0 0 ${W} 202" role="img" aria-label="${lab} nominal und in heutiger Kaufkraft seit ${my(t0)}">${defs("kk")}${ygrid(Y, steps)}${xticks(t0, t1, X)}
<path d="${A(nomP)}" fill="url(#kkan)"/><path d="${P(realP)}" fill="none" stroke="${C.b}" stroke-opacity=".85" stroke-width="2.4" stroke-dasharray=".1 6" stroke-linecap="round"/>
<path d="${ROUND(nomP)}" fill="none" stroke="${C.n}" stroke-width="9" stroke-opacity=".5" filter="url(#kkgl)"/><path d="${ROUND(nomP)}" fill="none" stroke="url(#kkln)" stroke-width="3.8" stroke-linecap="round"/>
<text class="m" x="${GL + 2}" y="${Math.max(14, r0 - 10).toFixed(1)}" font-size="11.5" font-weight="600" fill="${C.b}">heute ${eur(real[0][1])} wert</text>${endDot(X(now), Y(vN), C.n)}${tag(X(now), Y(vN), eur(vN), C.n)}</svg>`;
  body += `<div class="k leg" style="margin-top:34px;padding:0 4px;font-size:14px"><span><i style="width:14px;height:3px;border-radius:2px;background:linear-gradient(90deg,#2dd4bf,#60a5fa)"></i>Nominal</span><span><i style="width:15px;height:0;border-radius:0;border-top:3px dotted #c7d2fe"></i>In heutiger Kaufkraft</span></div>
<div class="g chartcard" style="margin-top:12px">${svg}</div>
<div class="grid2 mt16"><section class="g tile"><div class="k">Preise seit ${my(t0)}</div><div class="v" style="font-size:24px;color:#fda4af">${pct(kk.price)}</div><div class="k" style="margin-top:2px">Verbraucherpreise</div></section>
<section class="g tile"><div class="k">Inflation 2025</div><div class="v" style="font-size:24px">2,2 %</div><div class="k" style="margin-top:2px">Jahresdurchschnitt</div></section></div>
${foot(`Basis: Verbraucherpreisindex, Destatis (2020 = 100), Stand ${CPI_LAST}${demo ? " · Beispieldaten" : ""}`)}`;
  return body;
}
function vStundenlohn() {
  const k = UI.dm.stundenlohn, D = data(), now = todayT(), cur = at(D.I, now), w = wageOf(cur, k), lab = k === "b" ? "brutto" : "netto";
  let body = backHdr("Stundenlohn", "Was eine Arbeitsstunde dir bringt");
  body += `<section class="mt36"><div class="row"><span class="k14">Pro Stunde · heute</span>${toggle("stundenlohn", k)}</div>`;
  const pts = D.I.filter(p => p.t <= now).map(p => ({t: p.t, v: wageOf(p, k), e: p.e})).filter(p => p.v);
  if (!w) {
    return body + `<p class="k14" style="line-height:1.55;margin-top:20px">${cur ? "Im aktuellen Eintrag fehlen die Wochenstunden. Trag sie ein, dann siehst du hier deinen Stundenlohn und seine Entwicklung." : "Noch kein Einkommen eingetragen."}</p>${cur && !demo ? `<button type="button" class="btn mt16" data-act="edit" data-id="${esc(cur.e.id)}">Aktuellen Eintrag öffnen</button>` : ""}</section>`;
  }
  const first = pts[0];
  body += `<div class="big mt16 m">${eur2(w)}</div><div class="k14" style="margin-top:12px">${lab} · ${NF0.format(cur.h)} h/Woche${pts.length > 1 ? ` · seit ${new Date(first.t).getFullYear()} <span class="${w >= first.v ? "pos" : "neg"}">${pct(w / first.v - 1)}</span>` : ""}</div></section>`;
  if (pts.length) {
    const t0 = Math.min(first.t, now - 45 * DAY), t1 = now + (now - t0) * .04, X = mkX(t0, t1);
    const sp = []; let v = null;
    for (const p of pts) { if (v != null) sp.push([p.t, v]); sp.push([p.t, p.v]); v = p.v; }
    sp.push([now, v]);
    const mx = Math.max(...pts.map(p => p.v)), {vmax, steps} = scaleY(mx), Y = mkY(vmax);
    const xy = sp.map(([t, vv]) => [X(t), Y(vv)]);
    let lbl = "";
    for (const p of pts.slice(0, -1)) { const x = X(p.t), y = Y(p.v); lbl += `<circle cx="${Math.max(x, GL + 4).toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="#070a12" stroke="${C.n}" stroke-width="2"/><text class="m" x="${Math.max(x, GL + 1).toFixed(1)}" y="${(y - 10).toFixed(1)}" text-anchor="${x < GL + 20 ? "start" : "middle"}">${NF2.format(p.v)}</text>`; }
    const svg = `<svg class="chart" viewBox="0 0 ${W} 202" role="img" aria-label="Stundenlohn ${lab} im Verlauf">${defs("sl")}${ygrid(Y, steps, v => NF0.format(v) + " €")}${xticks(t0, t1, X)}
<path d="${A(xy)}" fill="url(#slan)"/><path d="${ROUND(xy)}" fill="none" stroke="${C.n}" stroke-width="9" stroke-opacity=".5" filter="url(#slgl)"/><path d="${ROUND(xy)}" fill="none" stroke="url(#slln)" stroke-width="3.8" stroke-linecap="round"/>
<g font-size="11" font-weight="600" fill="#e6fffb">${lbl}</g>${endDot(X(now), Y(w), C.n)}${tag(X(now), Y(w), eur2(w), C.n)}</svg>`;
    body += `<div class="g chartcard mt36">${svg}</div>`;
  }
  let jump = null; for (let i = 1; i < pts.length; i++) { const d = pts[i].v - pts[i - 1].v; if (!jump || d > jump.d) jump = {d, e: pts[i].e}; }
  body += `<div class="grid2 mt16"><section class="g tile"><div class="k">Größter Sprung</div>${jump && jump.d > 0 ? `<div class="v pos m" style="font-size:24px">+${eur2(jump.d)}</div><div class="k" style="margin-top:2px">${esc(jump.e.note || jump.e.title || dfmt(jump.e.date))}</div>` : `<div class="v" style="font-size:24px">–</div><div class="k" style="margin-top:2px">noch kein Vergleich</div>`}</section>
<section class="g tile"><div class="k">Arbeitszeit</div><div class="v" style="font-size:24px">${NF0.format(cur.h)} h</div><div class="k" style="margin-top:2px">pro Woche, aus dem Eintrag</div></section></div>
${foot("Ohne BAföG, Kindergeld und ähnliche Leistungen · 52 Wochen ÷ 12 Monate" + (demo ? " · Beispieldaten" : ""))}`;
  return body;
}
function vWachstum() {
  const k = UI.dm.wachstum, gr = growth(k), lab = k === "b" ? "brutto" : "netto";
  let body = backHdr("Wachstum", "Wie stark dein Einkommen pro Jahr steigt");
  body += `<section class="mt36"><div class="row"><span class="k14">${gr ? (gr.cagr ? "Ø pro Jahr seit " : "Seit ") + my(gr.p0.t) : "Wachstum"}</span>${toggle("wachstum", k)}</div>`;
  if (!gr) return body + `<p class="k14" style="line-height:1.55;margin-top:20px">Sobald dein erster Eintrag etwa einen Monat zurückliegt, siehst du hier, wie stark dein Einkommen wächst.</p></section>`;
  body += `<div class="big mt16 ${gr.v >= 0 ? "pos" : "neg"}">${pct(gr.v, 1)}</div><div class="k14" style="margin-top:12px">${lab} · insgesamt ${pct(gr.total)}</div></section>`;
  const Yv = yearly(), ys = Object.keys(Yv).map(Number).sort((a, b) => a - b), avg = y => (k === "b" ? Yv[y].b : Yv[y].n) / Yv[y].c;
  const gy = ys.slice(1).map(y => ({y, g: avg(y) / avg(y - 1) - 1})).filter(o => Yv[o.y - 1]).slice(-6);
  if (gy.length) {
    const mxv = Math.max(.05, ...gy.map(o => o.g)), mnv = Math.min(0, ...gy.map(o => o.g));
    const top = 40, base = 180 - (mnv < 0 ? 40 : 0), H = base - top, Yb = v => base - v / mxv * H;
    const bw = Math.min(40, (W - GL) / gy.length * .62), gap = gy.length > 1 ? (W - GL - gy.length * bw) / (gy.length - 1) : 0;
    const best = gy.reduce((a, b) => b.g > a.g ? b : a);
    const steps = []; const st = niceStep(mxv / 2.5); for (let v = st; v < mxv * 1.02; v += st) steps.push(v);
    let s = `<svg class="chart" viewBox="0 0 ${W} 210" role="img" aria-label="Veränderung zum Vorjahr, ${lab}">${defs("wa")}` + ygrid(Yb, steps, v => NF0.format(Math.round(v * 100)) + " %", GL, base);
    gy.forEach((o, i) => {
      const x = GL + (gy.length > 1 ? i * (bw + gap) : (W - GL - bw) / 2), y = o.g >= 0 ? Yb(o.g) : base, h = Math.max(3, Math.abs(Yb(o.g) - base));
      const isBest = o === best && o.g > 0;
      if (isBest) s += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="#5eead4" opacity=".45" filter="url(#wagl)"/>`;
      s += `<rect x="${x.toFixed(1)}" y="${(o.g >= 0 ? base - h : base).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${isBest ? "url(#wawb)" : o.g < 0 ? "rgb(251 113 133 / .45)" : "rgb(94 234 212 / .22)"}"/>`;
      s += `<text x="${(x + bw / 2).toFixed(1)}" y="${(o.g >= 0 ? base - h - 8 : base + h + 14).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="600" fill="${isBest ? "#e6fffb" : "rgb(232 238 252 / .75)"}">${pct(o.g)}</text>`;
      s += `<text x="${(x + bw / 2).toFixed(1)}" y="${mnv < 0 ? 206 : 200}" text-anchor="middle" font-size="11.5" fill="rgb(232 238 252 / .55)">${o.y}</text>`;
    });
    body += `<div class="g chartcard mt36"><div class="k" style="padding:0 4px 12px">Veränderung zum Vorjahr, Ø pro Monat</div>${s}</svg></div>`;
    const cy = gy[gy.length - 1];
    body += `<div class="grid2 mt16"><section class="g tile"><div class="k">Bestes Jahr</div><div class="v" style="font-size:24px">${best.y}</div><div class="k pos" style="margin-top:2px">${pct(best.g, 1)}</div></section>
<section class="g tile"><div class="k">${cy.y === new Date().getFullYear() ? "Dieses Jahr" : cy.y}</div><div class="v ${cy.g >= 0 ? "pos" : "neg"}" style="font-size:24px">${pct(cy.g, 1)}</div><div class="k" style="margin-top:2px">ggü. ${cy.y - 1}</div></section></div>`;
  } else body += `<section class="g card mt36"><p class="k14" style="margin:0;line-height:1.55">Ab dem zweiten Kalenderjahr siehst du hier die Veränderung zum Vorjahr.</p></section>`;
  return body + foot(demoNote());
}
function vBrutto() {
  const {B, N, F, hasF} = nowVals();
  let body = backHdr("Dein Brutto", "Wohin dein Bruttogehalt fließt");
  if (!B) return body + `<section class="g card mt36"><p class="k14" style="margin:0">Noch kein aktuelles Einkommen eingetragen.</p></section>`;
  body += `<section class="g card mt36"><div class="k14">Heute · pro Monat</div><div style="display:flex;align-items:center;gap:24px;margin-top:16px">${donut(140, B, N, F)}<div class="donut-legend">${donutLegend(B, N, F, true)}</div></div>${hasF ? "" : '<div class="k mt16">Noch keine Fixkosten eingetragen – alles nach Abzügen zählt als frei.</div>'}</section>`;
  const Yv = yearly(), ys = Object.keys(Yv).map(Number).sort((a, b) => a - b).slice(-7);
  if (ys.length) {
    const av = y => ({b: Yv[y].b / Yv[y].c, n: Yv[y].n / Yv[y].c, f: Yv[y].f / Yv[y].c});
    const mx = Math.max(...ys.map(y => av(y).b)), {vmax, steps} = scaleY(mx, 4, 1.08), base = 184, top = 34, Y = mkY(vmax, top, base);
    const bw = Math.min(34, (W - GL) / ys.length * .62), gap = ys.length > 1 ? (W - GL - ys.length * bw) / (ys.length - 1) : 0;
    let s = `<svg class="chart" viewBox="0 0 ${W} 214" role="img" aria-label="Aufteilung des Bruttos je Jahr in Fixkosten, Frei und Abzüge">` + ygrid(Y, steps, v => eur(v), GL, base) + `<defs>`, cols = "";
    ys.forEach((y, i) => {
      const a = av(y), x = GL + (ys.length > 1 ? i * (bw + gap) : (W - GL - bw) / 2), fx = Math.min(a.f, a.n);
      s += `<clipPath id="bc${i}"><rect x="${x.toFixed(1)}" y="${Y(a.b).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base - Y(a.b) + 8).toFixed(1)}" rx="6"/></clipPath>`;
      cols += `<g clip-path="url(#bc${i})"><rect x="${x.toFixed(1)}" y="${Y(a.b).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base - Y(a.b)).toFixed(1)}" fill="#5d636e"/><rect x="${x.toFixed(1)}" y="${Y(a.n).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base - Y(a.n)).toFixed(1)}" fill="${C_FREI}"/><rect x="${x.toFixed(1)}" y="${Y(fx).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base - Y(fx)).toFixed(1)}" fill="${C_FIX}"/></g>`;
      cols += `<text class="m" x="${(x + bw / 2).toFixed(1)}" y="${(Y(a.b) - 7).toFixed(1)}" text-anchor="middle" font-size="11" fill="rgb(232 238 252 / .75)">${NF0.format(Math.round(a.b))}</text><text x="${(x + bw / 2).toFixed(1)}" y="204" text-anchor="middle" font-size="11.5" fill="rgb(232 238 252 / .55)">${y}</text>`;
    });
    body += `<section class="g card mt16" style="padding:22px 16px 16px"><div class="row" style="padding:0 4px 14px;align-items:baseline"><h2 style="font-size:16px;font-weight:600">Verlauf pro Jahr</h2><span class="k">Ø brutto pro Monat</span></div>${s}</defs>${cols}</svg>
<div class="k leg" style="margin-top:14px;padding:0 4px"><span><i style="background:${C_FIX}"></i>Fixkosten</span><span><i style="background:${C_FREI}"></i>Frei</span><span><i style="background:#5d636e"></i>Abzüge</span></div></section>`;
  }
  body += `<div class="grid2 mt16"><section class="g tile"><div class="k">Abzugsquote</div><div class="v" style="font-size:24px">${pctPlain((B - N) / B)}</div><div class="k" style="margin-top:2px">vom Brutto</div></section>
<section class="g tile"><div class="k">Fixkostenquote</div><div class="v" style="font-size:24px;color:#ffa3a3">${hasF && N ? pctPlain((F || 0) / N) : "–"}</div><div class="k" style="margin-top:2px">vom Netto</div></section></div>${foot(demoNote())}`;
  return body;
}
/* Gehaltsziel – Entwurf wird erst mit „Speichern“ übernommen */
let ZD = null;
function vZiel() {
  const g = goalCfg(), {B, N} = nowVals();
  if (!ZD) ZD = {goal: g.goal || Math.max(500, Math.ceil(((N || 2000) * 1.1) / 100) * 100), basis: g.basis, until: g.until, line: g.line};
  const cur = ZD.basis === "b" ? B : N, fill = cur != null ? Math.round(Math.min(1, cur / ZD.goal) * 20) : 0;
  const presets = [...new Set([3000, 3200, 3500, 4000, 5000, ZD.goal])].sort((a, b) => a - b).slice(0, 6);
  const segs = Array.from({length: 20}, (_, i) => `<i class="${i < fill ? "on" : ""}"></i>`).join("");
  let left = "";
  if (ZD.until && cur != null && cur < ZD.goal) { const [y, m] = ZD.until.split("-").map(Number), now = new Date(), mo = (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()); left = mo > 0 ? ` · noch ${mo} Monate bis ${MON[m - 1]} ${y}` : " · Zieldatum erreicht"; }
  return backHdr("Gehaltsziel", "Einstellungen") + `
<section class="g card mt36"><div class="k14">Dein Ziel pro Monat</div>
<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:16px"><button type="button" class="ib g" data-act="goal-step" data-v="-50" aria-label="Ziel um 50 Euro senken" style="font-size:24px;font-weight:600">−</button><div class="goalv m">${eur(ZD.goal)}</div><button type="button" class="ib g" data-act="goal-step" data-v="50" aria-label="Ziel um 50 Euro erhöhen" style="font-size:24px;font-weight:600">+</button></div>
<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:22px;justify-content:center">${presets.map(v => `<button type="button" class="chip" data-act="goal-set" data-v="${v}" aria-pressed="${v === ZD.goal}">${eur(v)}</button>`).join("")}</div>
<label class="field mt24"><span class="k14">Oder Betrag eingeben</span><input class="inp" id="goalIn" type="number" inputmode="numeric" min="0" step="50" value="${ZD.goal}"></label>
<div class="row mt24"><span class="k14">Bezieht sich auf</span>${toggle("zbasis", ZD.basis)}</div></section>
<section class="g card mt16" style="padding:22px"><div class="field"><span class="k14" id="untilL">Erreichen bis (optional)</span>
<div style="display:flex;gap:8px"><label class="inp monthf"><span>${ZD.until ? MONL[+ZD.until.slice(5) - 1] + " " + ZD.until.slice(0, 4) : "Kein Datum"}</span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="opacity:.7"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg><input id="untilIn" type="month" aria-labelledby="untilL" value="${esc(ZD.until)}"></label>
${ZD.until ? `<button type="button" class="ib g" data-act="until-clear" aria-label="Datum entfernen" style="height:48px;font-size:20px;color:var(--mut)">×</button>` : ""}</div></div>
<label class="sw mt16"><span style="font-size:15px;font-weight:600">Als Linie im Diagramm zeigen</span><input type="checkbox" id="lineIn" ${ZD.line ? "checked" : ""}></label></section>
<section class="g card mt16" style="padding:22px"><div class="row" style="align-items:baseline"><span style="font-weight:600;font-size:15px">Fortschritt heute</span><b style="font-size:20px">${cur != null ? pctPlain(cur / ZD.goal) : "–"}</b></div>
<div class="segs">${segs}</div><div class="k" style="margin-top:12px">${cur == null ? "Noch kein Einkommen eingetragen" : cur >= ZD.goal ? "Ziel erreicht" : `noch <span class="m">${eur(ZD.goal - cur)}</span> ${ZD.basis === "b" ? "brutto" : "netto"} pro Monat${left}`}</div></section>
<div style="display:grid;gap:12px;margin-top:22px"><button type="button" class="btn wide" data-act="goal-save">Ziel speichern</button>${g.goal ? `<button type="button" class="btn sec wide" data-act="goal-del">Ziel entfernen</button>` : ""}</div>
${foot(demo ? "Beispieldaten – Änderungen werden nicht gespeichert" : "")}`;
}

/* ---------------- Einträge */
function vEintraege() {
  const tab = UI.tab === "fix" ? "fix" : "inc", L = list(tab).slice().reverse(), now = todayT();
  let rows = "";
  L.forEach((e, i) => {
    const prev = L[i + 1], planned = +pd(e.date) > now;
    if (tab === "inc") {
      const t = incTot(e), d = prev ? t.n - incTot(prev).n : null;
      const meta = planned ? `${dfmt(e.date)} · <span style="color:#a5f3eb">geplant</span>` : [dfmt(e.date), esc(e.employer)].filter(Boolean).join(" · ");
      rows += `<button type="button" class="it" data-act="edit" data-id="${esc(e.id)}"><i class="dt ${planned ? "plan" : ""}"></i><div><div class="tt">${esc(e.title || (e.rows[0] && e.rows[0].name) || "Einkommen")}</div><div class="k" style="margin-top:3px">${meta}</div></div><div class="r"><b class="m">${eur(t.n)}</b><div class="k m" style="margin-top:3px;${d > 0 ? "color:#86efac" : d < 0 ? "color:#ffa3a3" : ""}">${d == null ? "Start" : eurD(d)}</div></div></button>`;
    } else {
      const s = fixTot(e), d = prev ? s - fixTot(prev) : null, names = (e.rows || []).map(r => r.name).filter(Boolean);
      rows += `<button type="button" class="it" data-act="edit" data-id="${esc(e.id)}"><i class="dt fx ${planned ? "plan" : ""}"></i><div><div class="tt">${esc(e.title || names[0] || "Fixkosten")}</div><div class="k" style="margin-top:3px">ab ${dfmt(e.date)}${planned ? ' · <span style="color:#a5f3eb">geplant</span>' : ""}</div>${names.length ? `<div class="k" style="margin-top:2px;font-size:12px">${esc(names.slice(0, 5).join(", "))}${names.length > 5 ? " …" : ""}</div>` : ""}</div><div class="r"><b class="m">${eur(s)}</b><div class="k m" style="margin-top:3px;${d > 0 ? "color:#ffa3a3" : d < 0 ? "color:#86efac" : ""}">${d == null ? "Start" : eurD(d)}</div></div></button>`;
    }
  });
  const empty = `<section class="g card" style="margin-top:20px;text-align:center"><p class="k14" style="margin:0;line-height:1.55">${tab === "inc" ? "Noch kein Einkommen eingetragen." : "Noch keine Fixkosten eingetragen. Trag ein, was jeden Monat fest abgeht – Miete, Strom, Handy, Versicherungen."}</p><button type="button" class="btn mt16" data-act="add" data-kind="${tab}">${tab === "inc" ? "Einkommen eintragen" : "Fixkosten eintragen"}</button></section>`;
  return `<header><h1>Einträge</h1><div class="k14" style="margin-top:6px">Antippen zum Bearbeiten · neueste zuerst</div></header>${demoBanner()}
<div class="tabs g" style="margin-top:32px" role="group" aria-label="Art der Einträge"><button type="button" data-act="tab" data-v="inc" aria-pressed="${tab === "inc"}">Einkommen</button><button type="button" data-act="tab" data-v="fix" aria-pressed="${tab === "fix"}">Fixkosten</button></div>
${L.length ? `<section class="g" style="margin-top:20px;border-radius:28px;padding:6px 22px">${rows}</section>` : empty}
${L.length ? foot((tab === "inc" ? "Netto pro Monat" : "Summe pro Monat") + (demo ? " · Beispieldaten" : "")) : ""}`;
}

/* ---------------- Einstellungen */
let PERSIST = null, WIPE = false;
function vEinstellungen() {
  const m = readMeta(), last = m.lastBackup, cnt = items.filter(i => i.kind !== "cfg").length;
  let prev = null; try { prev = JSON.parse(localStorage.getItem(PREV) || "null"); } catch (e) {}
  const canShare = (() => { try { return !!(navigator.canShare && navigator.canShare({files: [new File(["{}"], "x.txt", {type: "text/plain"})]})); } catch (e) { return false; } })();
  return backHdr("Einstellungen", "Daten, Darstellung, Version", "uebersicht") + `
<section class="g card mt36"><h2>Datensicherung</h2>
<p class="info" style="margin:10px 0 0">${mode === "db" ? "Diese Version läuft in Claude und speichert dort." : "Deine Daten liegen nur auf diesem Gerät. Updates der App behalten sie. Beim Deinstallieren oder Löschen der Browserdaten gehen sie verloren – speichere deshalb ab und zu eine Sicherung, z. B. in Google Drive."}</p>
<div class="k14" style="margin-top:14px">${cnt} ${cnt === 1 ? "Eintrag" : "Einträge"} · letzte Sicherung: ${last ? dfmt(ds(new Date(last))) : "noch nie"}</div>
<div style="display:grid;gap:10px;margin-top:16px"><button type="button" class="btn wide" data-act="backup" ${demo ? "disabled" : ""}>Sicherung speichern</button>
${canShare ? `<button type="button" class="btn sec wide" data-act="backup-share" ${demo ? "disabled" : ""}>Sicherung teilen (z. B. Google Drive)</button>` : ""}
<button type="button" class="btn sec wide" data-act="restore">Sicherung laden</button>
${prev && prev.items ? `<button type="button" class="btn sec wide" data-act="undo-prev">Stand vor „${esc(prev.reason || "Änderung")}“ wiederherstellen</button>` : ""}</div></section>
<section class="g card mt16"><h2>Darstellung</h2>
<label class="sw mt16"><span>Beträge verbergen</span><input type="checkbox" data-act="set-priv" ${UI.priv ? "checked" : ""}></label>
<label class="sw"><span>Hintergrund-Animation</span><input type="checkbox" data-act="set-anim" ${UI.still ? "" : "checked"}></label>
<div style="display:grid;gap:10px;margin-top:12px">${demo ? `<button type="button" class="btn sec wide" data-act="demo-off">Beispieldaten beenden</button>` : `<button type="button" class="btn sec wide" data-act="demo-on">Beispieldaten ansehen</button>`}
<button type="button" class="btn sec wide" data-act="csv" ${demo || !cnt ? "disabled" : ""}>Als CSV-Datei speichern (Excel)</button></div></section>
<section class="g card mt16"><h2>App</h2>
<div class="k14" style="margin-top:12px;line-height:1.7">Version ${VERSION} · Datenformat ${SCHEMA}<br>Offline-Speicher: <span id="persist">${PERSIST == null ? "wird geprüft …" : PERSIST ? "dauerhaft ✓" : "nicht dauerhaft – bitte die App installieren"}</span></div>
${"serviceWorker" in navigator && mode === "local" ? `<button type="button" class="btn sec wide mt16" data-act="update-check">Nach Update suchen</button>` : ""}</section>
<section class="g card mt16"><h2>Alle Daten löschen</h2><p class="info" style="margin:10px 0 0">Löscht alle Einträge und das Gehaltsziel auf diesem Gerät. Den letzten Stand kannst du danach hier noch einmal wiederherstellen.</p>
<button type="button" class="btn danger wide mt16" data-act="wipe" ${demo || !items.length ? "disabled" : ""}>${WIPE ? "Wirklich alles löschen?" : "Alle Daten löschen"}</button></section>
${foot("Einkommensverlauf · läuft offline · keine Daten verlassen dein Gerät")}`;
}

/* ================================================================ Rendern */
function render() {
  DC = null;
  const r = route(), app = $("#app");
  document.body.classList.toggle("priv", !!UI.priv);
  document.body.classList.toggle("still", !!UI.still);
  if (r !== "uebersicht") SEL = null;
  if (r !== "ziel") ZD = null;
  if (r !== "einstellungen") WIPE = false;
  const v = {uebersicht: vUebersicht, analyse: vAnalyse, eintraege: vEintraege, kaufkraft: vKaufkraft, stundenlohn: vStundenlohn, wachstum: vWachstum, brutto: vBrutto, ziel: vZiel, einstellungen: vEinstellungen}[r];
  app.innerHTML = ready ? v() : "";
  const tab = PARENT[r] || r;
  for (const a of $$("nav.main a")) { if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
  document.title = r === "uebersicht" ? "Einkommen" : {uebersicht: "Einkommen", analyse: "Analyse", eintraege: "Einträge", kaufkraft: "Kaufkraft", stundenlohn: "Stundenlohn", wachstum: "Wachstum", brutto: "Dein Brutto", ziel: "Gehaltsziel", einstellungen: "Einstellungen"}[r] + " · Einkommen";
  if (r === "uebersicht") { applyFocus(); if (SEL != null) drawSel(); }
}

/* ================================================================ Formular */
let FK = null, FID = null;
const rowHTML = (kind, r = {}) => {
  const v = x => x === null || x === undefined ? "" : esc(x);
  const num = (c, lab, val) => `<input class="inp ${c}" type="number" inputmode="decimal" step="0.01" min="0" aria-label="${lab}" value="${v(val)}">`;
  if (kind === "fix") return `<div class="frow f" data-c="${v(r.c)}"><input class="inp nm" aria-label="Posten" placeholder="z. B. Miete" value="${v(r.name)}">${num("va", "Betrag pro Monat in Euro", r.a)}<button type="button" class="x" data-act="row-del" aria-label="Zeile entfernen">×</button></div>`;
  return `<div class="frow"><input class="inp nm" aria-label="Einkunftsquelle" placeholder="z. B. Gehalt" value="${v(r.name)}">${num("vb", "Brutto pro Monat in Euro", r.b)}${num("vn", "Netto pro Monat in Euro", r.n)}<button type="button" class="x" data-act="row-del" aria-label="Zeile entfernen">×</button></div>`;
};
function openForm(kind, src, hint) {
  if (demo) { toast("Beispieldaten lassen sich nicht ändern.", "Beenden", () => { demo = false; render(); }); return; }
  FK = kind; FID = src && src.id || null;
  const isNew = !FID, inc = kind === "inc";
  const titles = [...new Set(list("inc").map(e => e.title).filter(Boolean))], emps = [...new Set(list("inc").map(e => e.employer).filter(Boolean))];
  const rows = src && src.rows && src.rows.length ? src.rows : [{}];
  $("#sheet").innerHTML = `<form class="panel" id="frm" tabindex="-1" novalidate aria-labelledby="fT">
<div class="row"><h2 id="fT">${isNew ? "Neuer Eintrag" : "Eintrag bearbeiten"}</h2><button type="button" class="ib" data-act="form-close" aria-label="Schließen" style="font-size:22px;color:var(--mut)">×</button></div>
${isNew ? `<div class="tabs g mt16" role="group" aria-label="Art"><button type="button" data-act="form-kind" data-v="inc" aria-pressed="${inc}">Einkommen</button><button type="button" data-act="form-kind" data-v="fix" aria-pressed="${!inc}">Fixkosten</button></div>` : `<div class="k14 mt8">${inc ? "Einkommen" : "Fixkosten"}</div>`}
${hint ? `<p class="info mt16" style="margin-bottom:0">${esc(hint)}</p>` : ""}
<label class="field mt16"><span class="k14">Gültig ab</span><input class="inp" id="fDate" type="date" required value="${esc(src && src.date || ds(new Date()))}"></label>
<label class="field mt16"><span class="k14">${inc ? "Tätigkeit" : "Bezeichnung (optional)"}</span><input class="inp" id="fTitle" list="dlT" placeholder="${inc ? "z. B. Projektmanager" : "z. B. Eigene Wohnung"}" value="${esc(src && src.title || "")}"></label>
${inc ? `<datalist id="dlT">${titles.map(t => `<option value="${esc(t)}">`).join("")}</datalist>
<div class="grid2 mt16" style="grid-template-columns:minmax(0,1fr) 112px;gap:10px"><label class="field"><span class="k14">Arbeitgeber</span><input class="inp" id="fEmp" list="dlE" value="${esc(src && src.employer || "")}"></label><label class="field"><span class="k14">Std./Woche</span><input class="inp" id="fHrs" type="number" inputmode="decimal" min="0" max="80" step="0.5" value="${src && nn(src.hours) != null ? src.hours : ""}"></label></div><datalist id="dlE">${emps.map(t => `<option value="${esc(t)}">`).join("")}</datalist>` : ""}
<div class="k14 mt24" style="margin-bottom:8px">${inc ? "Einkünfte pro Monat" : "Posten pro Monat"}</div>
<div class="lbls ${inc ? "" : "f"}"><span>${inc ? "Quelle" : "Posten"}</span>${inc ? "<span>Brutto €</span><span>Netto €</span>" : "<span>Betrag €</span>"}<span></span></div>
<div id="fRows" style="display:grid;gap:8px;margin-top:6px">${rows.map(r => rowHTML(kind, r)).join("")}</div>
<button type="button" class="addrow mt8" data-act="row-add">${inc ? "+ Einkunft" : "+ Posten"}</button>
<div class="sum mt16" id="fSum"></div>
<p class="info">${inc ? "Ist nur ein Wert bekannt (z. B. BAföG), reicht netto. Ein 13. Gehalt durch 12 teilen. Ein Datum in der Zukunft gilt als geplant." : "Jährliche Kosten durch 12 teilen. Dieser Eintrag ersetzt ab dem Datum alle vorherigen Fixkosten – trag also immer alle aktuellen Posten ein."}</p>
<label class="field mt16"><span class="k14">Notiz (optional)</span><input class="inp" id="fNote" placeholder="${inc ? "z. B. Gehaltserhöhung" : "z. B. Umzug"}" value="${esc(src && src.note || "")}"></label>
<div style="display:grid;gap:10px;margin-top:24px"><button type="submit" class="btn wide" id="fSave">Speichern</button>
${isNew ? "" : `<button type="button" class="btn danger wide" data-act="form-del" id="fDel">Löschen</button>`}</div></form>`;
  showSheet(); sum();
  $("#frm").focus({preventScroll: true});
}
function newForm(kind) {
  const L = list(kind), now = todayT(), past = L.filter(e => +pd(e.date) <= now), last = past[past.length - 1] || L[L.length - 1];
  if (!last) { openForm(kind, null, ""); return; }
  openForm(kind, {id: null, date: ds(new Date()), title: last.title || "", employer: last.employer || "", hours: last.hours ?? null, note: "", rows: (last.rows || []).map(r => ({...r}))},
    "Vom Stand " + dfmt(last.date) + " übernommen – ändere nur, was neu ist.");
}
function readForm() {
  const num = el => el.value === "" ? null : nn(el.value.replace(",", "."));
  const rows = $$("#fRows .frow").map(r => {
    if (FK === "fix") { const o = {name: r.querySelector(".nm").value.trim(), a: num(r.querySelector(".va"))}; if (r.dataset.c) o.c = r.dataset.c; return o; }
    return {name: r.querySelector(".nm").value.trim(), b: num(r.querySelector(".vb")), n: num(r.querySelector(".vn"))};
  }).filter(r => r.name || r.a != null || r.b != null || r.n != null);
  const o = {kind: FK, id: FID, date: $("#fDate").value, title: $("#fTitle").value.trim(), note: $("#fNote").value.trim(), rows};
  if (FK === "inc") { o.employer = $("#fEmp").value.trim(); o.hours = num($("#fHrs")); }
  return o;
}
function sum() {
  if (!FK || !$("#fSum")) return;
  const f = readForm();
  $("#fSum").textContent = FK === "fix" ? "Summe: " + eur(f.rows.reduce((a, r) => a + (r.a || 0), 0)) + " pro Monat" : (t => "Summe: " + eur(t.n) + " netto · " + eur(t.b) + " brutto pro Monat")(incTot(f));
}
async function saveForm() {
  const f = readForm();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) { toast("Bitte ein gültiges Datum wählen."); $("#fDate").focus(); return; }
  if (!f.rows.length) { toast("Bitte mindestens eine Zeile ausfüllen."); return; }
  if (f.rows.some(r => (FK === "fix" ? r.a == null : r.b == null && r.n == null))) { toast("Bitte bei jeder Zeile einen Betrag eintragen."); return; }
  if (f.rows.some(r => FK === "inc" && r.b != null && r.n != null && r.n > r.b)) { toast("Netto ist größer als Brutto – bitte prüfen."); return; }
  const doc = {id: f.id || newId(), kind: f.kind, date: f.date, title: f.title, note: f.note, rows: f.rows, ts: Date.now()};
  if (f.kind === "inc") { doc.employer = f.employer; doc.hours = f.hours; }
  $("#fSave").disabled = true;
  const ok = await put(doc);
  $("#fSave") && ($("#fSave").disabled = false);
  if (ok) { const isNew = !f.id; closeSheet(); UI.tab = f.kind; saveUI(); render(); toast(isNew ? "Eintrag gespeichert." : "Änderung gespeichert."); }
}
/* Sheet mit Android-Zurück-Geste */
function showSheet() { $("#sheet").hidden = false; document.body.style.overflow = "hidden"; if (!history.state || !history.state.sheet) history.pushState({sheet: 1}, ""); }
let CLOSING = false;
function closeSheet(fromPop) {
  if ($("#sheet").hidden) return;
  $("#sheet").hidden = true; $("#sheet").innerHTML = ""; document.body.style.overflow = ""; FK = null; FID = null;
  if (!fromPop && history.state && history.state.sheet) { CLOSING = true; history.back(); }
}
function confirmSheet(title, text, okLabel, onOk, danger) {
  $("#sheet").innerHTML = `<div class="panel" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="cT"><h2 id="cT">${esc(title)}</h2><p class="info" style="font-size:14px">${text}</p>
<div style="display:grid;gap:10px;margin-top:20px"><button type="button" class="btn wide ${danger ? "danger" : ""}" id="cOk">${esc(okLabel)}</button><button type="button" class="btn sec wide" data-act="form-close">Abbrechen</button></div></div>`;
  showSheet();
  $("#cOk").onclick = () => { closeSheet(); onOk(); };
  $("#cOk").focus();
}

/* ================================================================ Sicherung */
function payload() {
  return {app: "einkommensverlauf", schema: SCHEMA, version: VERSION, exported: new Date().toISOString(), items: items.map(i => ({...i}))};
}
function markBackup() { const m = readMeta(); m.lastBackup = Date.now(); writeMeta(m); }
function download(blob, name) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function saveBackup() {
  if (demo) return;
  const name = "Einkommen-Sicherung-" + ds(new Date()) + ".json";
  download(new Blob([JSON.stringify(payload(), null, 1)], {type: "application/json"}), name);
  markBackup(); toast("Sicherung gespeichert: " + name + " (Ordner Downloads)"); render();
}
async function shareBackup() {
  if (demo) return;
  const name = "Einkommen-Sicherung-" + ds(new Date()) + ".txt";
  const file = new File([JSON.stringify(payload(), null, 1)], name, {type: "text/plain"});
  try { await navigator.share({files: [file], title: "Einkommen-Sicherung"}); markBackup(); toast("Sicherung geteilt."); render(); }
  catch (e) { if (e && e.name !== "AbortError") { toast("Teilen hat nicht geklappt – speichere die Sicherung stattdessen."); } }
}
async function readBackupFile(file) {
  let txt = ""; try { txt = await file.text(); } catch (e) { toast("Die Datei konnte nicht gelesen werden."); return; }
  let d; try { d = JSON.parse(txt); } catch (e) { toast("Das ist keine Sicherungsdatei dieser App."); return; }
  const arr = Array.isArray(d) ? d : d && Array.isArray(d.items) ? d.items : null;
  if (!arr) { toast("Das ist keine Sicherungsdatei dieser App."); return; }
  const from = Array.isArray(d) ? 1 : nn(d.schema) || 1;
  if (from > SCHEMA) { toast("Diese Sicherung stammt aus einer neueren App-Version. Bitte zuerst die App aktualisieren."); return; }
  const docs = sanitize(migrate(arr, from));
  const ni = docs.filter(x => x.kind === "inc").length, nf = docs.filter(x => x.kind === "fix").length, hasCfg = docs.some(x => x.kind === "cfg");
  if (!docs.length) { toast("In der Datei sind keine Einträge."); return; }
  const when = !Array.isArray(d) && d.exported ? " vom " + new Date(d.exported).toLocaleDateString("de-DE") : "";
  confirmSheet("Sicherung laden?", `Die Datei${when} enthält <b>${ni}</b> Einkommens- und <b>${nf}</b> Fixkosten-Einträge${hasCfg ? " sowie das Gehaltsziel" : ""}. Gleiche Einträge werden überschrieben, alle anderen bleiben erhalten.`, "Sicherung laden", async () => {
    demo = false; snapshotPrev("Sicherung laden");
    if (await putMany(docs)) { const m = readMeta(); m.lastBackup = Math.max(m.lastBackup || 0, Date.now()); writeMeta(m); render(); toast((ni + nf) + " Einträge geladen."); }
  });
}
function csvExport() {
  const q = v => { const s = String(v ?? ""); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const num = v => nn(v) == null ? "" : NF2.format(+v);
  const lines = [["Typ", "Gültig ab", "Tätigkeit/Bezeichnung", "Arbeitgeber", "Std/Woche", "Posten", "Brutto", "Netto", "Betrag", "Notiz"].join(";")];
  for (const e of list("inc")) for (const r of e.rows || []) lines.push(["Einkommen", dfmt(e.date), e.title, e.employer, num(e.hours), r.name, num(r.b), num(r.n), "", e.note].map(q).join(";"));
  for (const e of list("fix")) for (const r of e.rows || []) lines.push(["Fixkosten", dfmt(e.date), e.title, "", "", r.name, "", "", num(r.a), e.note].map(q).join(";"));
  download(new Blob(["\ufeff" + lines.join("\r\n")], {type: "text/csv;charset=utf-8"}), "Einkommen-" + ds(new Date()) + ".csv");
  toast("CSV gespeichert (Ordner Downloads).");
}

/* ================================================================ Toast */
let tT = 0;
function toast(msg, act, fn) {
  const t = $("#toast"); t.innerHTML = "";
  const s = document.createElement("span"); s.textContent = msg; t.append(s);
  if (act) { const b = document.createElement("button"); b.type = "button"; b.textContent = act; b.onclick = () => { t.hidden = true; fn(); }; t.append(b); }
  t.hidden = false; clearTimeout(tT); tT = setTimeout(() => { t.hidden = true; }, act ? 7000 : 4500);
}

/* ================================================================ Bedienung */
document.addEventListener("click", async e => {
  const el = e.target.closest("[data-act]");
  if (SEL != null && !e.target.closest(".chartcard")) { SEL = null; drawSel(); }
  if (!el) return;
  const a = el.dataset.act;
  switch (a) {
    case "add": if (demo) { toast("Beispieldaten lassen sich nicht ändern.", "Beenden", () => { demo = false; render(); }); return; } newForm(el.dataset.kind || (route() === "eintraege" ? UI.tab : "inc")); break;
    case "edit": { const it = items.find(i => i.id === el.dataset.id); if (demo) { toast("Beispieldaten lassen sich nicht ändern."); return; } if (it) openForm(it.kind, it); break; }
    case "focus": UI.focus = UI.focus === el.dataset.k ? "" : el.dataset.k; saveUI(); applyFocus(); break;
    case "range": UI.range = el.dataset.v; SEL = null; saveUI(); render(); break;
    case "sel-close": SEL = null; drawSel(); break;
    case "dm": {
      const k = el.dataset.k, v = el.dataset.v;
      if (k === "yrs") UI.yrs = v; else if (k === "zbasis") { ZD.basis = v; } else UI.dm[k] = v;
      saveUI(); render(); break;
    }
    case "tab": UI.tab = el.dataset.v; saveUI(); render(); break;
    case "priv": UI.priv = !UI.priv; saveUI(); render(); break;
    case "demo-on": demo = true; UI.focus = ""; SEL = null; render(); if (route() === "einstellungen") location.replace("#/uebersicht"); window.scrollTo(0, 0); break;
    case "demo-off": demo = false; SEL = null; render(); break;
    case "back": if (history.length > 1 && history.state && history.state.inApp) { e.preventDefault(); history.back(); } break;
    case "goal-step": ZD.goal = Math.max(0, ZD.goal + +el.dataset.v); render(); break;
    case "goal-set": ZD.goal = +el.dataset.v; render(); break;
    case "goal-save": {
      if (demo) { toast("Beispieldaten – nichts gespeichert."); return; }
      const v = nn($("#goalIn").value); if (v != null) ZD.goal = Math.max(0, v);
      ZD.until = $("#untilIn").value || ""; ZD.line = $("#lineIn").checked;
      if (await put({id: "settings", kind: "cfg", goal: ZD.goal, basis: ZD.basis, until: ZD.until, line: ZD.line, ts: Date.now()})) { toast("Ziel gespeichert."); ZD = null; goBack("analyse"); }
      break;
    }
    case "until-clear": ZD.until = ""; render(); break;
    case "goal-del": if (await put({id: "settings", kind: "cfg", goal: 0, basis: "n", until: "", line: false, ts: Date.now()})) { toast("Ziel entfernt."); ZD = null; goBack("analyse"); } break;
    case "form-close": closeSheet(); break;
    case "form-kind": if (FK !== el.dataset.v) newForm(el.dataset.v); break;
    case "row-add": $("#fRows").insertAdjacentHTML("beforeend", rowHTML(FK, {})); $("#fRows").lastElementChild.querySelector(".nm").focus(); break;
    case "row-del": { const r = el.closest(".frow"); if ($$("#fRows .frow").length > 1) r.remove(); else r.querySelectorAll("input").forEach(i => { i.value = ""; }); sum(); break; }
    case "form-del": {
      if (!el.dataset.arm) { el.dataset.arm = "1"; el.textContent = "Wirklich löschen?"; setTimeout(() => { if (el.isConnected) { el.dataset.arm = ""; el.textContent = "Löschen"; } }, 4000); return; }
      const id = FID, old = items.find(i => i.id === id);
      closeSheet();
      if (await rm(id)) { render(); toast("Eintrag gelöscht.", "Rückgängig", async () => { if (old && await put(old)) render(); }); }
      break;
    }
    case "backup": saveBackup(); break;
    case "backup-share": shareBackup(); break;
    case "restore": $("#fileIn").click(); break;
    case "undo-prev": {
      let p = null; try { p = JSON.parse(localStorage.getItem(PREV) || "null"); } catch (e2) {}
      if (!p || !Array.isArray(p.items)) return;
      confirmSheet("Wiederherstellen?", `Damit wird der Stand vom ${new Date(p.at).toLocaleString("de-DE")} (vor „${esc(p.reason || "Änderung")}“) wiederhergestellt. Spätere Änderungen gehen dabei verloren.`, "Wiederherstellen", () => restorePrev(p));
      break;
    }
    case "csv": csvExport(); break;
    case "snooze": UI.snooze = Date.now() + 7 * DAY; saveUI(); render(); break;
    case "wipe": if (!WIPE) { WIPE = true; render(); setTimeout(() => { if (WIPE) { WIPE = false; if (route() === "einstellungen") render(); } }, 5000); return; } WIPE = false; { const snap = {items: items.slice()}; await wipeAll(); render(); toast("Alle Daten gelöscht.", "Rückgängig", () => restorePrev(snap)); } break;
    case "update-check": checkUpdate(true); break;
    case "apply-update": applyUpdate(); break;
  }
});
document.addEventListener("change", e => {
  const el = e.target;
  if (el.dataset.act === "set-priv") { UI.priv = el.checked; saveUI(); render(); }
  else if (el.dataset.act === "set-anim") { UI.still = !el.checked; saveUI(); render(); }
  else if (el.id === "untilIn" && ZD) { ZD.until = el.value || ""; render(); }
  else if (el.id === "lineIn" && ZD) { ZD.line = el.checked; }
  else if (el.id === "goalIn" && ZD) { const v = nn(el.value); if (v != null) { ZD.goal = Math.max(0, Math.round(v)); render(); } }
});
document.addEventListener("input", e => { if (e.target.closest("#fRows")) sum(); });
document.addEventListener("submit", e => { if (e.target.id === "frm") { e.preventDefault(); saveForm(); } });
$("#sheet").addEventListener("click", e => { if (e.target.id === "sheet") closeSheet(); });
$("#fileIn").addEventListener("change", e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) readBackupFile(f); });
addEventListener("keydown", e => { if (e.key === "Escape") { if (!$("#sheet").hidden) closeSheet(); else if (SEL != null) { SEL = null; drawSel(); } } });

/* Diagramm: antippen und ziehen */
let PD = null;
document.addEventListener("pointerdown", e => { if (e.target.closest("#mchart")) { PD = {x: e.clientX, y: e.clientY}; DRAG = e.pointerType === "mouse"; if (DRAG) selectAt(e.clientX); } });
document.addEventListener("pointermove", e => {
  if (!PD) return;
  if (!DRAG && Math.abs(e.clientX - PD.x) > 8 && Math.abs(e.clientX - PD.x) > Math.abs(e.clientY - PD.y)) DRAG = true;
  if (DRAG) selectAt(e.clientX);
});
document.addEventListener("pointerup", e => { if (PD && !DRAG && Math.hypot(e.clientX - PD.x, e.clientY - PD.y) < 10) selectAt(e.clientX); PD = null; DRAG = false; });
document.addEventListener("pointercancel", () => { PD = null; DRAG = false; });

/* Navigation: Unterseiten mit Zurück, Hauptreiter ohne lange Verlaufskette */
function goBack(fallback) { if (history.state && history.state.inApp) history.back(); else { history.replaceState({root: 1}, "", "#/" + fallback); render(); window.scrollTo(0, 0); } }
document.addEventListener("click", e => {
  const a = e.target.closest("a[href^='#/']"); if (!a || e.defaultPrevented) return;
  e.preventDefault();
  const to = a.getAttribute("href").slice(2), from = route();
  if (to === from) { window.scrollTo({top: 0, behavior: "smooth"}); return; }
  if (a.dataset.act === "back") { goBack(to); return; }
  const top = ["uebersicht", "analyse", "eintraege"];
  if (top.includes(to) && top.includes(from) && from !== "uebersicht") history.replaceState(history.state, "", "#/" + to);
  else history.pushState({inApp: 1}, "", "#/" + to);
  render(); window.scrollTo(0, 0);
});
addEventListener("popstate", () => {
  if (CLOSING) { CLOSING = false; return; }
  if (!$("#sheet").hidden) { closeSheet(true); return; }
  render(); window.scrollTo(0, 0);
});

/* ================================================================ Offline & Updates */
let REG = null, WAITING = null;
function showUpdate(w) {
  WAITING = w;
  $("#upd").innerHTML = `<div class="banner g" style="margin:0;background:rgb(11 44 53 / .92)"><span><b>Neue Version verfügbar.</b> Deine Daten bleiben erhalten.</span><button type="button" data-act="apply-update">Aktualisieren</button></div>`;
  $("#upd").hidden = false;
}
function applyUpdate() { if (WAITING) WAITING.postMessage("skipWaiting"); else location.reload(); }
async function checkUpdate(manual) {
  if (!REG) { if (manual) toast("Updates gibt es nur in der installierten App."); return; }
  try { await REG.update(); } catch (e) { if (manual) toast("Keine Verbindung – später nochmal versuchen."); return; }
  if (REG.waiting) showUpdate(REG.waiting); else if (manual) setTimeout(() => { if (REG.installing) toast("Update wird geladen …"); else if (!REG.waiting) toast("Du hast die neueste Version (" + VERSION + ")."); }, 1200);
}
function registerSW() {
  if (!("serviceWorker" in navigator) || location.protocol === "file:" || mode === "db" || window.claude) return;
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (reloading) return; reloading = true; location.reload(); });
  navigator.serviceWorker.register("sw.js").then(reg => {
    REG = reg;
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const w = reg.installing; if (!w) return;
      w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) showUpdate(w); });
    });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
  }).catch(() => {});
}

/* ================================================================ Start */
function stars() {
  let r = 41; const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  let s = "";
  for (let i = 0; i < 46; i++) { const y = rnd() * 78, z = (1 + rnd() * 2).toFixed(1); s += `<span style="position:absolute;left:${(rnd() * 100).toFixed(1)}%;top:${y.toFixed(1)}%;opacity:${(1 - y / 92).toFixed(2)}"><i class="st" style="width:${z}px;height:${z}px;animation-delay:${(-rnd() * 6).toFixed(2)}s"></i></span>`; }
  $("#stars").innerHTML = s;
}
async function boot() {
  stars();
  let db = null, uid = null;
  try { const c = window.claude; if (c && c.use) { db = await c.use("db"); const u = await c.use("user"); uid = u && u.id ? await u.id() : null; } } catch (e) {}
  if (db && uid) { try { col = db.collection("data/users/" + uid); } catch (e) { col = null; } }
  if (col) {
    mode = "db";
    col.onSnapshot(snap => {
      items = migrate(snap.docs.map(d => ({...d.data(), id: d.id})), 1); DC = null;
      ready = true; if ($("#sheet").hidden) render();
    }, () => { toast("Speicher gerade nicht erreichbar."); ready = true; render(); });
  } else {
    mode = "local"; items = readLocal(); ready = true; render();
    try {
      if (navigator.storage && navigator.storage.persist) {
        PERSIST = await navigator.storage.persisted();
        if (!PERSIST) PERSIST = await navigator.storage.persist();
        const el = $("#persist"); if (el) el.textContent = PERSIST ? "dauerhaft ✓" : "nicht dauerhaft – bitte die App installieren";
      }
    } catch (e) {}
    registerSW();
  }
  /* Andere Tabs/Fenster derselben App aktuell halten */
  addEventListener("storage", e => { if (e.key === KEY && mode === "local") { items = readLocal(); DC = null; if ($("#sheet").hidden) render(); } });
}
if (!history.state || history.state.sheet) history.replaceState({root: 1}, "", location.hash || "#/uebersicht");
render(); boot();
})();
