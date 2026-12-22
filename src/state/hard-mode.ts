import { load, save } from "./storage";

// Hard mode hides par until the round is over and takes away the mulligan tray (Undo / Restart). It is a
// preference, kept on this device, and can be flipped at any time.
const KEY = "oea:hard";
let on = load<boolean>(KEY, false) === true;

export const hardMode = (): boolean => on;

export function setHardMode(v: boolean): void {
  on = v;
  save(KEY, v);
}
