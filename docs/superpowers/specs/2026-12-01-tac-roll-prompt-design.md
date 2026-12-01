# TAC roll prompt: small, attached to the stat (design)

Date: 2026-12-01 · Size: small change · Builds on `ra/tac-colour-sweep`

## Intent

Clicking a roll (ability, skill, modifier card or attack) opens a large prompt in the middle of the screen behind a dark backdrop. The prompt also asks you to re-pick the Ability and Skill. The user wants it to work like dicecloud.com's original popup: a small box attached to the stat you clicked, which doesn't take over the screen and only rolls that stat. TAC's numeric advantage stepper (− / Advantage +N / + / reset) stays.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Only trim the prompt (hide the dropdowns, add a heading) | Smallest change, but it is still centred and still dims the screen |
| **B (chosen)** | A, plus place roll prompts next to the clicked stat with no dark backdrop | Closest to the old feel. Needs a small "anchored" option in the dialog stack, an upstream hotspot |
| C | A separate popup just for rolls, bypassing the dialog stack | Closest to the original, but it duplicates the action lifecycle and is the riskiest |

The user picked B: "that's the closest to what I wanted".

## Design

**Prompt content** (`CheckInput.vue`): when the check already names its stat (any roll started from an ability, skill or modifier tile), drop the Ability and Skill dropdowns and show the stat's name as a heading, e.g. "Weapon Mastery" or "Athletics". The stepper and the Roll hexagon are unchanged. A check that names no stat (for example a library check property left blank) still shows the dropdowns, so nothing becomes impossible to roll.

**Placement** (`doAction.ts`, `DialogStack.vue`):
- Action dialogs (every roll prompt) are pushed with `anchored: true`. All other dialogs (forms, editors, previews) keep today's centred behaviour.
- An anchored dialog still grows out of the clicked element. It then sits **just below that element, centred on it horizontally**, or **just above** it if there isn't room below. It is clamped to stay at least 8 px inside the window.
- The placement maths is a small pure function, so it can be unit-tested: `anchoredDialogPosition(sourceRect, dialogSize, viewport) → { left, top }`.
- With an anchored dialog on top, the backdrop is **transparent**. Clicking outside still cancels the roll, as now, but the sheet isn't dimmed.

**Unchanged:** the action engine, the roll maths, what is logged, other dialogs, and how prompts close. Before this change I checked that every roll button sends its stat in the right slot (ability tiles as ability; skills and modifier cards as skill), so hiding the dropdowns loses no bonus.

## Non-goals

- Bringing back the old Disadvantage/Advantage toggle (the RA stepper replaces it).
- Changing non-roll dialogs.
- Repositioning the prompt when the window is resized while it is open.

## Left to the builder

- Exact gap between the stat and the prompt (about 8 px).
- Where the anchor rule lives (a dialog flag, set by `doAction`).
- Mark each upstream file touched with an `RA:` comment and add it to the hotspots in `RA_FORK_CHANGES.md`.
