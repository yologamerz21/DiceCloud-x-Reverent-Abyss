# TAC Roll Prompt Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Roll prompts show only the clicked stat, sit next to it, and don't dim the screen.

**Architecture:** A pure placement function decides where an anchored dialog goes. `doAction` marks action dialogs as anchored. `DialogStack` uses the function for anchored dialogs and makes the backdrop transparent while one is on top. `CheckInput` hides the Ability and Skill dropdowns when the check already names a stat.

**Tech Stack:** Meteor 2.16, Vue 2, Vuetify 2, Mocha (server run; the test file is plain JS, so it runs on the server).

**Spec:** `docs/superpowers/specs/2026-12-01-tac-roll-prompt-design.md`

## Global Constraints
- Gap between the stat and the prompt: 8 px. Window margin: 8 px.
- Only `action-dialog` is anchored. Every other dialog stays centred.
- Mark touched upstream files with `RA:` comments and add them to the `RA_FORK_CHANGES.md` hotspots.

## Review Focus
1. **A stat near the bottom of the window:** the prompt flips above the stat. (Covered by a unit test.)
2. **A stat near the left or right edge:** the prompt is clamped inside the window. (Covered by a unit test.)
3. **A prompt taller than the space both above and below:** it is pinned at the top margin, never off-screen. (Covered by a unit test.)
4. **A check with no stat:** the dropdowns still show. (Manual check.)
5. **A nested dialog opened from the roll prompt** (for example a choice): it still behaves. (Manual check.)

---

### Task 1: Placement function
**Files:** Create `app/imports/client/ui/dialogStack/anchoredDialogPosition.js` and `anchoredDialogPosition.test.js`.
**Produces:** `anchoredDialogPosition(sourceRect, dialogSize, viewport, gap = 8, margin = 8) → { left, top }`.
- `sourceRect` is `{left, top, width, height}`, `dialogSize` is `{width, height}`, `viewport` is `{width, height}`.
- The returned values are px for the dialog's top-left corner.
- The dialog is centred horizontally on the source and placed below it when it fits. Otherwise it goes above when that fits. Otherwise it is pinned at the top margin.
- The horizontal position is clamped to `[margin, viewport.width - margin - width]`.

- [ ] Write the tests: `places below and centred`, `flips above near the bottom`, `clamps at the left and right edges`, `pins to the top margin when it fits neither way`.
- [ ] Run them and see them fail (module missing).
- [ ] Implement the function.
- [ ] Run them and see them pass. Commit.

### Task 2: Anchored placement in the dialog stack
**Files:** `doAction.ts` (push `anchored: true`), `DialogStack.vue` (transparent backdrop when the top dialog is anchored; in `enter`, once the unsized dialog has laid out, set `left`/`top` from `anchoredDialogPosition` and `transform: none`; `getDialogStyle` returns no centring for anchored dialogs).
- [ ] Implement, then check in the app: an ability roll, a skill roll, an attack, a stat near the bottom of the window, and a click outside to cancel. Commit.

### Task 3: Check prompt content
**Files:** `CheckInput.vue`.
- [ ] If the initial value has an `abilityVariableName` or `skillVariableName`, hide both dropdowns and show a heading: the skill's name, otherwise the ability's name, looked up from the existing option lists. Otherwise keep the dropdowns.
- [ ] Check in the app: the ability tile, the skill tile and the modifier card. Commit.

### Task 4: Notes and final pass
- [ ] Update `RA_FORK_CHANGES.md` (UI list and hotspots). Run the server suite. Do the whole-branch review. Commit.
