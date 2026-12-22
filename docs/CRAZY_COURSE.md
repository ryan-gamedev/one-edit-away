# Back 9 Mode — Design Decisions

**Back 9** (`mode: "back9"`) is a secret beta-tester course mode for Word Golf featuring an **18-puzzle fixed course** (not a daily calendar mode) where each hole stacks **2 to 5** deterministic, board-visible rules from the 6 locked-in hazards.

## Access & Progression

- **Secret Beta Entry:** Hidden from the main Classic / Bunker mode switcher, archive, and daily history. Beta testers open it directly via `#back9` (or `#back9&hole=1`..`18`, `#back-9`, or `?mode=back9`).
- **18-Hole Course:** Holes `#1` through `#18` escalate smoothly from 2 rules (Holes 1–5) → 3 rules (Holes 6–11) → 4 rules (Holes 12–15) → 5 rules (Holes 16–18).
- **Persistence:** Saved per hole (`oea:back9:hole:1`..`18` and `oea:back9:cur`) across days without touching daily streaks or Classic/Bunker history.

## Locked-In Rules

1. **Bunker** (`bunker`) *(existing)*
   - One sand tile in `start` is stuck and cannot be swapped or removed.
   - It slides along as letters are added or removed around it, and must end up in `goal`.

2. **Water Hazard** (`water`) *(banned letters)*
   - A set of specific letters is out-of-bounds for the hole.
   - Words containing any banned letter cannot be played.

3. **Dogleg** (`dogleg`) *(checkpoint letter)*
   - A single checkpoint letter (absent from `start`, `goal`, and `water`) must appear in at least one intermediate played word before the player is allowed to sink `goal`.

4. **Hot Tile** (`hot`) *(timed tile swap)*
   - A marked tile starting at `start[index]` slides across adds/deletes like a sand tile before stroke `turn` (`2` or `3`), cannot be swapped or deleted early (nor can the player hole out early), and **must be swapped (`~`) on stroke `turn`**, after which it cools off.

5. **No Putts** (`no_putts`) *(no final swap)*
   - Swaps (`~`) are allowed along the fairway, but the final winning stroke onto `goal` must be an **add** (`+`) or a **delete** (`-`).

6. **Cart Path** (`cart_path`) *(no consecutive edits at the same index)*
   - Consecutive strokes cannot edit the same 0-based `op.at` grid index (`swap(e)`, `insert(p)` in `next`, `delete(q)` in `cur`).
