import {
  BACK9_HOLES,
  cartBlockedAt,
  doglegHazard,
  hotHazard,
  hotsOf,
  isOneEdit,
  nth,
  type HazardKind,
  type HazardSpec,
  type Puzzle,
  type StepState,
} from "../domain";
import { pop } from "../feedback/fx";
import { isReady } from "../state/game-store";
import { back9CourseSummary } from "../state/storage";
import { activeHazards, current, done, isBack9, path, puzzle, stepState } from "../state/store";
import { $, el } from "./dom";
import { syncKeyboardHazards } from "./keyboard";
import { closeModal, openModal, wireDialog } from "./modal";
import { switchMode } from "./mode-switch";

interface ChipInfo {
  kind: HazardKind;
  label: string;
  cls: string;
  brief: string;
}

let openKind: HazardKind | null = null;
let wasDoglegMet = false;
let holesDlg: HTMLDialogElement | null = null;

/** Hot Tile badge (`"2"`, `"1"`, `"!"`) for committed row `stepIdx` (where `stepIdx` strokes have been played). */
export function hotRowInfo(p: Puzzle, stepIdx: number, step: StepState): { hotAt: number[]; hotLabel: string } {
  const hot = hotHazard(p);
  if (!hot || stepIdx >= hot.turn) return { hotAt: [], hotLabel: "" };
  const left = hot.turn - (stepIdx + 1);
  return { hotAt: hotsOf(step), hotLabel: left <= 0 ? "!" : String(left) };
}

interface ChipCtx {
  p: Puzzle;
  st: StepState;
  cur: string;
  nextStroke: number;
  finished: boolean;
}

function describeChip(h: HazardSpec, { p, st, cur, nextStroke, finished }: ChipCtx): ChipInfo {
  switch (h.kind) {
    case "bunker": {
      const ch = nth(p.start, h.index).toUpperCase();
      return {
        kind: "bunker",
        label: `🏖️ Lock ${ch}`,
        cls: "hz",
        brief: `Sand tile ${ch} is stuck — build around it without swapping or deleting it.`,
      };
    }
    case "water": {
      const letters = [...h.letters].map((c) => c.toUpperCase()).join(", ");
      return {
        kind: "water",
        label: `💧 No ${letters}`,
        cls: "hz",
        brief: `Water hazard: words containing ${letters} cannot be played.`,
      };
    }
    case "dogleg": {
      const L = h.letter.toUpperCase();
      const met = st.doglegMet;
      return {
        kind: "dogleg",
        label: `${met ? "✓" : "↱"} Via ${L}`,
        cls: met ? "hz done" : "hz",
        brief: met
          ? `✓ Dogleg cleared — ${p.goal.toUpperCase()} is open!`
          : `Dogleg: play a word with ${L} before sinking ${p.goal.toUpperCase()}.`,
      };
    }
    case "hot": {
      const resolved = finished || nextStroke > h.turn;
      const urgent = !finished && nextStroke === h.turn;
      const hs = hotsOf(st);
      const hotCh = ((hs[0] !== undefined ? cur[hs[0]] : p.start[h.index]) ?? "").toUpperCase();
      return {
        kind: "hot",
        label: resolved ? "✓ Hot" : urgent ? `🔥 Swap ${hotCh} now!` : `🔥 Hot ${hotCh} · #${h.turn}`,
        cls: resolved ? "hz done" : urgent ? "hz urgent" : "hz",
        brief: resolved
          ? "✓ Hot tile swapped and cooled."
          : urgent
            ? `Hot tile ${hotCh} must be swapped to another letter on this stroke!`
            : `Hot tile ${hotCh} cannot be edited early — swap it on stroke ${h.turn}.`,
      };
    }
    case "no_putts": {
      const fringe = !finished && cur.length === p.goal.length && isOneEdit(cur, p.goal);
      return {
        kind: "no_putts",
        label: "~̸ No putt",
        cls: fringe ? "hz warn" : "hz",
        brief: `No putts: your winning stroke onto ${p.goal.toUpperCase()} must add (+) or remove (−) a letter.`,
      };
    }
    case "cart_path": {
      const blk = finished ? -1 : cartBlockedAt(st, true);
      return {
        kind: "cart_path",
        label: blk >= 0 ? `🛞 No spot ${blk + 1}` : "🛞 Cart path",
        cls: "hz",
        brief:
          blk >= 0
            ? `Cart path: spot ${blk + 1} was edited last stroke — edit a different position.`
            : "Cart path: you cannot edit the same position twice in a row.",
      };
    }
  }
}

