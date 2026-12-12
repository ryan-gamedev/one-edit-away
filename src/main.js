import { DICTIONARY, FRIENDLY, COMMON } from "../data/words.js";
import { WordGraph, dateKey, dailyPuzzle, checkMove, editKind, hintPath, shareText, scoreName } from "./game.js";

const $ = id => document.getElementById(id);
const full = new WordGraph(DICTIONARY);
const friendly = new WordGraph(FRIENDLY);

const params = new URLSearchParams(location.search);
const key = /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") ?? "") ? params.get("date") : dateKey();
const puzzle = dailyPuzzle(key, friendly, COMMON, full);

// ---- persistence (per-day progress + lifetime stats) ----
const SAVE = "oea:day:" + key, STATS = "oea:stats";
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
let state = load(SAVE, null);
if (!state || state.path?.[0] !== puzzle.start) state = { path: [puzzle.start], hints: 0, done: false };

const path = () => state.path;
const current = () => path().at(-1);


// ---- UI state ----
let typed = "";
const MAXLEN = 7;
const KIND = { "~": ["sub", "~ swap"], "+": ["add", "+ add"], "-": ["del", "− del"] };

function tile(ch, cls = "", badge = "") {
  const t = document.createElement("span"); t.className = "t " + cls; t.textContent = ch;
  if (badge) { const b = document.createElement("i"); b.className = "badge"; b.textContent = badge; t.append(b); }
  return t;
}
const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text != null) e.textContent = text; return e; };

/**
 * One stroke row. Every row sits on the same 7-column grid, left-aligned, so letters that did not
 * change stay directly under the row above. `prev` is the word before this one (null for the tee).
 */
function rowEl(prev, w, fresh) {
  const li = document.createElement("li"); if (fresh) li.className = "fresh";
  const kind = prev ? editKind(prev, w) : null;
  let at = -1;
  if (kind) { at = 0; while (at < Math.min(prev.length, w.length) && prev[at] === w[at]) at++; }
  const lab = el("span", "lab " + (kind ? KIND[kind][0] : ""), kind ? KIND[kind][1] : "Start");

  const tiles = el("div", "tiles");
  let col = 0;
  const put = t => { t.style.gridColumn = ++col; tiles.append(t); };
  [...w].forEach((c, k) => {
    if (kind === "-" && k === at) put(tile(prev[at], "ghost"));                  // the letter that was removed
    put(k === at && kind === "~" ? tile(c, "chg sub", "~") : k === at && kind === "+" ? tile(c, "chg add", "+") : tile(c));
  });
  if (kind === "-" && at >= w.length) put(tile(prev[at], "ghost"));              // removed from the end
  li.append(lab, tiles);
  return li;
}

function renderSlot() {
  const slot = $("slot"); slot.replaceChildren();
  if (!typed) { const b = el("span", "blank", "_"); slot.append(b); return; }
  [...typed].forEach(c => slot.append(tile(c)));
}

function prompt(html, cls = "") { const p = $("prompt"); p.className = cls; p.innerHTML = html; }
function defaultPrompt() { prompt(""); }

