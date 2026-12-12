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

function say(text, info = false) { const m = $("message"); m.textContent = text; m.className = info ? "info" : ""; }

const KIND = { "~": ["sub", "swap"], "+": ["add", "add"], "-": ["del", "remove"] };

/** A word as per-letter spans; the letter that just changed (if any) is marked. */
function wordEl(w, prev) {
  const el = document.createElement("span"); el.className = "w";
  const kind = prev ? editKind(prev, w) : null;
  let at = -1;
  if (kind === "~" || kind === "+") { at = 0; while (at < prev.length && prev[at] === w[at]) at++; }
  [...w].forEach((c, i) => {
    const l = document.createElement("span"); l.className = "l" + (i === at ? " chg " + KIND[kind][0] : ""); l.textContent = c; el.append(l);
  });
  return el;
}

function render() {
  const strokes = path().length - 1;
  $("hole").textContent = puzzle.number; $("date").textContent = key; $("par").textContent = puzzle.par;
  $("start").textContent = puzzle.start; $("goal").textContent = puzzle.goal;
  $("current-word").textContent = current(); $("current-goal").textContent = "→ " + puzzle.goal;
  $("s-tee").textContent = puzzle.start; $("s-pin").textContent = puzzle.goal;
  $("s-strokes").textContent = strokes; $("s-par").textContent = puzzle.par;
  const ol = $("chain"); ol.replaceChildren(); ol.dataset.goal = puzzle.goal;
  path().forEach((w, i) => {
    const li = document.createElement("li");
    const kind = i ? KIND[editKind(path()[i - 1], w)] : null;
    const n = document.createElement("span"); n.className = "n"; n.textContent = i ? i : "Tee";
    const e = document.createElement("span"); e.className = "e " + (kind ? kind[0] : ""); e.textContent = kind ? kind[1] : "";
    li.append(n, wordEl(w, i ? path()[i - 1] : null), e);
    if (i === path().length - 1) li.classList.add(state.done ? "won" : "current");
    ol.append(li);
  });
  $("total").textContent = state.done ? `${strokes} strokes — ${scoreName(strokes, puzzle.par)}` : `${strokes} stroke${strokes === 1 ? "" : "s"} · par ${puzzle.par}`;
  $("undo").disabled = state.done || strokes === 0;
  $("hint").disabled = state.done;
  $("input").disabled = $("form").querySelector("button").disabled = state.done;
  $("result").hidden = !state.done;
  if (state.done) showResult();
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

function commit() { save(SAVE, state); render(); }

$("form").addEventListener("submit", e => {
  e.preventDefault();
  if (state.done) return;
  const r = checkMove(current(), $("input").value, full, path());
  if (!r.ok) { say(r.reason); $("input").classList.remove("shake"); void $("input").offsetWidth; $("input").classList.add("shake"); return; }
  state.path.push(r.word); $("input").value = "";
  if (r.word === puzzle.goal) { state.done = true; recordStats(); say(""); } else say("");
  commit(); $("input").focus();
});
$("undo").addEventListener("click", () => { if (path().length > 1 && !state.done) { state.path.pop(); say(""); commit(); } });
$("hint").addEventListener("click", () => {
  const p = hintPath(current(), puzzle.goal, friendly, full);
  if (!p || p.length < 2) return say("No route from here — try a mulligan.");
  state.hints++; say(`Caddie says: try "${p[1]}" (${p.length - 1} to go)`, true); save(SAVE, state);
});
$("reset").addEventListener("click", () => {
  if (state.done || path().length === 1 || confirm("Restart this puzzle?")) { state = { path: [puzzle.start], hints: state.done ? state.hints : state.hints, done: false }; say(""); commit(); }
});
$("share").addEventListener("click", async () => {
  const t = $("share-text").textContent;
  try { await navigator.clipboard.writeText(t); $("share").textContent = "Copied!"; } catch { $("share").textContent = "Copy failed"; }
  setTimeout(() => $("share").textContent = "Copy scorecard", 1500);
});

render();

// ---- layouts ----
const LAYOUTS = ["Classic scorecard", "Card columns", "Letter boxes", "Fairway map", "Focus", "Trail", "Leaderboard"];
function setLayout(id) {
  document.documentElement.dataset.layout = id;
  try { localStorage.setItem("oea:layout", id); } catch {}
  $("layout-name").textContent = `Layout ${id} · ${LAYOUTS[id - 1]}`;
  for (const b of $("layouts").children) b.setAttribute("aria-pressed", String(b.dataset.id === String(id)));
}
LAYOUTS.forEach((name, i) => {
  const b = document.createElement("button");
  b.type = "button"; b.dataset.id = i + 1; b.title = name; b.textContent = i + 1;
  b.addEventListener("click", () => setLayout(i + 1));
  $("layouts").append(b);
});
setLayout(document.documentElement.dataset.layout);
