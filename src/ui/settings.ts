import { $, must } from "./dom";
import { done } from "../state/store";
import { cue, CUE } from "../feedback/cues";
import { sounds } from "../feedback/sounds";
import { setTelemetry, telemetryConfigured, telemetryOn } from "../state/telemetry";
import { hardMode, setHardMode } from "../state/hard-mode";
import { openModal } from "./modal";
import { renderPanels } from "./panels";
import { isReady } from "../state/game-store";
import { arrive, holdTray, moveTray } from "./hard-motion";

// ---- theme: light/dark toggle. The inline script in index.html sets <html data-theme> before first paint; the choice is remembered, and until one is made we follow the OS. ----
export const osDark = matchMedia("(prefers-color-scheme:dark)");
export function applyTheme(t: "light" | "dark", saved: boolean): void {
  document.documentElement.dataset.theme = t;
  must<HTMLMetaElement>(document, "meta[name=theme-color]").content = t === "dark" ? "#0b2314" : "#f4efe0";
  $("sw-dark").setAttribute("aria-checked", String(t === "dark"));
  if (saved) {
    try {
      localStorage.setItem("oea:theme", t);
    } catch {}
  }
}

// ---- settings: sound and dark mode as switches (the sounds themselves live in src/sounds.js; haptics are unaffected) ----
export const syncSoundSwitch = () => $("sw-sound").setAttribute("aria-checked", String(sounds.enabled));
const syncHardSwitch = () => $("sw-hard").setAttribute("aria-checked", String(hardMode()));
const syncStatsSwitch = () => $("sw-stats").setAttribute("aria-checked", String(telemetryOn()));

/** Attach this module's listeners to the page. Call once, at boot. */
export function initSettings(): void {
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

  syncSoundSwitch();

  $("sw-sound").addEventListener("click", () => {
    sounds.setEnabled(!sounds.enabled);
    syncSoundSwitch();
    cue(CUE.SOUND_ON);
  });

  syncHardSwitch();
  $("sw-hard").addEventListener("click", () => {
    const ghost = holdTray();
    setHardMode(!hardMode());
    syncHardSwitch();
    if (isReady()) {
      renderPanels(); // par and the tray appear or vanish
      moveTray(hardMode(), ghost);
      arrive(hardMode() && !done());
    }
    cue(CUE.SOUND_ON);
  });

  // the anonymous-stats switch only exists in builds that send stats
  $("sw-stats-row").hidden = $("stats-note").hidden = !telemetryConfigured();
  $("sw-stats").addEventListener("click", () => {
    setTelemetry(!telemetryOn());
    syncStatsSwitch();
    cue(CUE.SOUND_ON);
  });

  $("settings-btn").addEventListener("click", () => {
    syncSoundSwitch();
    syncHardSwitch();
    syncStatsSwitch();
    openModal($("settings"));
  });
}