export function collapseHazardBrief(): void {
  if (!openKind) return;
  openKind = null;
  $("hz-brief").hidden = true;
  for (const b of $("hz-pills").querySelectorAll<HTMLButtonElement>(".hz")) b.setAttribute("aria-expanded", "false");
}

function showBrief(chips: ChipInfo[], kind: HazardKind | null): void {
  const brief = $("hz-brief"),
    hit = kind ? chips.find((c) => c.kind === kind) : undefined;
  brief.hidden = !hit;
  brief.textContent = hit ? hit.brief : "";
  for (const b of $("hz-pills").querySelectorAll<HTMLButtonElement>(".hz"))
    b.setAttribute("aria-expanded", b.dataset.hz === kind ? "true" : "false");
}

let lastChips: ChipInfo[] = [];

/** Sync the sticky `#hazards` strip, HUD Dogleg indicator, goal lock state, and `#kb` water/dogleg keys. */
export function renderHazards(): void {
  const bar = $("hazards"),
    dl = $("h-dogleg"),
    to2 = $("h-to2");
  if (!isReady() || !isBack9()) {
    bar.hidden = true;
    dl.hidden = true;
    to2.hidden = true;
    openKind = null;
    wasDoglegMet = false;
    syncKeyboardHazards("", null);
    return;
  }
  const p = puzzle(),
    st = stepState(),
    cur = current(),
    nextStroke = path().length,
    finished = done(),
    hazards = activeHazards();

  bar.hidden = false;
  $("hz-holes").textContent = `Hole ${p.number}/${BACK9_HOLES} ▾`;

  lastChips = hazards.map((h) => describeChip(h, { p, st, cur, nextStroke, finished }));
  if (openKind && !lastChips.some((c) => c.kind === openKind)) openKind = null;

  $("hz-pills").replaceChildren(
    ...lastChips.map((c) => {
      const btn = el("button", c.cls, c.label);
      btn.type = "button";
      btn.dataset.hz = c.kind;
      btn.setAttribute("aria-expanded", openKind === c.kind ? "true" : "false");
      return btn;
    }),
  );
  showBrief(lastChips, openKind);

  const dogleg = doglegHazard(p);
  if (dogleg) {
    dl.hidden = false;
    to2.hidden = false;
    dl.textContent = `${st.doglegMet ? "✓" : "↱"} ${dogleg.letter.toUpperCase()}`;
    dl.classList.toggle("done", st.doglegMet);
  } else {
    dl.hidden = true;
    to2.hidden = true;
  }

  const goalEl = $("chain").querySelector<HTMLElement>("li.goal");
  if (goalEl) {
    const locked = !!dogleg && !st.doglegMet;
    goalEl.classList.toggle("dogleg-locked", locked);
    if (dogleg && st.doglegMet && !wasDoglegMet) {
      goalEl.querySelectorAll(".t").forEach((t, i) => pop(t, { delay: i * 40 }));
    }
    const np = goalEl.querySelector(".no-putt");
    if (np) {
      const fringe = !finished && cur.length === p.goal.length && isOneEdit(cur, p.goal);
      np.classList.toggle("warn", fringe);
    }
  }
  wasDoglegMet = st.doglegMet;

  const water = hazards.find((h) => h.kind === "water");
  syncKeyboardHazards(water?.letters ?? "", dogleg && !st.doglegMet ? dogleg.letter : null);
}