function setWord(id, w) {   // plain text for some styles, mini tiles for others — CSS picks
  $(id).textContent = w; $(id + "-t").replaceChildren(...[...w].map(c => el("span", "mt", c)));
}
let fresh = false;   // true right after a stroke, so only the new row animates
function render() {
  const strokes = path().length - 1;
  $("hole").textContent = puzzle.number; $("date").textContent = new Date(key + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const ol = $("chain"); ol.replaceChildren();
  path().forEach((w, i, all) => ol.append(rowEl(i ? all[i - 1] : null, w, fresh && i === all.length - 1)));
  fresh = false;
  if (state.done) ol.lastElementChild.classList.add("won");
  setWord("h-tee", puzzle.start); setWord("h-pin", puzzle.goal);
  $("h-strokes").textContent = strokes; $("h-par").textContent = puzzle.par;
  $("pips").replaceChildren(...Array.from({ length: Math.max(puzzle.par, strokes) }, (_, i) => el("span", "pip" + (i < strokes ? " on" : "") + (i >= puzzle.par ? " over" : ""))));
  $("dock").classList.toggle("done", state.done);
  $("result").hidden = !state.done;
  typed = ""; renderSlot();
  if (state.done) showResult(); else defaultPrompt();
}

function recordStats() {
  const s = load(STATS, { played: 0, streak: 0, best: 0, lastDay: null, perfect: 0 });
  if (s.lastDay === key) return s;
  const prev = new Date(key + "T00:00:00"); prev.setDate(prev.getDate() - 1);
  s.streak = s.lastDay === dateKey(prev) ? s.streak + 1 : 1;
  s.best = Math.max(s.best, s.streak); s.played++; s.lastDay = key;
  if (path().length - 1 === puzzle.par) s.perfect++;
  save(STATS, s); return s;
}

function showResult() {
  const moves = path().length - 1, over = moves - puzzle.par;
  $("result-title").textContent = over === 0 ? "Par — in the hole! 🎯" : `${scoreName(moves, puzzle.par)} — holed out ⛳`;
  $("share-text").textContent = shareText(puzzle, path(), state.hints);
  const s = load(STATS, null);
  if (s) $("stats").textContent = `Played ${s.played} · Streak ${s.streak} (best ${s.best}) · Perfect ${s.perfect}`;
  tickCountdown();
}
function tickCountdown() {
  const n = new Date(), next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
  const s = Math.max(0, Math.floor((next - n) / 1000)), p = x => String(x).padStart(2, "0");
  $("countdown").textContent = `Next puzzle in ${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}
setInterval(() => { if (state.done) tickCountdown(); }, 1000);


function commit() { save(SAVE, state); render(); requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" })); }

function submit() {
  if (state.done || !typed) return;
  const r = checkMove(current(), typed, full);
  if (!r.ok) {
    prompt(r.reason, "err");
    const s = $("slot"); s.classList.remove("shake"); void s.offsetWidth; s.classList.add("shake");
    return;
  }
  state.path.push(r.word); fresh = true;
  if (r.word === puzzle.goal) { state.done = true; recordStats(); }
  commit();
}

function press(k) {
  if (state.done) return;
  if (k === "go") return submit();
  if (k === "back") typed = typed.slice(0, -1);
  else if (k === "clear") typed = "";
  else if (typed.length < MAXLEN) typed += k;
  renderSlot(); defaultPrompt();
}

// on-screen keyboard (CSS shows it only on small/touch screens)
const KB = [[..."qwertyuiop"], [..."asdfghjkl"], ["clear", ..."zxcvbnm", "back", "go"]];
const LABEL = { clear: "↰", back: "⌫", go: "GO ↵" };
for (const row of KB) {
  const r = document.createElement("div"); r.className = "r";
  for (const k of row) {
    const b = document.createElement("button"); b.type = "button"; b.dataset.k = k;
    b.textContent = LABEL[k] ?? k; b.setAttribute("aria-label", { clear: "clear", back: "backspace", go: "submit" }[k] ?? k);
    if (k === "go") b.classList.add("go"); else if (k === "clear" || k === "back") b.classList.add("wide");
    r.append(b);
  }
  $("kb").append(r);
}
$("kb").addEventListener("click", e => { const b = e.target.closest("button"); if (b) press(b.dataset.k); });

// physical keyboard
document.addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Enter") { if (e.target.closest?.("button, summary")) return; e.preventDefault(); return submit(); }
  if (e.key === "Backspace") { e.preventDefault(); return press("back"); }
  if (e.key === "Escape") return press("clear");
  if (/^[a-zA-Z]$/.test(e.key) && !e.target.closest?.("button, summary")) press(e.key.toLowerCase());
});

$("share").addEventListener("click", async () => {
  const t = $("share-text").textContent;
  try { await navigator.clipboard.writeText(t); $("share").textContent = "Copied!"; } catch { $("share").textContent = "Copy failed"; }
  setTimeout(() => $("share").textContent = "Copy scorecard", 1500);
});

// ---- style options (review only; remove once chosen) ----
const OPTS = { head: ["Bar", "Masthead", "Paper", "Awning"], hud: ["Line", "Tiles", "Stamps", "Pips"] };
function setOpt(g, id) {
  document.documentElement.dataset[g] = id;
  try { localStorage.setItem("oea:" + g, id); } catch {}
  for (const b of document.querySelectorAll(`#variants button[data-g="${g}"]`)) b.setAttribute("aria-pressed", String(b.dataset.id === String(id)));
}
for (const [g, names] of Object.entries(OPTS)) {
  const lab = el("span", "", g === "head" ? "Header" : "Tee/Pin"); $("variants").append(lab);
  names.forEach((n, i) => { const b = el("button", "", `${i + 1} · ${n}`); b.type = "button"; b.dataset.g = g; b.dataset.id = i + 1;
    b.addEventListener("click", () => setOpt(g, i + 1)); $("variants").append(b); });
  setOpt(g, document.documentElement.dataset[g]);
}

render();
