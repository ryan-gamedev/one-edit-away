# Crazy Course Mode — Design Decisions

Crazy Course is a multi-rule game mode for Word Golf that layers multiple deterministic, board-visible hazards and constraints onto a single hole.

## Locked-In Rules

1. **Bunker** *(existing)*
   - One sand tile in the starting word is stuck and cannot be swapped or removed.
   - It slides along as letters are added or removed around it, and must end up in the goal word.

2. **Water Hazard** *(banned letters)*
   - A set of specific letters is out-of-bounds for the hole.
   - Words containing any banned letter cannot be played.

3. **Dogleg** *(mandatory waypoint)*
   - The player must pass through a mid-round waypoint before they are allowed to sink the pin (reach the goal word).
   - *Open detail:* Exact waypoint type (e.g., a required checkpoint letter, a target word length, or a specific intermediate word).

4. **Hot Tile** *(timed tile swap)*
   - A marked tile must be swapped out on a specific turn $X$.
   - Failing to swap that tile on turn $X$ is rejected (or blocks progress until satisfied).

5. **No Putts** *(no final swap)*
   - You cannot finish the hole with a swap.
   - The final winning stroke onto the goal word must be an **add** or a **delete**.

6. **Cart Path** *(no consecutive edits at the same index)*
   - You cannot edit the same tile index twice in a row.
   - Forces edits to move around the word between consecutive strokes.

## Next Design Questions

- **Rule stacking:** How many rules are active per hole (e.g., 2–3 hazards per daily Crazy Course hole, or rotating combinations)?
- **Dogleg waypoint format:** Checkpoint letter, word length, or specific intermediate word?
- **Solver & par calculation:** Extending the BFS/shortest-path solver in `src/domain/` to validate solvability and compute locked par under stacked rules.
- **UI & feedback:** Header hazard badges, board/keyboard indicators (e.g., greyed-out banned letters for Water Hazard, turn countdown badge on Hot Tile, waypoint indicator for Dogleg), and error messages.
