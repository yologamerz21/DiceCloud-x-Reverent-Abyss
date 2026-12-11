# Reverent Abyss fork: changes from upstream DiceCloud

Tier 1 (branch `ra/2d10-core`, based on upstream `develop` @ `88fc9c83`) replaces the d20 core roll with the Reverent Abyss 2d10 system.

## Rules implemented

- **Core roll:** attacks, checks and saving throws roll 2d10 + modifier.
- **Advantage:** advantage +N and disadvantage −N cancel numerically. A net N ≠ 0 rolls `2 + |N|` d10 and keeps the 2 highest (N > 0) or the 2 lowest (N < 0). Net advantage is clamped to ±10.
- **Crits (attacks only):** a crit is a kept sum ≥ `20 − critChance`. There are no critical misses.
- **Crit damage:** on a crit, each dice term in a Damage property rolls double the dice and keeps the original count, highest first (`2d6` rolls 4d6 and keeps the 2 highest), and the flat (non-dice) part of the formula is doubled. The flat part is the formula's total with every die counted as 0, so stat modifiers like `wm.modifier` and flat-only damage double too. The log shows the dropped dice struck through and the flat part, e.g. `1d8 [~~4~~, 6] + 6 (flat 6 ×2 → 12)`. Healing never crits. This replaces DiceCloud's 5e rule of doubling the dice.
- **Saves:** succeed when total ≥ DC. Saves now show the same advantage prompt as checks and attacks.

- **Ability modifiers:** an ability score's modifier comes from the Reverent Abyss stat table, using the highest threshold it meets: 2–3 is −3, 7 is 0, 8 is +1, 9–10 is +2, up to 70+ at +15. Scores below 2 get −4. This replaces D&D's `floor((score − 10) / 2)`.
- **Health with Mortality:** a new attribute type, **Mortality**, tracks current HP. Its base value is the True Maximum HP. It links by variable name (default `mortality`) to an ordinary attribute holding Mortality, which caps current HP: healing or setting HP stops at Mortality, losing Mortality below current HP pulls HP down to match (and it stays down), whatever lowered it, regaining Mortality never raises HP, and HP can go negative. Damage maths (mortality loss per blow, heavy blows), rests and death are left to libraries.
- **Turn buttons:** every sheet has Start Turn and End Turn buttons beside the rest buttons, hidden by the same setting. They have no rules of their own: they reset properties whose Reset is Turn start or Turn end, and fire triggers on the new Turn start and Turn end events, so libraries can refill action points and charge start-of-turn costs. Rests don't reset turn properties, and turns don't reset rest properties.
- **Charge spell lists:** a spell list can pay for its spells with charges instead of spell slots. Its casting mode is **Charges**, and it names the attributes it uses: a charges attribute, and optionally a "charges used" counter, a force counter (e.g. fatigue) and an empowering resource. Each spell has a **Charge cost** (a calculation), an optional **Maximum X** and an **Unlocks at level**. No rule numbers are in the code: max charges, regeneration, shrinking, fatigue penalties and upkeep are library properties. See "Setting up a charge spell list" below.
- **Rest triggers (upstream bug):** triggers on Short rest, Long rest and Short or long rest never fired. The old rest method fired them, but upstream's new action engine (`c5f6ce81`, May 2024) dropped it and never wired them back up; the trigger form and docs still offered them. They fire again, and turn triggers use the same code. Before triggers fire before anything resets, and After and After Children triggers fire after.

Dice tunables live in `app/imports/constants/RA_DICE.ts`, the stat table lives in `app/imports/constants/RA_ABILITY.ts`, and the Mortality type's helpers live in `app/imports/constants/RA_HEALTH.ts`.

## New files

All new logic lives in these files, so upstream merges stay cheap.

