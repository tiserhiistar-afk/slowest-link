"use strict";
// Slowest Link, the page. Plain JavaScript, no libraries.

const API = "/v2/proxy/slowest-link/";
const $ = (id) => document.getElementById(id);

let W = {}, lang = "en";
let state = null;      // ports, results and settings from the NAS
let shown = null;      // the measurement in the garden
let run = null;        // { step, mbit, part } while water is running
let example = false, real = null, halted = false, note = "";

/* ---------- words and numbers ---------- */

function pickLang(wish) {
  for (const x of [wish, ...(navigator.languages || [navigator.language])].filter(Boolean)) {
    const l = x.toLowerCase();
    if (WORDS[l]) return l;
    if (l.startsWith("zh") && WORDS["zh-cn"]) return "zh-cn";
    if (WORDS[l.slice(0, 2)]) return l.slice(0, 2);
  }
  return "en";
}
function useLang(wish) {
  lang = pickLang(wish);
  W = { ...WORDS.en, ...WORDS[lang] };
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll("[data-w]")) el.textContent = t(el.dataset.w);
  $("lang").setAttribute("aria-label", t("language"));
  $("lang").replaceChildren(...Object.keys(WORDS).map((k) => new Option(WORDS[k].name, k, false, k === lang)));
}
function t(key, v = {}) {
  let s = W[key];
  if (s === undefined) return key;
  if (typeof s === "object") s = s[new Intl.PluralRules(lang).select(v.n)] ?? s.other;
  return s.replace(/\{(\w+)\}/g, (_, k) => (typeof v[k] === "number" ? num(v[k]) : v[k] ?? ""));
}
const num = (n, d = 0) => new Intl.NumberFormat(lang, { maximumFractionDigits: d }).format(n);
const pct = (x) => new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 0 }).format(x);
const unit = (n, u, d = 0) => new Intl.NumberFormat(lang, { style: "unit", unit: u, unitDisplay: "short", maximumFractionDigits: d }).format(n);
const fmtTime = (x) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(x);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Mbit/s and Gbit/s are written alike in every language but Russian.
const bits = (m) => (m >= 995 ? t("gbit", { x: num(m / 1000, m < 9950 ? 1 : 0) }) : t("mbit", { x: num(m, m < 10 ? 1 : 0) }));
const bytes = (mb) => t("mbs", { x: num(mb, mb < 10 ? 1 : 0) });
function span(s) {
  if (s < 90) return unit(Math.max(1, Math.round(s)), "second");
  const m = Math.round(s / 60);
  return m < 60 ? unit(m, "minute") : unit(Math.floor(m / 60), "hour") + (m % 60 ? " " + unit(m % 60, "minute") : "");
}
function make(tagName, text, cls) {
  const e = document.createElement(tagName);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}

/* ---------- talking to the NAS ---------- */

