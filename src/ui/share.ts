import { need } from "../domain";
import { $ } from "./dom";
import { cue, CUE } from "../feedback/cues";
import { LIVE_DAY, key } from "../state/launch";
import { modeName, path, finalStats, mulligans, replaying, puzzle } from "../state/store";
import { cardBlob, renderCard } from "./card";
import { setLabel } from "./label";
import { openModal } from "./modal";
import { roundUrl, shareUrl } from "./result";
import { track } from "../state/telemetry";

const restoreTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
export const flashLabel = (b: HTMLElement, msg: string, was: string, bad?: boolean) => {
  clearTimeout(restoreTimers.get(b)); // a second click must not let the first one's timer put a stale label back
  setLabel(b, msg, bad ? "bad" : "ok");
  restoreTimers.set(
    b,
    setTimeout(() => setLabel(b, was), 1600),
  );
};
// The scorecard image: share sheet where files are supported (phones), else copy the PNG, else download it.
export let cardCache: { id: string; file: File } | null = null,
  cardUrl: string | null = null;
export async function showCard(file: File, copied?: boolean): Promise<void> {
  $("card-note").textContent = copied
    ? "✓ Copied to your clipboard. Paste it anywhere."
    : matchMedia("(hover:hover) and (pointer:fine)").matches
      ? "Right-click the card to save or copy it."
      : "Press and hold the card (or right-click it) to save or copy it.";
  if (cardUrl) URL.revokeObjectURL(cardUrl);
  cardUrl = URL.createObjectURL(file);
  const img = $("card-img");
  img.src = cardUrl;
  await img.decode().catch(() => {}); // open on the finished picture, never on an empty box (a blob that will not decode still opens)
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

/** Share the round's link on its own: the chat app draws the preview, so there is no attachment. False = use the card. */
async function shareLink(b: HTMLElement, was: string): Promise<boolean> {
  const url = roundUrl();
  if (!url) return false;
  try {
    if (navigator.share) {
      await navigator.share({ url });
      setLabel(b, was);
    } else {
      await navigator.clipboard.writeText(url);
      flashLabel(b, "Link copied", was);
    }
    cue(CUE.SHARE_OK);
    return true;
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") {
      setLabel(b, was); // the user closed the share sheet
      return true;
    }
    return false;
  }
}

/** Attach this module's listeners to the page. Call once, at boot. */
export function initShare(): void {
  $("share").addEventListener("click", async () => {
    const b = $("share"),
      was = "Share";
    b.disabled = true;
    cue(CUE.SHARE_TAP);
    track("share");
    if (await shareLink(b, was)) {
      b.disabled = false;
      return;
    }
    setLabel(b, "Drawing…", "busy");
    try {
      const file = await cardFile();
      // the card image plus the bare link; never the ASCII score text (that stays in the result panel's copy)
      const url = shareUrl();
      if (navigator.canShare?.({ files: [file], url })) {
        await navigator.share({ files: [file], url });
        setLabel(b, was);
        cue(CUE.SHARE_OK);
      } else if (navigator.clipboard?.write && window.ClipboardItem) {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": file, "text/plain": new Blob([url], { type: "text/plain" }) }),
        ]);
        setLabel(b, was);
        cue(CUE.SHARE_OK);
        void showCard(file, true);
      } else void showCard(file);
    } catch (e) {
      const name = e instanceof Error ? e.name : "";
      if (name === "AbortError")
        setLabel(b, was); // the user closed the share sheet
      else if (name === "NotAllowedError" || name === "SecurityError") {
        setLabel(b, was);
        void showCard(await cardFile());
      } // embedded/sandboxed: no share or clipboard, so show the image to save by hand
      else {
        flashLabel(b, "Couldn't share", was, true);
        cue(CUE.SHARE_FAIL, { v: 0.6 });
      }
    }
    b.disabled = false;
  });
}