| File | Purpose |
|---|---|
| `app/imports/constants/RA_DICE.ts` | Dice config: `diceSize`, `keep`, `critBase`, `maxAdvantage` |
| `app/imports/constants/RA_ABILITY.ts` | Stat → modifier table (`STAT_THRESHOLDS`, `STAT_MODIFIERS`) and `abilityModifier(stat)` |
| `app/imports/constants/RA_ABILITY.test.ts` | Tests for every row of the table and its edges |
| `app/imports/api/engine/action/functions/rollCoreDice.ts` | Shared roller (`rollCoreDice`), plus `clampAdvantage`, `advantageSuffix` and `writeCoreDiceScope` |
| `app/imports/api/engine/action/functions/rollCoreDice.test.ts` | Roller unit tests |
| `app/imports/api/engine/action/tasks/applyCheckTask.test.ts` | Check task tests, the first for this file |
| `app/imports/client/ui/creature/actions/input/AdvantageStepper.vue` | − / value / + / reset stepper for numeric advantage |
| `app/imports/constants/RA_HEALTH.ts` | Mortality type name, default Mortality variable, `isHealthBarType` and `allowsNegativeValue` |
| `app/imports/api/engine/action/functions/mortalityHealth.ts` | Mortality rules: `capToMortality`, `pullDownToMortality` and `getEffectiveAttributeValue` |
| `app/imports/api/engine/computation/computeComputation/capHealthToMortality.ts` | `enforceMortalityCap`: after every creature computation, lowers current HP still above Mortality (for example when an Effect lowered Mortality) by storing more damage, then computes again so calculations that read HP see the capped value |
| `app/imports/api/engine/computation/computeComputation/capHealthToMortality.test.ts` | Tests for the cap after computing: Effects, calculations reading HP, custom Mortality variable |
| `app/imports/api/engine/action/functions/mortalityHealth.test.ts` | Tests for damage, negative HP, the healing and set caps, the pull-down, and changes earlier in the same action |
| `app/imports/client/ui/properties/components/attributes/MortalityHealthBar.vue` | Sheet bar for the Mortality type: current / Mortality, with the unhealable part striped, and Mortality / True Maximum underneath |
| `app/imports/api/engine/action/tasks/applyResetTask.test.ts` | Rest and turn tests: which triggers fire, their order around the reset, what each event resets, and disabled triggers |
| `app/imports/constants/RA_FILE_STORAGE.ts` | `fileStoragePath(folder)`: puts production uploads under the server setting `fileStoragePath` (e.g. a Docker volume) instead of inside the bundle |
| `app/imports/api/users/patreon/tiers.test.js` | Tests for the single TAC tier: its limits, ignoring Patreon and `disablePatreon`, and over-limit accounts |
| `app/public/tac-icon.svg`, `app/public/tac-icon-small.svg` | The Abyssal Codex marks (main and browser-tab); every favicon, touch-icon and mstile PNG and `favicon.ico` is generated from them |
| `app/imports/client/ui/styles/raThemeContrast.css` | Dark text on filled primary/accent buttons and chips in the dark theme, where the TAC colours are light |
| `deploy/production/` | Production kit for the Oracle A1: Docker Compose with Caddy (HTTPS), password-protected Mongo, an uploads volume, backup, restore and smoke-test scripts, and the runbook (`README.md`) |
| `app/imports/api/engine/action/functions/writeActionResults.test.ts` | An action that spends a resource recomputes the creature with the spent value, with the creature loaded in the cache |
| `app/imports/api/engine/action/methods/actionMethods.test.ts` | Actions ignore results sent by the client, in `insertAction` and `runAction` |
| `app/imports/api/engine/action/applyProperties/applyDamageMultipliers.test.ts` | Resistance, vulnerability and immunity change the damage a creature takes |
| `app/imports/api/creature/creatureProperties/methods/itemEquipping.test.ts` | Equipping and unequipping move an item between the Equipment and Carried folders |
| `app/imports/client/ui/creature/slots/getSlotFillerConditionError.js` | Checks a slot filler's condition, awaiting the async resolver (from faultoverload/DiceCloud) |
| `app/imports/api/utility/methodArguments.ts` | `checkId` and `checkPath`: an `_id` must be a string and a path a list of plain keys, for methods that take them from the client |
| `app/imports/api/utility/frenchForkFixes.test.ts` | Tests for the fixes found by JPugetGil/DiceCloud: method arguments, nested lists, archive log trimming, NOT tags on buff removers, library creation and copying to a library |
| `app/imports/api/library/methods/libraryArchive.ts` | Library export and import as a *TAC Library Archive* (`.json`): `getLibraryArchive`, `assertValidLibraryArchive`, `importLibraryArchive`, and the `libraries.exportArchive` / `libraries.importArchive` methods. An import creates a new library with fresh ids and keeps nothing if any node fails its schema |
| `app/imports/api/library/methods/libraryArchive.test.ts` | Round trip, re-import, soft-removed nodes, and rejection of wrong files, schema versions and broken trees |
| `app/imports/api/engine/action/functions/chargeCasting.ts` | Charge spell lists: `getChargeSpellList`, `applyChargeCost` (asks for X and empowering, then pays with charges or forces), `chooseChargePayment` and `toCost` |
| `app/imports/api/engine/action/functions/chargeCasting.test.ts` | Paying, forcing, refusing, the force condition, cost Effects by tag, X, empowering, and spells outside charge lists |
| `content/ra-core/build_ra_core.py` | Generates the RA Core library (`RA Core.json`) from the base blueprint |
| `RA_FORK_CHANGES.md` | This file |

## Modified upstream files

### Engine