function cookie(name) {
  const p = encodeURIComponent(name) + "=";
  return document.cookie.split(";").map((x) => x.trim()).find((x) => x.startsWith(p))?.slice(p.length) || "";
}
const heads = () => ({ "X-Csrf-Token": cookie("X-Csrf-Token"), "Cookie": `TMSESSNAME=${cookie("TMSESSNAME")}; X-Csrf-Token=${cookie("X-Csrf-Token")};` });
async function raw(path, method = "GET", body, signal = AbortSignal.timeout(15_000)) {
  const r = await fetch(API + path, { method, signal, credentials: "include", cache: "no-store", headers: { ...heads(), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401) { halt("signedOut"); setTimeout(toLogin, 1500); throw new Error("401"); }
  if (r.status === 403) { halt("noRight"); throw new Error("403"); }
  if (!r.ok) throw new Error("no answer");
  return r;
}
async function ask(path, method, body) {
  const r = await raw(path, method, body);
  if (!(r.headers.get("Content-Type") || "").includes("json")) throw new Error("no answer");
  return r.json();
}
function toLogin() { try { window.top.location.assign("/"); } catch { window.location.assign("/"); } }
function halt(kind) {
  halted = kind !== "silent";
  $("main").hidden = true; $("blocked").hidden = false;
  $("blockedTitle").textContent = t(kind + "Title"); $("blockedText").textContent = t(kind + "Text");
  $("blockedButton").hidden = kind === "noRight";
  $("blockedButton").textContent = t(kind === "silent" ? "tryAgain" : "signIn");
  $("blockedButton").onclick = kind === "silent" ? load : toLogin;
}
async function load() {
  try {
    state = await ask("state");
    $("main").hidden = false; $("blocked").hidden = true;
    shown = state.results.at(-1) || null;
    useLang(state.settings.lang); draw();
  } catch (e) { if (!halted) halt("silent"); }
}

/* ---------- measuring ---------- */

async function pings() {
  const l = [];
  for (let i = 0; i < 14; i++) { const a = performance.now(); await raw("ping"); if (i > 1) l.push(performance.now() - a); }
  return l.sort((a, b) => a - b)[Math.floor(l.length / 2)];
}
// A cable that is pulled out or a device that falls asleep gives no error, only silence.
function patience(ms) {
  const stop = new AbortController();
  let timer, alive;
  const silence = new Promise((_, bad) => { alive = () => { clearTimeout(timer); timer = setTimeout(() => bad(new Error("silence")), ms); }; });
  alive();
  return { silence, alive, signal: stop.signal, end() { clearTimeout(timer); stop.abort(); } };
}
async function pull(sec, see) {
  const t0 = performance.now(), marks = [[0, 0]], p = patience(8000);
  let sum = 0;
  const stream = async () => {
    const reader = (await raw("down?s=" + sec, "GET", undefined, p.signal)).body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      p.alive();
      sum += value.length;
      const at = performance.now() - t0;
      if (at - marks.at(-1)[0] >= 40) { marks.push([at, sum]); see(at / sec / 1000, marks); }
    }
  };
  try { await Promise.race([p.silence, Promise.all([stream(), stream()])]); } finally { p.end(); }
  return marks;
}
// Web servers often refuse more than 1 MB at once, so the data goes in pieces.
const PIECE = 900_000;
let noise = null; // a blob: browsers send it several times faster than an array
async function push(sec, see) {
  if (!noise) { const b = new Uint8Array(PIECE); for (let i = 0; i < b.length; i += 65536) crypto.getRandomValues(b.subarray(i, i + 65536)); noise = new Blob([b]); }
  const t0 = performance.now(), marks = [[0, 0]], open = new Set();
  let sum = 0, stop = false;
  const send = () => new Promise((ok, bad) => {
    const x = new XMLHttpRequest();
    let had = 0;
    const count = (n) => { sum += n - had; had = n; const at = performance.now() - t0; if (at - marks.at(-1)[0] >= 40) { marks.push([at, sum]); see(at / sec / 1000, marks); } };
    x.open("POST", API + "up"); x.setRequestHeader("X-Csrf-Token", cookie("X-Csrf-Token")); x.setRequestHeader("Content-Type", "application/octet-stream");
    x.upload.onprogress = (e) => count(Math.min(PIECE, e.loaded));
    x.onload = () => { open.delete(x); if (x.status === 200) { count(PIECE); ok(); } else { sum -= had; bad(new Error("status " + x.status)); } };
    x.onerror = () => { open.delete(x); sum -= had; bad(new Error("broken")); };
    x.onabort = () => { open.delete(x); ok(); };
    open.add(x); x.send(noise);
  });
  const worker = async () => {
    for (let fails = 0; !stop;) {
      try { await send(); fails = 0; } catch (e) { if (++fails > 2) throw e; }
    }
  };
  const end = setTimeout(() => { stop = true; for (const x of [...open]) x.abort(); }, sec * 1000);
  try { await Promise.all(Array.from({ length: 5 }, worker)); } finally { stop = true; clearTimeout(end); for (const x of [...open]) x.abort(); }
  return marks;
}
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function disks(see) {
  let s = await ask("disk", "POST");
  while (s.running) { see((s.step === "read" ? .5 : 0) + s.part / 2, s); await wait(250); s = await ask("disk"); }
  return s;
}

async function measure(ev) {
  ev.preventDefault();
  if (run || example || !state) return;
  note = "";
  const r = { name: $("place").value.trim() || t("noName"), down: 0, up: 0, ping: 0, shake: 0, read: 0, write: 0 };
  localStorage.setItem("place", $("place").value.trim());
  const live = (step) => (part, marks) => { const m = marks.filter(([at]) => at > marks.at(-1)[0] - 700), a = m[0], b = m.at(-1); run = { step, part, mbit: b[0] > a[0] ? (b[1] - a[1]) * 8 / 1000 / (b[0] - a[0]) : run.mbit }; drawRun(); };
  try {
    run = { step: "ping", part: 0, mbit: 0 }; shown = null; draw();
    r.ping = await pings();
    const { id } = await ask("begin", "POST");
    run.step = "down"; draw();
    ({ mbit: r.down, shake: r.shake } = steady(await pull(6, live("down"))));
    run = { step: "up", part: 0, mbit: 0 }; draw();
    r.up = steady(await push(5, live("up"))).mbit;
    Object.assign(r, await ask("end?id=" + id, "POST"));
    if ($("withDisk").checked) {
      run = { step: "disk", part: 0, mbit: r.down }; draw();
      const d = await disks((part) => { run.part = part; drawRun(); });
      if (d.step === "done") { r.read = d.read; r.write = d.write; } else note = t(d.step === "space" ? "noSpace" : "diskFailed");
    }
    const done = await ask("result", "POST", r);
    state.results.push(done); shown = done;
  } catch (e) { console.warn(e.message); note = t("broken"); shown = state.results.at(-1) || null; }
  run = null;
  if (!halted) draw();
}

/* ---------- drawing ---------- */

const narrow = () => innerWidth <= 760;
let mode = null;

function drawRun() {
  $("sub").textContent = run.step === "disk" ? t("subDisk", { p: pct(run.part) }) : run.mbit ? t("subLive", { bits: bits(run.mbit), bytes: bytes(run.mbit / 8) }) : t("subWait");
  fill({ down: run.part, up: 1 - run.part, disk: 1 }[run.step] || 0);
}

function draw() {
  if (!state) return;
  mode = narrow();
  $("exampleButton").textContent = t(example ? "exampleLeave" : "exampleShow");
  $("example").hidden = !example;
  $("start").textContent = t(run ? "running" : state.results.length ? "again" : "begin");
  for (const id of ["start", "place", "withDisk"]) $(id).disabled = !!run || example;
  $("exampleButton").disabled = !!run;
  if (run) drawMeasuring(); else drawResult();
  $("details").hidden = !shown || !!run;
  drawPlaces(); drawPorts();
  $("about").textContent = t("about", { version: state.version });
}

const mainPort = () => state.ports.filter((p) => p.main && p.up).reduce((a, p) => Math.max(a, p.speed), 0);

function drawMeasuring() {
  $("headline").textContent = t("step_" + run.step);
  const port = mainPort(), way = run.step === "ping" ? 0 : run.mbit || port || 100;
  garden($("scene"), { disk: 0, port, way }, null, { disk: [t("disks")], port: [t("port"), port ? bits(port) : ""], way: [t("way")], here: [t("here")] }, run.step === "up" ? 1 : 0, run.step !== "ping" && run.step !== "disk", mode);
  $("scene").setAttribute("aria-label", t("step_" + run.step));
  drawRun();
}

function drawResult() {
  const r = shown;
  if (!r) {
    $("headline").textContent = t("headNew"); $("sub").textContent = note || t("subNew");
    const port = mainPort();
    garden($("scene"), { disk: 0, port, way: 0 }, null, { disk: [t("disks")], port: [t("port"), port ? bits(port) : ""], way: [t("way")], here: [t("here")] }, 0, false, mode);
    $("scene").setAttribute("aria-label", t("headNew"));
    return;
  }
  const j = judge(r), v = { bits: bits(r.down), port: bits(r.port || 0), step: bits(j.step || 0), read: bytes(r.read), ping: num(r.ping), core: pct(r.core), name: r.name };
  $("headline").textContent = t("head_" + j.why, v);
  // Five gigabytes are 40,000 megabits.
  $("sub").textContent = note || t("subDone", { name: r.name, down: span(40000 / r.down), up: span(40000 / (r.up || r.down)) });
  garden($("scene"), { disk: (r.read || 0) * 8, port: (r.port || 0) * PAYLOAD, way: r.down }, j.spot === "none" ? null : j.spot, {
    disk: [t("disks"), r.read ? bytes(r.read) : t("notTested")], port: [t("port"), r.port ? bits(r.port) : t("notKnown")],
    way: [t("way"), bits(r.down)], here: [r.name], core: [t("core"), pct(r.core)] }, 1, true, mode);
  $("scene").setAttribute("aria-label", t("head_" + j.why, v));

  $("help").replaceChildren(make("p", t("help_" + j.why, v)), ...j.notes.map((n) => make("p", t("note_" + n, { n: r.bad, down: bits(r.down), up: bits(r.up), write: bytes(r.write) }))));
  $("numbersTitle").textContent = t("numbersTitle", { name: r.name });
  const row = (a, small, b, c) => { const tr = make("tr"), l = make("td", a), x = make("td"); if (small) l.append(make("small", small)); x.append(make("b", b)); if (c) x.append(make("small", c)); tr.append(l, x); return tr; };
  $("numbers").replaceChildren(
    row(t("nDown"), t("nDownHelp"), bits(r.down), bytes(r.down / 8)),
    row(t("nUp"), t("nUpHelp"), bits(r.up), bytes(r.up / 8)),
    row(t("nPing"), "", t("ms", { x: num(r.ping, r.ping < 10 ? 1 : 0) })),
    row(t("nShake"), t("nShakeHelp"), pct(r.shake)),
    ...(r.read ? [row(t("nRead"), "", bytes(r.read)), row(t("nWrite"), "", bytes(r.write))] : []),
    row(t("nCore"), "", pct(r.core)), row(t("nWhen"), "", fmtTime(r.t)));
}

function drawPlaces() {
  const last = new Map();
  for (const r of state.results) { const k = r.name.toLowerCase(), o = last.get(k); last.set(k, { r, n: (o?.n || 0) + 1 }); }
  const l = [...last.values()].sort((a, b) => b.r.down - a.r.down), top = Math.max(1, ...l.map((x) => x.r.down));
  $("placesPart").hidden = !l.length || !!run;
  $("places").replaceChildren(...l.map((x) => new Option(x.r.name)));
  $("bars").replaceChildren(...l.map(({ r, n }) => {
    const li = make("li"), pick = make("button", r.name, "pick"), track = make("div", undefined, "track"), bar = make("i"), v = make("span", bits(r.down), "v"), edit = make("button", t("edit"), "edit");
    if (r.id === shown?.id) li.setAttribute("aria-current", "true");
    const j = judge(r);
    pick.append(make("small", t(j.spot === "none" ? "spot_none" : "spot_" + j.spot) + (n > 1 ? ", " + t("times", { n }) : "")));
    pick.onclick = () => { shown = r; note = ""; draw(); scrollTo({ top: 0, behavior: "smooth" }); };
    bar.style.width = Math.max(1, r.down / top * 100) + "%"; track.append(bar);
    v.append(make("small", bytes(r.down / 8)));
    edit.setAttribute("aria-label", t("editLabel", { name: r.name })); edit.disabled = example;
    edit.onclick = () => openEdit(r);
    li.append(pick, track, v, edit);
    return li;
  }));
}

function drawPorts() {
  const l = state.ports.map((p, i) => {
    const li = make("li");
    li.append(make("b", t("portName", { n: i + 1, id: p.name })), " " + (p.up ? (p.speed ? bits(p.speed) : t("notKnown")) : t("noCable")));
    const add = (key, warn, v) => li.append(make("small", t(key, v), warn ? "warn" : ""));
    if (p.up && p.main) add("portMain");
    if (p.up && p.speed && p.speed <= 100) add("portSlow", true);
    if (p.up && p.half) add("portHalf", true);
    if (p.bond) add("portBond", false, { id: p.bond });
    if (p.flaps > 4) add("portFlaps", false, { n: p.flaps });
    return li;
  });
  $("ports").replaceChildren(...(l.length ? l : [make("li", t("noPorts"))]));
}

/* ---------- names, example ---------- */

let editing = null;
function openEdit(r) {
  editing = r;
  $("editName").value = r.name; $("editWhat").textContent = fmtTime(r.t) + ", " + bits(r.down); $("editError").hidden = true;
  $("edit").showModal();
}
async function saveEdit(ev) {
  const what = ev.submitter?.value;
  if (what !== "save" && what !== "remove") return;
  ev.preventDefault();
  try {
    const { results } = what === "save" ? await ask("name", "PUT", { ID: editing.id, Name: $("editName").value.trim() || t("noName") }) : await ask("remove", "POST", { ID: editing.id });
    state.results = results; shown = results.find((x) => x.id === shown?.id) || results.at(-1) || null;
    $("edit").close(); draw();
  } catch { $("editError").textContent = t("notSaved"); $("editError").hidden = false; }
}

function toggleExample() {
  if (example) { ({ state, shown } = real); example = false; }
  else {
    real = { state, shown };
    const n = Date.now(), base = { ping: 1.2, shake: .03, read: 238, write: 205, port: 1000, core: .34, bad: 0, half: false };
    const l = [["ex_office", 938, 921, {}], ["ex_bedroom", 486, 402, { ping: 3.4, shake: .09 }], ["ex_kitchen", 214, 163, { ping: 5.1, shake: .31 }], ["ex_garden", 38, 11, { ping: 14, shake: .44 }], ["ex_tv", 94, 93, { ping: 1.6, shake: .02 }]];
    state = { ...state, results: l.map(([w, down, up, x], i) => ({ ...base, id: "x" + i, t: n - (l.length - i) * 7 * 60000, name: t(w), down, up, ...x })),
      ports: [{ name: "eth0", up: true, speed: 1000, main: true, flaps: 1 }, { name: "eth1", up: false, speed: 0, flaps: 0 }] };
    shown = state.results.at(-1); example = true;
  }
  note = ""; draw(); scrollTo(0, 0);
}

function start() {
  useLang("");
  $("place").value = localStorage.getItem("place") || "";
  $("exampleButton").onclick = () => state && !run && toggleExample();
  $("lang").onchange = async () => {
    const l = $("lang").value; useLang(l);
    if (example) { toggleExample(); toggleExample(); } else draw();
    state.settings.lang = l; if (real) real.state.settings.lang = l;
    try { await ask("settings", "PUT", { lang: l }); } catch { /* the choice still holds for this visit */ }
  };
  $("go").onsubmit = measure;
  $("editForm").onsubmit = saveEdit;
  addEventListener("resize", () => { if (state && mode !== narrow()) draw(); });
  load();
}
start();
