import { need } from "../domain";
import { $ } from "./dom";
import { bump, wobble } from "../feedback/fx";
import { cue, CUE } from "../feedback/cues";
import { LIVE_DAY, key } from "../state/launch";
import { modeName, path, finalStats, mulligans, replaying, puzzle } from "../state/store";
import { cardBlob, renderCard } from "./card";
import { openModal } from "./modal";
import { shareUrl } from "./result";
import { track } from "../state/telemetry";

export const flashLabel = (b: HTMLElement, msg: string, was: string, bad?: boolean) => {
  b.textContent = msg;
  bad ? wobble(b) : bump(b, 1.08);
  setTimeout(() => (b.textContent = was), 1600);
};
// The scorecard image: share sheet where files are supported (phones), else copy the PNG, else download it.
export let cardCache: { id: string; file: File } | null = null,
  cardUrl: string | null = null;
export function showCard(file: File, copied?: boolean): void {
  $("card-note").textContent = copied
    ? "✓ Copied to your clipboard. Paste it anywhere."
    : matchMedia("(hover:hover) and (pointer:fine)").matches
      ? "Right-click the card to save or copy it."
      : "Press and hold the card (or right-click it) to save or copy it.";
  if (cardUrl) URL.revokeObjectURL(cardUrl);
  cardUrl = URL.createObjectURL(file);
  $("card-img").src = cardUrl;
  openModal($("cardview"));
}
export async function cardFile(): Promise<File> {
  const id = `${modeName()}:${key}:${path().join(",")}`;
  if (cardCache?.id !== id || !cardCache) {
    const cv = await renderCard(puzzle(), path(), {
      date: $("date").textContent ?? "",
      mulligan: mulligans() > 0,
      streak: replaying() || !LIVE_DAY ? 0 : (finalStats()?.streak ?? 0),
      tag: replaying() ? "replay" : LIVE_DAY ? "" : "archive",
      url: shareUrl().replace(/^https?:\/\/(www\.)?/, ""),
    });
    cardCache = {
      id,
      file: new File([need(await cardBlob(cv), "card image")], `word-golf-${modeName()}-${puzzle().number}.png`, {
        type: "image/png",
      }),
    };
  }
  return cardCache.file;
}

/** Attach this module's listeners to the page. Call once, at boot. */
export function initShare(): void {
  $("share").addEventListener("click", async () => {
    const b = $("share"),
      was = "Share";
    b.disabled = true;
    b.textContent = "Drawing…";
    cue(CUE.SHARE_TAP);
    track("share");
    try {
      const file = await cardFile();
      // the card image plus the bare link; never the ASCII score text (that stays in the result panel's copy)
      const url = shareUrl();
      if (navigator.canShare?.({ files: [file], url })) {
        await navigator.share({ files: [file], url });
        b.textContent = was;
        cue(CUE.SHARE_OK);
      } else if (navigator.clipboard?.write && window.ClipboardItem) {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": file, "text/plain": new Blob([url], { type: "text/plain" }) }),
        ]);
        b.textContent = was;
        cue(CUE.SHARE_OK);
        showCard(file, true);
      } else showCard(file);
    } catch (e) {
      const name = e instanceof Error ? e.name : "";
      if (name === "AbortError")
        b.textContent = was; // the user closed the share sheet
      else if (name === "NotAllowedError" || name === "SecurityError") {
        b.textContent = was;
        showCard(await cardFile());
      } // embedded/sandboxed: no share or clipboard, so show the image to save by hand
      else {
        flashLabel(b, "Couldn't share", was, true);
        cue(CUE.SHARE_FAIL, { v: 0.6 });
      }
    }
    b.disabled = false;
  });
}