- `api/creature/creatureProperties/methods/insertPropertyFromLibraryNode.js`: **fixes an upstream bug** that broke filling slots and inserting from libraries. The copies kept the library as their root, and the top copy kept its library parent, so nothing appeared on the sheet. Every copy is now rooted in the creature, and the top one sits under the chosen slot or folder (or at the creature root). `insertPropertyFromNode` is exported for its test (`insertPropertyFromLibraryNode.test.js`).
- `api/engine/action/applyProperties/applyTriggerProperty.ts`: **fixes an upstream bug**: a trigger's condition was shown in its form but never checked, so every trigger fired whenever its event happened (for example Falling Unconscious on any change to HP). A false condition now skips the trigger, its log entry and its children. Tested in `applyTriggerProperty.test.ts`.
- `api/engine/loadCreatures.ts` and `api/engine/action/functions/writeActionResults.ts`: **fixes an upstream bug**: the recompute after an action read the cached creature before its observers had caught up with the action's writes, so effects that read a resource the action spent (such as Prepare) stayed one step behind. `syncLoadedCreature` reloads the cache from the database before that recompute. Tested in `writeActionResults.test.ts`.
- `api/engine/loadCreatures.ts` (again): **fixes an upstream bug**: removing a property (for example a slot filler) never recomputed the open creature, because a soft removal marks nothing dirty and the property observer only recomputed on dirty changes. The slot kept its old "filled" count, so its add button stayed hidden until something else recomputed the sheet. The observer now also recomputes when a property's `removed` flag changes (removal or restore). Tested in `softRemoveRecompute.test.ts`.
- `api/engine/action/methods/insertAction.ts` and `runAction.ts`: **fixes an upstream security bug**: the server kept whatever results the client sent with an action and wrote them as they were, to any property of any creature. Both methods now start from no results. Found by JPugetGil/DiceCloud.
- `api/engine/action/functions/mutationToPropUpdates.ts` and `writeActionResults.ts`: **fixes an upstream bug**: removals were queued as bulk deletes, which the sequential write ignores, so buff removers removed nothing. Removed properties are now soft removed with their descendants, as a user removal is. Ported from faultoverload/DiceCloud.
- `api/engine/computation/computeComputation/computeByType/computePointBuy.js` and `client/ui/properties/forms/PointBuySpendForm.vue`: **fixes an upstream bug**: a row's cost was read from a field the resolver never sets, so nothing was ever spent, and a row without a value ended the computation. `resolvePointBuyCost` is shared by both. Ported from faultoverload/DiceCloud.
- `client/ui/creature/slots/SlotFillDialog.vue`, `LevelUpDialog.vue` and `api/creature/creatures/CreatureVariables.ts`: **fixes an upstream bug**: the dialogs didn't await the async condition check, so every slot filler with a condition showed as unavailable; and a constant read through a variable link had no value. Ported from faultoverload/DiceCloud.
- `api/creature/creatureProperties/methods/equipItem.js`: **fixes an upstream bug**: it called `organizeDoc`, which no longer exists, so equipping failed after marking the item. It now moves the item with `moveDocWithinRoot`. Ported from faultoverload/DiceCloud.
- `api/engine/action/applyProperties/applyDamageProperty.ts` (again): **fixes an upstream bug**: `applyDamageMultipliers` read a creature id as if it were the creature, so no immunity, resistance or vulnerability applied. It now reads the target's variables. Found by JPugetGil/DiceCloud.
- Fixes found by JPugetGil/DiceCloud, all tested in `frenchForkFixes.test.ts` unless noted:
  - `api/library/Libraries.js` and `LibraryCollections.js`: **security**: creating a library or collection keeps only its name, description and libraries. Every other field the client sent was kept, so a library could make itself recommended, give itself subscribers, or set its own sharing.
  - `server/rest/restLogin.js`: **security**: `/api/login` is rate limited per address and per account, and an unknown account gets the same answer as a wrong password. It was outside the DDP login limit and said which accounts existed. Not covered by a test.
  - `api/creature/creatureProperties/methods/pushToProperty.js`, `pullFromProperty.js` and `api/library/LibraryNodes.ts`: **security**: push and pull check their `_id` and path (`methodArguments.ts`) and update the document whose permissions they checked.
  - `api/engine/action/applyProperties/applyBuffRemoverProperty.ts`: a buff with any tag of a NOT group is kept. The check returned from inside a `forEach` and tested an array, so it never stopped a removal. `buffRemoverMatchTags` is exported for its test.
  - `api/creature/creatureProperties/methods/copyPropertyToLibrary.js`: the copies are rooted in the library and the top one sits under the chosen node, as `insertPropertyFromLibraryNode.js` does the other way.
  - `api/engine/computation/buildComputation/linkTypeDependencies.js`: tag-targeted effects reach property slots (the type is `propertySlot`, not `slot`). Not covered by a test.
  - `api/engine/computation/utility/applyFnToKey.js`: walking nested lists carries on past an element without the nested list.
  - `server/publications/searchLibraryNodes.js`: `selectedLibraryNodes` finds each node's library from its `root`; it read `ancestors`, which nested-set nodes don't have. Not covered by a test.
  - `api/creature/archive/methods/restoreCreatureFromFile.js` and `api/creature/creatures/methods/importCharacterFromDiceCloudInstance.js`: the restored tree is rebuilt from the parents, since version 2 archives give left and right the same value. Not covered by a test.
  - `api/creature/archive/methods/verifyArchiveSafety.js`: an archive's log entries are trimmed to the limit in place.
  - `api/users/methods/deleteMyAccount.js`: the connection is signed out before the account is removed, so the client gets its answer instead of retrying into "No user". Not covered by a test.
- `api/parenting/parentingFunctions.ts`: `getFilter.descendantsOfAllRoots([])` matches nothing instead of throwing, so library search and slot filling work for an account with no libraries.
- `api/engine/action/applyProperties/applyActionProperty.ts`: `rollAttack` calls `rollCoreDice`. `applyCrits` uses `critBase − critChance`, and the default crit-miss target is now `-Infinity`.
- `api/engine/action/applyProperties/applySavingThrowProperty.ts`: asks `advantage()` for each save, then rolls with `rollCoreDice`.
- `api/engine/action/tasks/applyCheckTask.ts`: rolls with `rollCoreDice` and pushes the `~check*` variables to scope, which resolves the upstream TODO.
- `api/engine/action/functions/userInput/InputProvider.ts`: `Advantage` changed from `0 | 1 | -1` to `number`, and the doc comment updated.
- `api/engine/action/tasks/applyDamagePropTask.ts`: calls `capToMortality` before a change is worked out and `pullDownToMortality` after it is recorded, and the two lower-limit checks use `allowsNegativeValue` so Mortality-type HP can go negative.
- `api/engine/computeCreature.ts`: calls `enforceMortalityCap` between computing and writing, so current HP is never saved above Mortality.
- `api/engine/action/applyProperties/applyDamageProperty.ts`: damage and healing reach the Mortality type like health bars (`isHealthBarType`). On a crit it sets the parser's `critKeepHighest` option instead of `doubleRolls`, works out the flat part by resolving the rolled formula with every dice result as 0, adds it to the total a second time, and logs it.
- `api/engine/action/tasks/applyResetTask.ts`: titles for Turn Start and Turn End, and `applyEventTriggers` fires the creature's rest and turn triggers before and after the reset. Restored action uses are logged in their own result, so they show after the before triggers instead of next to the title.

- `api/engine/action/applyProperties/applyActionProperty.ts` (again): calls `applyChargeCost` just before `spendResources`, so a spell in a charge spell list pays its cost first and stops if it can't.
- `api/engine/action/tasks/applyCastSpellTask.ts`: a spell in a charge spell list doesn't need a slot.

### Parser

- `parser/parseTree/roll.ts`: new `critKeepHighest` context option. It rolls double the dice and marks the lowest half as dropped, like `dropLowest`. Upstream's `doubleRolls` option still works but nothing sets it.

### Computation

- `api/engine/computation/computeComputation/computeByType/computeVariable/aggregate/aggregateEffect.js`: advantage and disadvantage effects sum their amount instead of counting instances. A blank amount counts as 1.
- `api/engine/computation/computeComputation/computeByType/computeCalculation.js`: the same summing for effects on calculations, such as attack rolls. `fail` still counts instances. The advantage and disadvantage totals are cleared before summing, because actions re-run this aggregation on an already computed calculation (`recalculateCalculation`), which used to count every effect twice.
- `api/engine/computation/computeComputation/computeByType/computeVariable/computeVariableAsSkill.js`: stores net advantage, and the 5e passive ±5 advantage bonus is removed.
- `api/engine/computation/computeComputation/computeByType/computeVariable/computeVariableAsAttribute.js`: stores net advantage instead of collapsing it to −1, 0 or 1, the lower-limit check uses `allowsNegativeValue` so Mortality-type HP can stay negative, and ability modifiers come from `abilityModifier()` in `RA_ABILITY.ts`. That computed `modifier` field is the only place the modifier is calculated; the sheet, skills, checks, spell lists and `.modifier` calculations all read it.
- `api/engine/computation/computeComputation/computeByType/computeVariable/computeImplicitVariable.js`: stores net advantage instead of collapsing it to −1, 0 or 1.

