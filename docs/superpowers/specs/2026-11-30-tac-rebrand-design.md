# The Abyssal Codex — basic rebrand (design)

Date: 2026-11-30 · Branch: `ra/tac-rebrand` (off `ra-main`)

## Intent

The fork still presents itself as DiceCloud, a 5e tool funded by Patreon. It is
now the web app for the Reverent Abyss TTRPG and needs to say so. The game itself
is in playtest and has almost no visual identity yet (one itch.io cover image), so
this is a light rebrand, not a design system.

- App name: **The Abyssal Codex** (short form **TAC**). Chosen by the system's creator.
- Game name: **Reverent Abyss**. The itch.io cover art misspells it "Reverant";
  that spelling must not be copied.
- Reference: https://ulier-giles.itch.io/reverent-abyss

## Goals

1. **Name.** Every user-facing "DiceCloud" becomes "The Abyssal Codex" (or "TAC"
   where space is tight). Covers the default page title, the sidebar, the About
   page and its route title, sign-in/register text, account emails, the PWA
   manifest and the docs/markdown pages.
2. **Colours.** Move the theme away from DiceCloud red toward the cover art's
   colours, purple and a rose medallion. Both palettes live in
   `imports/client/ui/themes.js`.
3. **Landing page.** Replace `Home.vue`'s 5e/Patreon pitch with a page about TAC
   and Reverent Abyss.
4. **Icon.** Replace the crown-dice favicon and touch icons with an RA mark.
5. **Links.**
   - Remove every visible Patreon link and button: the sidebar, the home footer,
     "Increase Patreon tier", the tier-too-low page, the Account page's Patreon
     section and "Sign in with Patreon".
   - Point the GitHub link at `https://github.com/yologamerz21/DiceCloud-x-Reverent-Abyss`.
   - Add a "Built on DiceCloud" credit linking to `https://github.com/ThaumRystra/DiceCloud`.
6. **Feedback.** Remove the Feedback page, its route and its sidebar entry. It only
   embeds DiceCloud's Discord.
7. **Account tier.** One tier for every user (approach A below).

## Non-goals

- A full visual redesign, new typography or a logo suite.
- Renaming functional DiceCloud references: "Import from a DiceCloud instance",
  migration code, `dicecloud` identifiers in code, and the License or GPL notices.
- Removing the Patreon server code. It stays dormant; only the UI goes.
- Deleting the tabletop feature's code.

## Anti-goals

- Any user-facing page still sending people to DiceCloud's Patreon or Discord.
- Losing the GPL attribution to DiceCloud.
- Existing users losing characters because of the new limit.

## Approaches considered (account tier)

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | One tier for everyone: 10 characters, library creation, 500 MB, no tabletops | Smallest change and no admin work. Anyone can publish libraries, which is fine during playtest. |
| B | Base tier, plus a "Scribe" tier for library creation, granted by hand after an off-app application | Keeps content curated, but needs manual approvals and a grant command. |
| C | B plus an in-app application queue and admin page | Most polished, but the most code. Overkill until strangers are signing up. |

The user picked A because it matches their needs. The tier table should stay a
table, so that B can be added later by adding a row and a flag.

## Decided design

### Tier (A)

- In `imports/api/users/patreon/tiers.js`, every user resolves to a single
  `TAC_TIER`:
  `{ name: 'Codex Bearer', characterSlots: 10, tabletopSlots: 0, fileStorage: 500, invites: 0, paidBenefits: true }`.
  `paidBenefits: true` is what enables libraries, collections, sharing and
  copying to a library.
- `getUserTier` and `getTierByEntitledCents` return `TAC_TIER` regardless of
  Patreon state or the `disablePatreon` setting. Retire `disablePatreon` from the
  example settings and `.env.example` files; it no longer changes anything.
- Tabletops: `tabletopSlots: 0` blocks creating them, and the sidebar
  "Tabletops" entry is hidden. Routes and code remain.
- Existing accounts with more than 10 characters keep them all. The existing
  "over the limit" logic already allows this and only blocks new creation.
  Archive-restore is blocked the same way.
- The UI wording "Patreon tier" becomes "account".

### Colours (claude's proposal — adjustable after seeing it)

| | light | dark |
|---|---|---|
| primary | `#5E2B97` deep purple | `#B39DDB` soft purple |
| accent | `#C2185B` rose | `#F06292` rose |
| secondary, error, warning, info, success | unchanged | unchanged |

### Landing page (claude's proposal)

```
            THE ABYSSAL CODEX
  The companion web app for Reverent Abyss
      [Register]  [Sign in]   (or [My Characters])

  Built for RA          Your homebrew,          Live sheets
  Character base &      shared as libraries     Computed from gear,
  Armoury ready                                 features and buffs

  Reverent Abyss on itch.io · GitHub · Built on DiceCloud (GPL)
```

Drop the DiceCloud parallax image and screenshot cards; they show the 5e product.

### Icon (concept B chosen by the designer; concept C for small sizes, chosen by the user, 2026-11-30)

**B — main mark.** The cover's medallion, simplified, sits on the cover's purple
(`#5E2B97`) as a rounded-square tile with a radius of about 20% of its size. The
medallion has white gear teeth and a white ring around a rose (`#C2185B`) disc.
Inside the disc are a white open book and a white flame with a rose inner flame.
The crossed rapiers are left out.

**C — small mark.** The same purple tile with no gear: a larger white open book
and a white flame with a purple inner flame. It stays legible at tab size.

| Use | Mark |
|---|---|
| `favicon-16x16.png`, `favicon-32x32.png`, `favicon.ico` (browser tab) | C |
| `favicon-96x96`, `favicon-194x194`, Apple touch, Android chrome, mstile PNGs | B |
| Sign-in, Register and Reset-password logos; printed character sheet watermark (replacing `crown-dice-logo-cropped-transparent.png`) | B |

Keep both as SVG sources in `app/public/` (`tac-icon.svg` for B and
`tac-icon-small.svg` for C), and generate every PNG and `favicon.ico` from them.
Use the existing filenames so no markup changes, and add a cache-busting query
version in `manifest.json`. These are placeholders until the creator has an
official mark.

## Left to the builder

- Exact copy on the About and sign-in pages, kept short and factual.
- How to rasterise the SVG (any local tool).
- Whether the `PatreonLevelTooLow` route becomes a generic "limit reached" page
  or redirects home.
- Verification: run the app locally and check the home page, sidebar, sign-in,
  account, character list (the limit of 10), library creation and both themes.
