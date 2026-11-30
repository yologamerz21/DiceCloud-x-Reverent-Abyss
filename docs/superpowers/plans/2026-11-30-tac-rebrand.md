# The Abyssal Codex Rebrand Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebrand the DiceCloud fork as "The Abyssal Codex" (TAC), the web app for Reverent Abyss. This covers the name, colours, landing page and icons; removes Patreon, Feedback and upstream links; and replaces the account tiers with one tier for every user.

**Architecture:** Most of the work is copy and asset changes in Vue pages and `public/`. The only logic change is in `imports/api/users/patreon/tiers.js`, where every user resolves to one `TAC_TIER` constant. All tier consumers already read the same fields (`characterSlots`, `tabletopSlots`, `fileStorage`, `paidBenefits`), so they need no changes.

**Tech Stack:** Meteor 2.16, Vue 2 and Vuetify 2, Mocha (`meteortesting:mocha`), and Node 20 for a one-off icon-rasterising script that is not committed.

**Spec:** `docs/superpowers/specs/2026-11-30-tac-rebrand-design.md`

## Global Constraints

- App name: **The Abyssal Codex**. Short form: **TAC**. Game name: **Reverent Abyss**. Never write "Reverant".
- This project's GitHub: `https://github.com/yologamerz21/DiceCloud-x-Reverent-Abyss`.
- DiceCloud credit link: `https://github.com/ThaumRystra/DiceCloud`, labelled "Built on DiceCloud".
- Game page: `https://ulier-giles.itch.io/reverent-abyss`.
- Tier: `{ name: 'Codex Bearer', invites: 0, characterSlots: 10, tabletopSlots: 0, fileStorage: 500, paidBenefits: true }`.
- Light theme colours: primary `#5E2B97`, accent `#C2185B`. Dark theme colours: primary `#B39DDB`, accent `#F06292`. Leave the other theme keys unchanged.
- Icon colours: tile `#5E2B97`, medallion disc `#C2185B`, marks `#FFFFFF`.
- Do not rename functional DiceCloud references: "import from a DiceCloud instance", migrations, code identifiers, `License.md`, GPL notices.
- Do not delete Patreon server code or tabletop code. Remove UI and entry points only.
- Mark each touched upstream hotspot with an `// RA:` (or `<!-- RA: -->`) comment, as the fork already does.

## Review Focus

1. **A production `.env` that still says `disablePatreon: true`** must get `TAC_TIER` (10 characters, 500 MB), not "unlimited". Task 1's test `ignores disablePatreon` covers this.
2. **A user with a linked, high-paying Patreon account** must still get `TAC_TIER`. Task 1's test `ignores patreon entitlement` covers this.
3. **An existing user with 12 characters** keeps all 12, cannot create or restore more, and sees no Patreon wording. Task 1's test `over-limit user` covers the logic, and Task 2's manual check covers the UI.
4. **An old bookmark to `/feedback` or `/patreon-level-too-low`** lands somewhere sensible, not on a blank page. Task 2's manual check covers this.
5. **Dark theme accent buttons** need readable text. Task 4's manual check covers this; if white on `#F06292` is used, set the button text dark.

---

### Task 1: Single account tier

