import { $ } from "./dom";
import { cue, CUE } from "../feedback/cues";
import { sounds } from "../feedback/sounds";
import { openModal } from "./modal";

// ---- theme: light/dark toggle. The inline script in index.html sets <html data-theme> before first paint; the choice is remembered, and until one is made we follow the OS. ----
export const osDark = matchMedia("(prefers-color-scheme:dark)");
export function applyTheme(t: "light" | "dark", saved: boolean): void {
  document.documentElement.dataset.theme = t;
  (document.querySelector("meta[name=theme-color]") as HTMLMetaElement).content = t === "dark" ? "#0b2314" : "#f4efe0";
  $("sw-dark").setAttribute("aria-checked", String(t === "dark"));
  if (saved) {
    try {
      localStorage.setItem("oea:theme", t);
    } catch {}
  }
}
applyTheme(
  document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && osDark.matches)
    ? "dark"
    : "light",
  false,
);
$("sw-dark").addEventListener("click", () => {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true);
  cue(document.documentElement.dataset.theme === "dark" ? CUE.THEME_DARK : CUE.THEME_LIGHT);
});
osDark.addEventListener?.("change", (e) => {
  let s: string | null = null;
  try {
    s = localStorage.getItem("oea:theme");
  } catch {}
  if (!s) applyTheme(e.matches ? "dark" : "light", false);
});

// ---- settings: sound and dark mode as switches (the sounds themselves live in src/sounds.js; haptics are unaffected) ----
export const syncSoundSwitch = () => $("sw-sound").setAttribute("aria-checked", String(sounds.enabled));
syncSoundSwitch();
$("sw-sound").addEventListener("click", () => {
  sounds.setEnabled(!sounds.enabled);
  syncSoundSwitch();
  cue(CUE.SOUND_ON);
});
$("settings-btn").addEventListener("click", () => {
  syncSoundSwitch();
  openModal($("settings"));
});
