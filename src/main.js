import { DICTIONARY, FRIENDLY, COMMON } from "../data/words.js";
import { WordGraph, dateKey, dailyPuzzle, checkMove, editKind, hintPath, shareText } from "./game.js";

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

function render() {
  $("puzzle-meta").textContent = `Puzzle #${puzzle.number} · ${key} · par ${puzzle.par}`;
  $("start").textContent = puzzle.start; $("goal").textContent = puzzle.goal;
  const ol = $("chain"); ol.replaceChildren();
  path().forEach((w, i) => {
    const li = document.createElement("li");
    const tag = document.createElement("span");
    const kind = i ? editKind(path()[i - 1], w) : null;
    tag.className = "tag " + (kind === "~" ? "sub" : kind === "+" ? "add" : kind === "-" ? "del" : "start");
    tag.textContent = kind === "~" ? "~" : kind === "+" ? "+" : kind === "-" ? "−" : "•";
    tag.title = kind === "~" ? "swapped a letter" : kind === "+" ? "added a letter" : kind === "-" ? "removed a letter" : "start";
    li.append(tag, w);
    if (i === path().length - 1) li.classList.add(state.done ? "won" : "current");
    ol.append(li);
  });
  const moves = path().length - 1;
  $("undo").disabled = state.done || moves === 0;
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
  $("result-title").textContent = over === 0 ? "Perfect — par! 🎯" : over < 3 ? "Solved! 🎉" : "Made it! 🧭";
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
  if (!p || p.length < 2) return say("No route from here — try Undo.");
  state.hints++; say(`Hint: try "${p[1]}" (${p.length - 1} to go)`, true); save(SAVE, state);
});
$("reset").addEventListener("click", () => {
  if (state.done || path().length === 1 || confirm("Restart this puzzle?")) { state = { path: [puzzle.start], hints: state.done ? state.hints : state.hints, done: false }; say(""); commit(); }
});
$("share").addEventListener("click", async () => {
  const t = $("share-text").textContent;
  try { await navigator.clipboard.writeText(t); $("share").textContent = "Copied!"; } catch { $("share").textContent = "Copy failed"; }
  setTimeout(() => $("share").textContent = "Copy result", 1500);
});

render();
