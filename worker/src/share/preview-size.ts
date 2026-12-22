// The link preview is drawn smaller than the scene it comes from: 900px is about what a phone chat bubble shows, and
// costs ~40% less CPU than 1200. After changing SCALE, run `npm run build:glyphs` (letters are baked at their final size).
import { H, W } from "./scene";

export const SCALE = 0.75;
export const PREVIEW_W = Math.round(W * SCALE),
  PREVIEW_H = Math.round(H * SCALE);
