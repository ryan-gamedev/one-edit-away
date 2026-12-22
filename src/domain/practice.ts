// The practice hole offered by the tutorial: a fixed, scripted round per mode. The player follows along. Pure.
import { puzzleFromRow, type PuzzleRow } from "./rules";
import type { DayKey, Mode, Puzzle, Word } from "./types";

/** One scripted move: the only word accepted, and what the popup says before it. */
export interface PracticeStep {
  word: Word;
  title: string;
  text: string;
}

interface Script {
  row: PuzzleRow;
  steps: readonly PracticeStep[];
}

/**
 * Each route is three edits: a removal, a swap and an addition. In Bunker the H is stuck, and adding the S slides it along,
 * so it ends in a different place than it started. Back 9 has no practice hole.
 */
const SCRIPTS: Partial<Record<Mode, Script>> = {
  classic: {
    row: { start: "coat", goal: "care", par: 4 },
    steps: [
      {
        word: "cat",
        title: "Take a letter out",
        text: "Get from COAT to CARE, one edit at a time. First, remove the O.",
      },
      { word: "car", title: "Change a letter", text: "Nice. Now swap the T for an R." },
      { word: "care", title: "Add a letter", text: "One to go. Add an E on the end." },
    ],
  },
  bunker: {
    row: { start: "heat", goal: "shot", par: 4, lock: 0 },
    steps: [
      {
        word: "hat",
        title: "The sand tile is stuck",
        text: "Get from HEAT to SHOT. The H can't be changed or removed, so work around it: remove the E.",
      },
      { word: "hot", title: "Change a letter", text: "Nice. Now swap the A for an O." },
      {
        word: "shot",
        title: "Slide the sand tile",
        text: "Add an S in front. The H moves over to make room, right where the goal needs it.",
      },
    ],
  },
};

/** The practice puzzle for a mode, or null when it has none. It is number 0: no day's hole. */
export function practicePuzzle(day: DayKey, mode: Mode): Puzzle | null {
  const script = SCRIPTS[mode];
  return script ? { ...puzzleFromRow(day, mode, script.row), number: 0 } : null;
}

/** The move the script asks for after `strokes` strokes, or null when there is none. */
export const practiceStep = (mode: Mode, strokes: number): PracticeStep | null => SCRIPTS[mode]?.steps[strokes] ?? null;