### Schemas

- `api/properties/Attributes.ts`: removes `allowedValues: [-1, 0, 1]` from `advantage`. The field is still an integer.
- `api/properties/Skills.ts`: removes `allowedValues: [-1, 0, 1]` from `advantage`. The field is still an integer.
- `api/properties/Attributes.ts` (again): adds the `mortalityHealth` attribute type and the `mortalityVariableName` field.
- `api/properties/Triggers.ts`: adds the `turnStart` and `turnEnd` events.

- `api/properties/SpellLists.ts`: adds `castingMode`, `chargesVariable`, `chargesUsedVariable`, `forceVariable`, `forceAmount`, `canForce` and `empowerVariable`.
- `api/properties/Spells.ts`: adds `chargeCost`, `maxX` and `unlockLevel`.
- `api/engine/computation/buildComputation/linkTypeDependencies.js`: links those calculations, so Effects can target `chargeCost` by tag.

### UI

- `client/ui/creature/actions/input/AdvantageInput.vue`: uses `AdvantageStepper` instead of the toggle, and the extra-hex offset uses `Math.sign`.
- `client/ui/creature/actions/input/CheckInput.vue`: uses `AdvantageStepper` instead of the toggle, and the extra-hex offset uses `Math.sign`. Also fixes an upstream bug: the Ability and Skill lists were built from `value.prop.root.id`, but checks started from a skill or ability tile have no `prop`, so both lists rendered blank and the ability couldn't be changed. They now use the checking creature (the task's target). The DC field is removed, because Reverent Abyss checks don't use one; saving throws keep their DC.
- `client/ui/properties/forms/EffectForm.vue`: advantage and disadvantage effects now accept an amount, and the help text is fixed.
- `client/ui/properties/forms/SpellForm.vue`: the To Hit prefix reads `2d10 + `.
- `client/ui/properties/forms/AttributeForm.vue`: "Mortality" in the Type list, the Mortality attribute field, and the Health Bar settings shown for the new type too.
- `client/ui/creature/character/characterSheetTabs/StatsTab.vue`: Mortality-type bars shown in the health card, above the health bars.
- `client/ui/properties/components/folders/folderGroupComponents/AttributeGroupComponent.vue`: Mortality-type bars shown inside folders.
- `client/ui/properties/viewers/AttributeViewer.vue`: "Mortality" as the type's display name.
- `client/ui/properties/components/attributes/AbilityListTile.vue`: adds `break-inside: avoid` to the tile. Fixes an upstream Firefox bug: on wide windows Firefox split the tile's flex row inside the Stats tab's CSS columns, so the name dropped below the score button and the card grew taller.
- `client/ui/creature/RestButton.vue`: also renders the Start Turn and End Turn buttons, which run a reset with the `turnStart` or `turnEnd` event.
- `client/ui/creature/character/characterSheetTabs/StatsTab.vue` (again): the two turn buttons, after the rest buttons.
- `client/ui/components/ResetSelector.vue` and `client/ui/properties/forms/AttributeForm.vue`: Turn start and Turn end in the Reset list.
- `client/ui/properties/viewers/AttributeViewer.vue` and `ActionViewer.vue`: "Reset at the start/end of each turn" labels.
- `client/ui/properties/forms/TriggerForm.vue`: hides the tag fields for turn events, like rest events.
- `client/ui/properties/forms/SpellListForm.vue` and `SpellForm.vue`: the charge spell list and charge cost fields.
- `client/ui/properties/viewers/ActionViewer.vue`: casting a charge spell skips the slot picker. `SpellViewer.vue` shows the charge cost and unlock level instead of D&D level and school.
- `client/ui/properties/components/spells/SpellListCard.vue`, `SpellList.vue` and `spellsWithSubheaders.js`: a charge spell list shows its charges, charges used, force counter and empowering resource, and groups spells by unlock level (marking levels the character hasn't reached).
- `client/ui/pages/Library.vue`: an **Import library** button that reads a TAC Library Archive file.
- `client/ui/library/SingleLibraryToolbar.vue`: a download button that exports the library to a file.
- `api/library/methods/index.js`: loads `libraryArchive`.

### Self-hosting

These stop a self-hosted copy from pointing players at dicecloud.com. All of them follow `ROOT_URL`.

- `client/ui/user/InviteDialog.vue`: invite links use `Meteor.absoluteUrl` instead of `https://dicecloud.com/invite/`.
- `client/ui/creature/character/printedCharacterSheet/CharacterSheetPrinted.vue`: the printed sheet's link uses `Meteor.absoluteUrl`.
- `server/config/accountsEmailConfig.js`: emails come from `MAIL_FROM`, or `no-reply@` this deployment's host, instead of `no-reply@dicecloud.com`.
- `server/config/emailTemplate.js`: the email logo loads from this deployment.
- `client/ui/pages/SignIn.vue`: removes the note about DiceCloud v1 at v1.dicecloud.com.
- `api/creature/archive/ArchiveCreatureFiles.js` and `api/files/userImages/UserImages.ts`: the production storage path comes from `fileStoragePath()` (`RA_FILE_STORAGE.ts`), so uploads can live on a volume.

### Branding and accounts (The Abyssal Codex)

The app is branded **The Abyssal Codex** (TAC), the web app for Reverent Abyss.

- `api/users/patreon/tiers.js`: every user gets one tier, `TAC_TIER` ("Codex Bearer": 10 characters, 500 MB of files, no tabletops, libraries allowed). Patreon entitlement and the old `disablePatreon` setting no longer change anything. `TIERS` stays an array so an application-granted tier can be added as a row later.
- Patreon UI removed: the sidebar link, "Sign in with Patreon" (`SignIn.vue`), the Account page's Patreon section, and the upsell in `CharacterList.vue`. `PatreonLevelTooLow.vue` (route kept for old links) and `TierTooLowDialog.vue` now say "Account limit reached". The Patreon server code is left dormant.
- `pages/Feedback.vue` and its route are deleted (it embedded DiceCloud's Discord); `/feedback` shows the 404 page.
- `layouts/Sidebar.vue`: the Tabletops entry is hidden (the feature's code stays), GitHub points to this project, and a "Built on DiceCloud" link credits upstream.
- Name changes: `AppLayout.vue` (default title), `router.js` (About title), `About.vue` (TAC first, DiceCloud's history and thanks kept under "Built on DiceCloud"), `Home.vue` (new landing page), `Documentation.vue`, `InviteSuccess.vue`, `LaunchCountdown.vue`, `Maintenance.vue`, `NotImplemented.vue`, `DeleteUserAccountDialog.vue`, `server/config/accountsEmailConfig.js`, `server/config/emailTemplate.js`, `public/manifest.json`. The "import from another instance of DiceCloud" dialog keeps its wording because it is functional.
- `themes.js`: light primary `#5E2B97`, secondary `#41206B`, accent `#C2185B`; dark primary `#B39DDB`, accent `#F06292`.
- Icons and logos: `client/head.html`, `public/manifest.json` and `public/browserconfig.xml` use `?v=tac1` and tile colour `#5E2B97`. `SignIn.vue`, `Register.vue`, `ResetPassword.vue` and the printed sheet (`CharacterSheetPrinted.vue`) use `/tac-icon.svg`.
- Leftover DiceCloud reds now use TAC colours. The roll hexagon (`components/VerticalHex.vue`) follows the theme accent. The selected-target and selected-character highlights (`TargetsInput.vue`, `CreatureListTile.vue`) use `accent`. The selected image border (`ImageInputDialog.vue`), dependency graph (`DependencyGraphDialog.vue`), spell list icons (`SpellListTile.vue`) and tree search/drag tints (`TreeNode.vue`, `BuildTreeNode.vue`) use the TAC rose and purple. Error-symbol red (`PropertyDescription.vue`) and the hidden tabletop health ring (`HexagonProgress.vue`) are unchanged.
- **Roll prompts** sit next to the stat that opened them, like dicecloud.com's old popup. `dialogStack/DialogStack.vue` anchors `action-dialog` dialogs: they still grow out of the clicked element, then sit 8 px below it (or above it if there's no room), centred on it and kept inside the window. While one is on top, the backdrop is transparent; clicking outside still cancels. The placement maths is `dialogStack/anchoredDialogPosition.js` (tested in `anchoredDialogPosition.test.js`). Other dialogs stay centred.
- `creature/actions/input/CheckInput.vue`: a check that already names its stat (from an ability, skill or modifier tile) shows that stat's name as a heading instead of the Ability and Skill dropdowns. A check that names no stat still shows them.
- **Version numbers:**
  - `constants/VERSION.js` is TAC's `git describe --tags --match "tac-v*" --long --always`, or `CONTAINER_VERSION` on the A1, which `update.sh` bakes into the image. Upstream used a bare commit id.
  - That value is also the compute version, so characters recompute after a deploy.
  - `constants/RA_VERSION.js` turns it into a label (`v1.0.0`, `v1.0.0+3` or `dev`; tested in `RA_VERSION.test.js`).
  - `server/appVersionMethod.js` serves the label to the app.
  - `components/AppVersion.vue` shows it, with the commit only in a tooltip, at the bottom of `Sidebar.vue` and on `About.vue`.

### Meteor 3 prep

Server code moved to Meteor's async APIs while still on Meteor 2.16, so it runs unchanged after the upgrade. The plan is `docs/superpowers/plans/2026-12-10-backend-upgrade-plan.md`; the upgrade itself happens on the `ra-upgrade` branch, which `ra-main` is merged into after each fix.

- `api/users/patreon/updatePatreonDetails.js`: async, using Meteor's `fetch` instead of the `request` npm package and `Meteor.wrapAsync`. `updatePatreonOnLogin.js` no longer blocks the login and logs a failed refresh. `fetch` is now listed in `.meteor/packages` (it was already in `versions`). The `request` npm package is no longer imported anywhere; it comes out of `package.json` when the lockfile is regenerated for Node 22.
- Async twins of shared helpers, used by converted code while the sync versions stay for everything not yet moved: `getCreatureAsync` (`engine/loadCreatures.ts`), `getRootCreatureAncestorAsync`, `getParentByTagAsync`, `assertEditPermissionAsync` and `assertDocEditPermissionAsync` (`sharing/sharingPermissions.ts`). `fetchDocByRefAsync` now awaits the doc before checking it exists (it used to check the promise, so a missing doc slipped through).
- Creature property methods on async APIs: `adjustQuantity` (and `adjustQuantityWork`, now async), `flipToggle`, `pullFromProperty`, `pushToProperty`, `selectAmmoItem`, `updateCreatureProperty`, `equipItem`, `duplicateProperty`, and the permission checks of `softRemoveProperty` and `restoreProperty` (their removal still uses the sync `parenting/softRemove.ts`). **Pattern for async methods:** on Meteor 2.16 a method's browser simulation ends at its first `await`, so any write after that is sent to the server as a plain collection write and refused (or, for `batchInsert`, throws on the server). Each converted method starts with `if (this.isSimulation) { ...sync write...; return; }` before any await, and the server path does the checks and the real write. `duplicateProperty` only shows the "first 50 children" warning in the browser and leaves the copying to the server.
- Insert methods: `insertProperty`, `insertPropertyAsChildOfTag`, `insertPropertyFromLibraryNode` and `copyPropertyToLibrary` have a plain (not async) `run` that hands the browser's simulation to the old sync code and the server to new async code (`insertPropertyWorkAsync`, `insertPropertyFromNodeAsync`, `reifyNodeReferencesAsync`, `insertNodeFromPropertyAsync`). This keeps `let id = insertProperty.call(...)` working on the sheet, and both copies draw the same ids. The sync and async twins must be kept in step; the sync ones go once the browser no longer simulates these (Meteor 3). Also new: `rebuildNestedSetsAsync` (`parentingFunctions.ts`) and `assertCopyPermissionAsync`. `insertPropertyAsChildOfTag` used the tagged folder doc as a ref, so it failed whenever the folder existed; fixed (it has no callers yet). `mikowals:batch-insert` has since been removed (see below).
- Creature methods: `updateCreature`, `changeAllowedLibraries`, `toggleAllUserLibraries` (`creatures.removeLibraryLimits`) and `removeCreature` are async, with `removeCreatureWorkAsync` and `assertOwnershipAsync` / `assertEditPermissionAsync` in `creaturePermissions.js`. **Security fix:** `toggleAllUserLibraries` had no permission check upstream, so anyone signed in could change any creature's library limits; it now needs edit permission. Creature folder methods (`insert`, `updateName`, `remove`, `moveCreatureToFolder`) are async too, and a missing folder now gives "does not belong to you" instead of a TypeError. `reorderCreatureFolder.js` is unregistered upstream dead code and was left alone.
- Library methods: `libraries.insert` and `libraryCollections.insert` and `libraryNodes.insert` use the sync-in-browser / async-on-server `run` (their new ids are read straight from `.call()`); the library field updates, `libraries.remove`, the collection update/remove, and the node update/push/pull/softRemove/restore/duplicate/copyTo/updateReferenceNode methods are async with a browser write first. New twins: `getUserTierAsync`, `removeLibaryWorkAsync`, `updateReferenceNodeWorkAsync`, `assertDocCopyPermissionAsync`. **Security fixes:** `libraryNodes.update` meant to block `type`, `root`, `left`, `right` and `parentId` but its validate returned `false`, which ValidatedMethod ignores, so a user could set a node's `root` and move it into a library they can't edit; it now throws. `libraryNodes.copyTo` left the copies in the source library under their old parent (so someone allowed only to copy could add to it), and copying to a library's top level crashed; the copies now go to the chosen library and parent. Still sync: `parenting/softRemove.ts`.
- Creating, importing and restoring characters, deleting an account, and library archives: `insertCreature`, `importCharacterFromDiceCloudInstance`, `restoreCreatureFromFile`, `users.deleteMyAccount`, `libraries.getArchive` and `libraries.importArchive` are server-only async methods (none had a useful browser copy; the dialogs wait for the server's answer). `getLibraryArchive` and `importLibraryArchive` now return promises. New twins: `assertHasCharactersSlotsAsync`, `characterSlotsRemainingAsync`, `getUserLibraryIdsAsync`, `getCreatureLibraryIdsAsync`, `insertExperienceForCreatureAsync`. `insertCreature` fills the default ruleset by calling the exported `insertFromLibraryNodeOnServer` directly rather than a nested method call. Still sync inside restore: the ostrio file lookup and removal and `incrementFileStorageUsed`. `deleteMyAccount` now reads `this.userId`.
- Tabletops and users: the tabletop methods (`tabletops.insert/update/updateSharing/remove/addCreatures/addCreaturesFromLibraryToTabletop/removeCreature`), the `Meteor.users.*` methods in `Users.js`, `users.addEmail/removeEmail/recalculateFileStorageUsed` and the invite methods are async. `tabletops.update`, `users.setDarkMode`, `users.setPreference` and the library subscribe methods write in the browser first; the rest are server only. New: `*Async` tabletop permission checks, `assertUserHasPaidBenefitsAsync`, `updateFileStorageUsedWorkAsync` and `incrementFileStorageUsedAsync` (the sync file-storage helpers are gone; the upload hooks update the count in the background). Invite alignment on login and the default-library subscriber counts on sign-up no longer hold up the login. Accounts calls (`addEmail`, `findUserByUsername` etc.) are awaited, which works on 2.16 (sync) and 3 (async). **Security fix:** `assertCanEditTabletop` was inverted for game masters, so any signed-in user could rename any tabletop or add themselves as its game master, while real game masters were refused; it now allows only the owner and game masters. `assertUserGameMasterOfTabletop` (unused) was inverted the same way. `tabletops.remove` cleared a `tabletop` field creatures don't have, so their `tabletopId` kept pointing at the deleted tabletop; it now clears `tabletopId` on all of them. `tabletops.update/updateSharing` validates returned `false` (ignored); they now throw. `invites.getToken` no longer crashes on a missing invite. Not changed: the Codex Bearer tier has 0 tabletop slots, so creating a tabletop is refused; `tabletop/Messages.js` is unimported upstream dead code. Publications still use `peerlibrary:reactive-publish`, which is Fibers-based; they need their own step.
- `mikowals:batch-insert` removed (Fibers-only, no Meteor 3 version). Every `batchInsert` is now `insertManyAsync` (server) or `insertManySync` (browser simulation) from `api/utility/insertMany.ts`: one insert at a time, in order, keeping each doc's `_id`. Like `batchInsert`, they skip collection2 (`bypassCollection2`), so nothing new is validated or cleaned; turning that on is a separate decision. Used by archive restore, import from another instance, `duplicateProperty` (whose tree rebuild is now async too), `insertPropertyFromLibraryNode`, `copyPropertyToLibrary`, `copyLibraryNodeTo`, `duplicateLibraryNode` and `addCreaturesFromLibraryToTabletop`. Approach taken from upstream's Meteor 3 branch.

### Docs

- `private/docs/defaultDocs.json`: every "DiceCloud" that meant this app now says "TAC" (so the RA page is "Rules in TAC"), and the link to DiceCloud's Discord is gone.
- `private/docs/defaultDocs.json`: the Actions, Spells, Damage, Effects, Attributes, Saving throws, Spell lists and Computed fields pages describe the RA rules instead of 5e ones, and a new **Reverent Abyss** section (`/docs/reverent-abyss`) adds Rules in DiceCloud, Building a Class and Quick Reference pages for class authors. The Actions, Spells, Attributes, Triggers and Tags pages and the Reverent Abyss pages cover the turn buttons and rest triggers. The app only copies this file into the `docs` collection when that collection is empty, so a server that already has docs needs them cleared, or edited in the app by a `docsWriter`, to show the changes.

### Tests

- `api/engine/action/functions/userInput/inputProviderForTests.testFn.ts`: `critInputProvider` rolls two 10s on the 2d10 core roll.
- `api/engine/action/applyProperties/applyActionProperty.test.ts`: expectations updated to 2d10, plus new crit and stacked-advantage tests.
- `api/engine/action/applyProperties/applySavingThrowProperty.test.ts`: expectations updated to 2d10 (the DC is now 14), plus new advantage tests.
- `api/engine/action/applyProperties/applyBranchProperty.test.ts`: expectations updated to 2d10. The miss fixture's attack bonus changed from −1 to −2 so it still misses.
- `api/engine/action/applyProperties/applyDamageProperty.test.ts`: the crit attack line now reads 2d10. The 5e "doubles damage on a critical hit" test is replaced by RA crit damage tests: highest dice kept, original dice count, a doubled stat modifier, flat-only damage, a negative flat part, and healing that doesn't crit.
- `api/engine/computation/computeComputation/tstFns/computeSkills.testFn.js`: new tests for stacked advantage and for no passive bonus from advantage. Skill values updated for RA modifiers.
- `api/engine/computation/computeComputation/tstFns/computeAttribute.testFn.js`: expected modifiers updated for the RA table (12 → +3, 15 → +4, 21 → +6).
- `api/engine/computation/computeComputation/tstFns/computeProficiencies.testFn.js`: expected modifier updated for the RA table (8 → +1).

Paths are relative to `app/imports/`.

## Scope variables

Triggers, branches and calculations can read these during an action.

| Variable | Meaning |
|---|---|
| `~attackRoll` | Attack total (kept sum + modifier). Kept for back-compat |
| `~attackDiceRoll` | Kept 2d10 sum. Kept for back-compat; it used to be the single d20 |
| `~attackDie1`, `~attackDie2` | **New.** The kept dice, in roll order |
| `~saveRoll` | Save total. Kept for back-compat |
| `~saveDiceRoll` | Kept 2d10 sum. Kept for back-compat |
| `~saveDie1`, `~saveDie2` | **New.** The kept dice, in roll order |
| `~checkRoll` | **New.** Check total |
| `~checkDiceRoll` | **New.** Kept 2d10 sum |
| `~checkDie1`, `~checkDie2` | **New.** The kept dice, in roll order |
| `critChance` | **New, read from the attacker.** Each point lowers the crit target by 1, from a base of 20. Define it as an attribute (e.g. a stat named `critChance`) and raise it with Effects |
| `~criticalHitTarget` | Unchanged. If set, it overrides `20 − critChance` |
| `~criticalMissTarget` | Unchanged. If set, it re-enables crit misses at or below that kept sum. Otherwise there are none |

## Granting advantage (for library authors)

Create an **Effect** property:

- **Operation:** Advantage (or Disadvantage)
- **Value:** N, the number of extra dice. Leave it blank for 1, which matches upstream behaviour.
- **Target:** the stat by variable name (e.g. `strengthSave`, `athletics`, `strength`), or properties by tag (e.g. tag an action to give its attack roll advantage).

Effects stack numerically. Advantage 2, advantage (blank) and disadvantage 1 on the same stat net **Advantage +2**, which rolls 4d10 and keeps the highest 2. Ability advantage still flows to skills based on that ability, but not to saves, as in upstream. Players can adjust the suggested value with the stepper when they roll.

## Setting up Mortality health (for library authors)

Create two attributes on the character:

| Attribute | Settings |
|---|---|
| **Hit Points** | Type **Mortality**, variable e.g. `hitPoints`, **base value = True Maximum HP**. Leave **Reset** blank so rests don't refill it. Set **Mortality attribute** only if the Mortality stat isn't called `mortality`. |
| **Mortality** | Any ordinary type (e.g. Resource), variable `mortality`, **base value `hitPoints.total`**. Leave **Reset** blank. |

- **In calculations:** `hitPoints` is current HP, `hitPoints.total` the True Maximum, and `mortality` the current Mortality.
- **Damage and healing:** Damage properties change current HP, like a health bar, and health bar options such as damage order still apply.
- **Changing Mortality:** use an **Adjustment** on `mortality`. A positive amount loses Mortality, a negative amount regains it. For example, a trigger on Hit Points being damaged can run an Adjustment of `floor(~damage / 5)`.
- **Anything can lower Mortality.** Adjustments, Effects and changed base values all pull HP down to match. HP stays down if Mortality comes back up, for example when the Effect is removed. Adjustments are still the best way to *lose* Mortality, because the Mortality resource keeps the loss through rests.
- **The pull-down doesn't fire damage triggers.** When losing Mortality pulls HP down, that HP change is written directly, so it can't set off "on damaged" triggers and loop with Mortality loss.
- **Rests and death:** neither is built in. Write rest effects as rest triggers, and judge death at the table or in a library.

## Setting up a charge spell list (for library authors)

Everything here is ordinary sheet data, so it can be changed mid-session.

**Attributes** (any names; these are examples):

| Attribute | Settings |
|---|---|
| **Charges** | Resource, variable `charges`. Base value is the max, e.g. `spellCastingAbility + scm - floor(chargesUsed / 3)` for a shrinking max |
| **Charges Used** | Utility, variable `chargesUsed`, base `0`, **Ignore upper limit** on, Reset Long rest. Only charges actually spent are added; forced casts aren't |
| **Fatigue** | Utility, variable `fatigue`, base `0`, **Ignore upper limit** on. Forced casts add to it |
| **Empowering Charges** | Resource, variable `empoweringCharges`, Reset Long rest |

Regeneration (a Turn start trigger with an Adjustment of `-1` on `charges`), fatigue decay and fatigue tiers (toggles on `fatigue >= 5` etc.) are triggers, toggles and Effects as usual.

**The spell list:** Casting mode **Charges**, Charges attribute `charges`, Charges used counter `chargesUsed`, Force counter `fatigue`, Can force `fatigue < 15`, Empowering resource `empoweringCharges`. Leave a field blank to turn that part off. Force amount defaults to the spell's cost.

**Spells inside it:** set **Charge cost** (e.g. `4`) and **Unlocks at level**. When cast:

1. If **Maximum X** is set, the caster picks X from 1 to it. It is `~x` (Flurry: cost `2 * ~x`).
2. If the list has an empowering resource with at least 1 left, the caster picks **Cast normally** or **Empower**. Empowering spends 1 and sets `~empowered` to 1. Use it in branches for the Empowered effect, and in costs, e.g. Action Points `2 + ~empowered`.
3. The cost is worked out (`~chargeCost`), never below 0. If there are enough charges, they're spent and added to charges used. If not and Can force is true, the spell is free and the force amount is added to fatigue. Otherwise the cast stops with "Not enough charges".

**Cost reductions:** an Effect, operation Add, amount `-1`, targeting spells by tag with **Target field** `chargeCost` (Elemental Manipulation). Spells have no default target field, so the Target field must be set.

**Refunds:** an Adjustment of `-1` on `charges` in the spell's miss branch.

**Upkeep:** casting applies a Buff to the caster holding a Turn start trigger. Inside it, a choice branch offers Pay or End; Pay is a branch on `charges >= 1` with an Adjustment of `1` on `charges` (and `-1` on `chargesUsed`), otherwise `-1` on `fatigue` (forcing covers upkeep too); End is a Buff Remover.

## Behaviour notes

- **Log format:** all three rolls now use `2d10 [ 5, 6 ] + 3`. Checks previously printed an unspaced modifier (`+3`), and attacks printed `[10]` without inner spaces. When the roll has advantage, the log text is prefixed with `Advantage +N` or `Disadvantage −N`.
- **New saving throw decision:** saves now call `advantage()`, which adds one entry per save target to an action's saved `_decisions`. An action saved by older client code that contains a save would replay out of order. Actions replay immediately when they run, so this only matters for actions that were in flight across a deploy.
- **Non-finite modifiers:** a non-finite modifier, such as a save stat with no value, is treated as 0. Upstream produced a total of 0 for saves in this case.
- **Double-counted effects (upstream bug):** during an action, upstream counted advantage effects on calculations twice. The 0/1/−1 collapse hid this until amounts became numeric. Advantage is fixed. `fail` on calculations is still double-counted, but it's only checked for truthiness, so it's left as upstream.
- **Non-integer amounts:** an advantage amount that is not an integer is truncated toward zero when rolled. The computed `advantage` field on attributes and skills is still a `SimpleSchema.Integer`, so authors should use whole numbers.

## Merge-conflict hotspots when pulling upstream

1. **`applyActionProperty.ts`, `rollAttack` and `applyCrits`:** the most likely place for conflicts. If upstream changes crit or advantage handling, keep our versions of these two functions and port their other changes around them.
2. **`applySavingThrowProperty.ts`, the roll block:** about 6 lines, between the missing-save error and `~saveRoll`.
3. **`applyCheckTask.ts`:** the roll block, plus the removed TODO at the bottom of the file. If upstream implements `~check*` itself, keep only one version.
4. **The ability modifier line** in `computeVariableAsAttribute.js` (`prop.modifier = abilityModifier(prop.value)`). Any new upstream code that recomputes `(score - 10) / 2` should call `abilityModifier()` instead.
5. **The computation `advantage` lines** in `computeVariableAsSkill.js`, `computeVariableAsAttribute.js`, `computeImplicitVariable.js`, `aggregateEffect.js` and `computeCalculation.js`. Each is a one-line swap. Any new upstream code that compares `advantage === 1` or `advantage === -1` must become `> 0` or `< 0`.
6. **`AdvantageInput.vue` and `CheckInput.vue`:** if upstream restyles these inputs, re-apply the `<advantage-stepper>` swap.
7. **Tests:** upstream test expectations that contain `1d20 [...]` strings need converting. With the test roller, a normal roll is `2d10 [ 5, 6 ]`, or 11.
8. **New d20 call sites:** search upstream diffs for `diceSize: 20`. Any new hardcoded d20 roll should go through `rollCoreDice`.
9. **Health bar checks:** any new upstream code that checks `attributeType === 'healthBar'` or `ignoreLowerLimit` should use `isHealthBarType()` or `allowsNegativeValue()` from `RA_HEALTH.ts`, so the Mortality type keeps working. The two hooks in `applyDamagePropTask.ts` and the `enforceMortalityCap` call in `computeCreature.ts` are the main conflict risk.
10. **Crit damage** in `applyDamageProperty.ts` (the `critKeepHighest` context and the `critFlat` block) and `roll.ts` (the `critKeepHighest` branch). If upstream changes how damage is rolled or logged, keep the RA crit steps.
11. **Rest and turn resets** in `applyResetTask.ts`: if upstream wires rest triggers back up itself, keep only one version, or they will fire twice. Any new upstream reset event needs adding to `triggerEventsByResetEvent`.
12. **Docs:** upstream edits to `defaultDocs.json` will conflict on the pages listed under Docs. Keep the RA wording for rolls, crits, advantage, ability modifiers and Mortality.
13. **Branding and tiers:** upstream changes to `tiers.js`, `Sidebar.vue`, `Home.vue`, `About.vue`, `Account.vue`, `SignIn.vue` or the icon files will conflict. Keep TAC's single tier, links and marks, and don't re-add Patreon or Feedback entry points.
14. **Roll prompts:** if upstream changes `DialogStack.vue` (its `enter` animation, `getDialogStyle` or backdrop) or `CheckInput.vue`, keep the `anchorDialog` call and the `anchoredDialogs` rule, and the fixed-stat heading in the check prompt. Any new hard-coded `#f44336` or `#B71C1C` should use the theme colours.
15. **Version:** if upstream changes `constants/VERSION.js`, keep the `tac-v*` `git describe` and the `APP_VERSION` export. Releases are tagged `tac-vX.Y.Z` so they never collide with upstream's `2.0.x` tags.
