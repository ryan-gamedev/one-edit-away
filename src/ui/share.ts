import { $ } from "./dom";
import { bump, wobble } from "../feedback/fx";
import { cue, CUE } from "../feedback/cues";
import { LIVE_DAY, key } from "../state/launch";
import { S, modeName, path } from "../state/store";
import { cardBlob, renderCard } from "./card";
import { openModal } from "./modal";
import { shareUrl } from "./result";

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
  $<HTMLImageElement>("card-img").src = cardUrl;
  openModal($("cardview"));
}
export async function cardFile(): Promise<File> {
  const id = `${modeName()}:${key}:${path().join(",")}`;
  if (cardCache?.id !== id || !cardCache) {
    const cv = await renderCard(S.puzzle, path(), {
      date: $("date").textContent ?? "",
      mulligan: S.state.tb > 0,
      streak: S.state.replay || !LIVE_DAY ? 0 : (S.finalStats?.streak ?? 0),
      tag: S.state.replay ? "replay" : LIVE_DAY ? "" : "archive",
      url: shareUrl().replace(/^https?:\/\/(www\.)?/, ""),
    });
    cardCache = {
      id,
      file: new File([(await cardBlob(cv)) as Blob], `word-golf-${modeName()}-${S.puzzle.number}.png`, {
        type: "image/png",
      }),
    };
  }
  return cardCache.file;
}
$("share").addEventListener("click", async () => {
  const b = $<HTMLButtonElement>("share"),
    was = "Share";
  b.disabled = true;
  b.textContent = "Drawing…";
  cue(CUE.SHARE_TAP);
  try {
    const file = await cardFile();
    // files only: pairing a file with text makes the share sheet's Copy put the image on the clipboard twice (the card already carries the score and URL)
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      b.textContent = was;
      cue(CUE.SHARE_OK);
    } else if (navigator.clipboard?.write && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": file })]);
      b.textContent = was;
      cue(CUE.SHARE_OK);
      showCard(file, true);
    } else showCard(file);
  } catch (e) {
    const name = (e as { name?: string } | null)?.name;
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
