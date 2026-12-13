# Status pill messages

The pill (`#prompt`, set by `prompt()` in `src/main.js`) already has `role="status"` and `aria-live="polite"`.

**Style rule:** friendly, plain words, a short phrase, sentence case, no trailing punctuation. Say what to do or what happened, in as few words as possible.

## Errors (red, `err`)

| Trigger | Text | Source |
|---|---|---|
| Enter on an empty draft | Type a word | `checkMove` |
| Non-letter key or input | Letters only, please | `checkMove`, key handler |
| Draft under 3 letters (checked before one-edit) | Needs at least 3 letters | `checkMove` |
| Draft equals the current word | Try a different word | `checkMove` |
| Draft is not exactly one edit away | Make just one edit | `checkMove` |
| Draft is not in the dictionary | Not in our word list | `checkMove` |
| Bunker: stuck tile would change | Cannot edit bunker letter | `checkBunkerMove` |
| Typing past the row width | Up to 6 letters | `press` |

## States

| State | Class | Text |
|---|---|---|
| Valid move ready | `ok` (green) | **swap** cart → card ✓ press Enter |