/** Open the 18-hole Back 9 course picker dialog (lazily created so Classic/Bunker DOM stays unchanged). */
export function openHolesModal(): void {
  if (!holesDlg) {
    holesDlg = document.createElement("dialog");
    holesDlg.className = "holes-dlg";
    holesDlg.setAttribute("aria-label", "Back 9 holes");
    const panel = el("div", "panel pd");
    panel.append(el("div", "lbl", "Back 9 · 18 Holes"), el("p", "holes-sum"), el("div", "holes-grid"));
    holesDlg.append(panel);
    document.body.append(holesDlg);
    wireDialog(holesDlg);
  }
  const sum = back9CourseSummary();
  const curHole = isReady() && isBack9() ? puzzle().number : 0;
  const diffStr = sum.diff === 0 ? "E" : sum.diff < 0 ? `−${-sum.diff}` : `+${sum.diff}`;
  const sumEl = holesDlg.querySelector<HTMLElement>(".holes-sum");
  if (sumEl) {
    sumEl.textContent = `${sum.played} / ${BACK9_HOLES} completed${sum.played ? ` · ${diffStr} vs par` : ""}`;
  }
  const grid = holesDlg.querySelector<HTMLElement>(".holes-grid");
  if (grid) {
    grid.replaceChildren(
      ...sum.holes.map((h) => {
        const card = el("button", `hole-card${h.hole === curHole ? " cur" : ""}${h.done ? " done" : ""}`);
        card.type = "button";
        const top = el("div", "hc-top");
        const diff = h.strokes !== null ? h.strokes - h.par : 0;
        const badgeCls = h.done ? (diff < 0 ? "hc-badge u" : diff > 0 ? "hc-badge o" : "hc-badge") : "hc-badge";
        const badgeTxt =
          h.strokes !== null
            ? diff === 0
              ? `${h.strokes} (E)`
              : `${h.strokes} (${diff < 0 ? `−${-diff}` : `+${diff}`})`
            : h.inProgress
              ? "In play"
              : "Play";
        top.append(el("span", "", `#${h.hole}`), el("span", badgeCls, badgeTxt));
        const words = el("div", "hc-words", `${h.start} → ${h.goal}`);
        const meta = el("div", "hc-meta", `Par ${h.par} · ${h.hazards.length} rules`);
        card.append(top, words, meta);
        card.addEventListener("click", () => {
          if (holesDlg) closeModal(holesDlg);
          switchMode("back9", h.hole);
        });
        return card;
      }),
    );
  }
  openModal(holesDlg);
}

const ALL_BACK9_RULES: readonly [string, string][] = [
  ["🏖️", "<b>Bunker</b> — One sand tile is stuck and can't be swapped or deleted."],
  ["💧", "<b>Water</b> — Banned letters cannot be used anywhere on the hole."],
  ["↱", "<b>Dogleg</b> — Use the checkpoint letter in a word before sinking the pin."],
  ["🔥", "<b>Hot tile</b> — Swap the marked tile on its countdown stroke (not early)."],
  ["~̸", "<b>No putts</b> — Win by adding or removing a letter, never by swapping."],
  ["🛞", "<b>Cart path</b> — You can't edit the same tile spot twice in a row."],
];

/** Help-slide bullet items for either the active hole's rules or the full 6-rule legend. */
export function back9SlideItems(currentOnly: boolean): readonly [string, string][] {
  if (!currentOnly || !isReady()) return ALL_BACK9_RULES;
  const p = puzzle(),
    up = (s: string) => s.toUpperCase();
  return activeHazards().map((h): [string, string] => {
    if (h.kind === "bunker")
      return ["🏖️", `<b>Bunker (${up(p.start[h.index] ?? "")})</b> — Stuck tile; build around it.`];
    if (h.kind === "water") return ["💧", `<b>Water (${[...h.letters].map(up).join(", ")})</b> — Banned letters.`];
    if (h.kind === "dogleg")
      return ["↱", `<b>Dogleg (${up(h.letter)})</b> — Play a word with ${up(h.letter)} before the pin.`];
    if (h.kind === "hot")
      return ["🔥", `<b>Hot tile (${up(p.start[h.index] ?? "")})</b> — Swap it on stroke ${h.turn}.`];
    if (h.kind === "no_putts") return ["~̸", "<b>No putts</b> — Finish with an add (+) or remove (−), not a swap."];
    return ["🛞", "<b>Cart path</b> — Don't edit the same spot two strokes in a row."];
  });
}

/** Attach listeners for the Back 9 hazard pills and hole-picker button. Call once at boot. */
export function initHazards(): void {
  $("hz-holes").addEventListener("click", openHolesModal);
  const pills = $("hz-pills");
  pills.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".hz");
    const kind = btn?.dataset.hz as HazardKind | undefined;
    if (!kind) return;
    openKind = openKind === kind ? null : kind;
    showBrief(lastChips, openKind);
  });
  pills.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse" || openKind) return;
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".hz");
    const kind = btn?.dataset.hz as HazardKind | undefined;
    if (kind) showBrief(lastChips, kind);
  });
  pills.addEventListener("pointerleave", () => {
    if (!openKind) showBrief(lastChips, null);
  });
  $("kb").addEventListener("pointerdown", collapseHazardBrief);
  document.addEventListener("keydown", (e) => {
    if (!e.metaKey && !e.ctrlKey && !e.altKey && (/^[a-zA-Z]$/.test(e.key) || e.key === "Backspace")) {
      collapseHazardBrief();
    }
  });
}