**Files:**
- Modify: `app/imports/api/users/patreon/tiers.js`
- Create: `app/imports/api/users/patreon/tiers.test.js`
- Modify (retire `disablePatreon`): `app/exampleMeteorSettings.json`, `docker-compose.yml`, `deploy/production/.env.example`, `deploy/arm-poc/.env.example`, `README.md:84`, `RA_HANDOFF.md` (the run command's settings become `{}`)

**Interfaces:**
- Produces: `export const TAC_TIER` (frozen, with the values in Global Constraints). `getTierByEntitledCents(cents?)` and `getUserTier(user)` always return `TAC_TIER`. `getUserTier` still throws `'user must be provided'` for a falsy user and `'User not found'` for an unknown id. `assertUserHasPaidBenefits` is unchanged. The default export `TIERS` becomes `Object.freeze([TAC_TIER])`. Remove `GUEST_TIER` and `PATREON_DISABLED_TIER`; the only importers are inside `tiers.js` itself, so check with `grep -rn GUEST_TIER app/imports`.

- [ ] **Step 1: Write the failing tests** in `tiers.test.js` (Mocha with `chai`'s `assert`, following the existing `*.test.js` files):
  - `resolves every entitlement to TAC_TIER`: `getTierByEntitledCents(0)`, `(500)` and `(5000)` each `=== TAC_TIER`.
  - `TAC_TIER has the agreed limits`: `deepEqual(TAC_TIER, { name: 'Codex Bearer', invites: 0, characterSlots: 10, tabletopSlots: 0, fileStorage: 500, paidBenefits: true })`.
  - `ignores patreon entitlement`: insert a user whose `services.patreon` would give 5000 entitled cents (copy the shape `getEntitledCents` reads). Then `getUserTier(userId) === TAC_TIER`.
  - `ignores disablePatreon`: set `Meteor.settings.public.disablePatreon = true` and restore it in `finally`. Then `getUserTier(userId) === TAC_TIER`.
  - `over-limit user`: insert a user who owns 12 non-archived character creatures. `characterSlotsRemaining(userId) === -2`, and `assertHasCharacterSlots(userId)` throws. Import both from `creatures/methods/assertHasCharacterSlots.js`.
- [ ] **Step 2: Run the tests and confirm they fail.** Use the suite command below, then filter its output to `tiers`. Expected: FAIL (`TAC_TIER` is undefined).
- [ ] **Step 3: Implement the tier change in `tiers.js`.** Delete the `patreonDisabled` read and the six-tier table. Keep the `getEntitledCents` and `Invites` imports only if they are still used; otherwise remove them.
- [ ] **Step 4: Retire `disablePatreon`** in the files listed above. Remove the key, and keep any other settings in the same JSON.
- [ ] **Step 5: Run the suite and confirm the tests pass.** From PowerShell, with everything committed first, because the image clones from git:
  ```
  docker run --rm -v "C:\Users\User\DiceCloud-x-Reverent-Abyss:/src:ro" -v "$env:TEMP\tac-test:/out" dicecloud-test:2.16 ra/tac-rebrand ra/tac-rebrand
  ```
  Expected: the new `tiers` tests pass, and there are no new failures compared with `ra-main`. Only the warm second run counts (see `RA_HANDOFF.md`).
- [ ] **Step 6: Commit:** `RA: one account tier for every TAC user`.

### Task 2: Remove Patreon, Feedback and tabletops entry points; fix links

**Files:**
- Modify: `app/imports/client/ui/layouts/Sidebar.vue` (links at about lines 98–110)
- Delete: `app/imports/client/ui/pages/Feedback.vue`. Modify: `app/imports/client/ui/router.js` (the `/feedback` route and its import)
- Modify: `app/imports/client/ui/pages/CharacterList.vue:30-45`, `PatreonLevelTooLow.vue`, `user/TierTooLowDialog.vue`, `pages/Account.vue:130-175`, `pages/SignIn.vue:80-95` (and `Register.vue` if it has a Patreon button)

**Interfaces:**
- Consumes: `getUserTier` and `TAC_TIER` from Task 1.

- [ ] **Step 1: Update the sidebar `links()`.**
  - Remove the Feedback, Patreon and Tabletops entries.
  - Change GitHub to `href: 'https://github.com/yologamerz21/DiceCloud-x-Reverent-Abyss'`.
  - Add `{ title: 'Built on DiceCloud', icon: 'mdi-dice-d20', href: 'https://github.com/ThaumRystra/DiceCloud' }` after it.
- [ ] **Step 2: Delete `Feedback.vue` and its route.** `/feedback` then falls through to the existing `*` NotFound route.
- [ ] **Step 3: Reword the two limit screens.** `PatreonLevelTooLow.vue` (keep the route path for old links) and `TierTooLowDialog.vue` both become a plain "Account limit reached" message that shows the tier's limits. Remove every Patreon link, link button and `linkWithPatreon` import. In `CharacterList.vue`, remove the "Increase Patreon tier" button and keep the over-limit message, worded as "account limit".
- [ ] **Step 4: Remove the Patreon section** from `Account.vue` and the "Sign in with Patreon" button and its handler from `SignIn.vue` (and `Register.vue` if present).
- [ ] **Step 5: Check by grep.**
  ```
  grep -rniE "patreon\.com|discord\.gg|discordapp\.com/widget|Patreon tier|Sign in with Patreon" app/imports/client
  ```
  Expected: no matches. `grep -rn "ThaumRystra/DiceCloud" app/imports/client` should show only the credit links (the sidebar, and the Home page from Task 5).
- [ ] **Step 6: Commit:** `RA: drop Patreon, Feedback and tabletop entry points`.

### Task 3: Rename to The Abyssal Codex

**Files:**
- Modify: `app/imports/client/ui/layouts/AppLayout.vue:114` (default title), `router.js:297` (`'About The Abyssal Codex'`), `pages/About.vue`, `imports/server/config/accountsEmailConfig.js` (`siteName` and the three subjects and headings), `imports/server/config/emailTemplate.js`, `app/public/manifest.json` (`"name": "The Abyssal Codex"`, add `"short_name": "TAC"`), `app/private/docs/defaultDocs.json`, plus any other user-facing hit from the grep below.

- [ ] **Step 1: Rewrite `About.vue`.** Lead with two short factual paragraphs: TAC is the web app for Reverent Abyss, a TTRPG by Ulier Giles (link to the itch page), and it is a fork of DiceCloud. Move the existing DiceCloud history and credits under a "Built on DiceCloud" heading. Keep them; this is the GPL attribution.
- [ ] **Step 2: Replace the product name** wherever "DiceCloud" means this app, in the files above.
- [ ] **Step 3: Check by grep.** `grep -rn -i "dicecloud" app/imports/client app/imports/server/config app/public/manifest.json app/private/docs`. Every remaining hit must be an import or migration reference, a credit, or a code identifier. List the kept hits in the commit body.
- [ ] **Step 4: Commit:** `RA: rename the app to The Abyssal Codex`.

### Task 4: Colours and icons

**Files:**
- Modify: `app/imports/client/ui/themes.js` (values in Global Constraints)
- Create: `app/public/tac-icon.svg` (concept B) and `app/public/tac-icon-small.svg` (concept C)
- Replace: every `app/public/{favicon-*,apple-touch-icon*,android-chrome-*,mstile-*}.png` and `favicon.ico`
- Modify: `app/client/head.html` (every `?v=lk6WXp6Pmj` becomes `?v=tac1`, `msapplication-TileColor` and `theme-color` become `#5E2B97`), `app/public/manifest.json` (icon `?v=tac1`), `app/public/browserconfig.xml` (`TileColor` `#5E2B97`)
- Modify: `pages/SignIn.vue:12`, `Register.vue:12`, `ResetPassword.vue:12` (`src="/tac-icon.svg"`), and `CharacterSheetPrinted.vue:302` (`url(/tac-icon.svg)`)

**Design of the marks** (viewBox `0 0 100 100`, matching the concept the designer approved):
- **B:** a `#5E2B97` rect with `rx=20`. At 82% scale, centred, it holds the medallion: 12 white teeth (10×12 rects, `rx=1`, every 30° around a radius of 40), a white circle with r=40, and a `#C2185B` disc with r=35. Inside the disc, at 72% scale, are the book and the flame:
  - Book: two white pages, `M23 63 Q37 56 49 63 L49 77 Q37 70 23 77 Z` and its mirror `M51 63 Q63 56 77 63 L77 77 Q63 70 51 77 Z`.
  - Flame: white `M50 24 C60 36 62 44 57 52 C54 57 46 57 43 52 C39 45 43 40 46 34 C47 40 49 41 51 38 C52 34 51 29 50 24 Z`, with a `#C2185B` inner flame `M50 41 C54 46 54 51 50 54 C46 51 46 46 50 41 Z`.
- **C:** the same tile with no gear. The book and flame are drawn at 112% scale with translate(-6,-8), and the inner flame is `#5E2B97`.
- Write every element as a plain shape, with no `<use>` or `<symbol>`, so that rasterisers handle it.

**Size map:** C is used for `favicon-16x16`, `favicon-32x32` and `favicon.ico` (16, 32 and 48). B is used for every other PNG, at the pixel size in its filename. `apple-touch-icon.png` and `-precomposed.png` are 180. For the mstile wide size, 310×150, centre the B tile at 150 px on a transparent canvas.

- [ ] **Step 1: Update the colour values in `themes.js`.**
- [ ] **Step 2: Write the two SVG files.**
- [ ] **Step 3: Rasterise in the scratchpad, not in the repo.** In a new folder, run `npm i sharp png-to-ico`. Write a script that reads both SVGs, writes each PNG in the size map into `app/public/`, and builds `favicon.ico` from C at 16, 32 and 48.
- [ ] **Step 4: Update the head, manifest, browserconfig and logo references** listed under Files.
- [ ] **Step 5: Run the app and check visually** (the run command is in `RA_HANDOFF.md`, using this branch). Check:
  - the tab icon is C;
  - the sign-in logo is B;
  - the light and dark app bars are purple;
  - accent buttons are readable in both themes. If white text on `#F06292` is used in dark mode, give dark-theme accent buttons dark text, and mark the change with an `// RA:` comment.
- [ ] **Step 6: Commit:** `RA: TAC colours and icons`.

### Task 5: Landing page

**Files:**
- Modify: `app/imports/client/ui/pages/Home.vue` (the whole template and its data)

- [ ] **Step 1: Rewrite the template in this layout.**
  - **Hero:** `h1` "The Abyssal Codex", with the subheading "The companion web app for Reverent Abyss". Keep the existing signed-in and signed-out buttons (Register / Sign In, or My Characters).
  - **Feature columns:** three columns, each using the existing `selling-points` markup:
    - `mdi-sword-cross`, "Built for Reverent Abyss": "2d10 rolls, the RA stat table and Mortality are built in, ready for the Character Base and Armoury libraries."
    - `mdi-bookshelf`, "Share your homebrew": "Build libraries of classes, gear and features and share them with your table."
    - `mdi-file-tree-outline`, "Live character sheets": "Sheets recompute in real time from equipment, features and buffs."
  - **Footer links:** "Reverent Abyss on itch.io", "GitHub" (the project link) and "Built on DiceCloud" (the credit link).
- [ ] **Step 2: Remove the DiceCloud content.** Delete the parallax section, the `highlightCards` screenshot grid and its data, and the Discord and Patreon footer entries. Leave the image files in `public/images` (a non-goal).
- [ ] **Step 3: Check in the running app** on desktop and at 375 px width, signed out and signed in, in both themes.
- [ ] **Step 4: Commit:** `RA: TAC landing page`.

### Task 6: Record the fork changes and do a final pass

**Files:**
- Modify: `RA_FORK_CHANGES.md` (add a "Branding and accounts" section listing the tier and the removed entry points, and add `tiers.test.js`, `tac-icon.svg` and `tac-icon-small.svg` to the new-files table)

- [ ] **Step 1: Update `RA_FORK_CHANGES.md`.**
- [ ] **Step 2: Run the full suite** with the Task 1 command. Expected: no new failures compared with `ra-main`.
- [ ] **Step 3: Do the manual pass in the running app.**
  - Visit `/feedback` and `/patreon-level-too-low`. The first should show NotFound; the second should show the reworded limit page.
  - Check the sidebar links.
  - Create an 11th character and confirm it is blocked with "account limit" wording.
  - Create a library.
  - Check that Account shows "Codex Bearer" and file storage shows 500 MB.
- [ ] **Step 4: Commit:** `RA: record the TAC rebrand in the fork notes`.
