# Backend upgrade plan (Meteor 2.16 → 3.x) with a live hotfix line

Status: agreed 2026-12-10 (option C). `ra-upgrade` exists; Phase 1 is in progress.

## Why upgrade

| Piece | Live today (`ra-main`) | Current |
| --- | --- | --- |
| Meteor | 2.16 (`app/.meteor/release`) | 3.5.x |
| Node (server) | 14.21.3 (`deploy/production/Dockerfile`), end of life since April 2023 | 22 (what Meteor 3.5 bundles) |
| Server code style | Fibers: synchronous `find().fetch()`, `insert`, `update` | async only (`*Async` APIs, `await`) |
| Front end | Vue 2.6 + Vuetify 2.6 via `akryum:vue-component`, Vue 2 end of life since Dec 2023 | Vue 3 + Vuetify 3, built with rspack |
| Database | MongoDB 7.0 in production | already fine, no change needed |

Node 14 no longer gets security fixes, and the A1 server is public, so the Node jump is the part that matters most. The front-end move is the biggest amount of work.

## What upstream DiceCloud has done

- `develop` has not moved since 88fc9c8 (Jan 2026), which is what we forked from.
- Upstream branch `DC-16-migrate-to-meteor-3` (21 commits, Apr 9 to Nov 10 2026, not merged): Meteor 3.5.4, Node 22, Vue 3 + Vuetify 3, rspack, `quave:synced-cron`, `aldeed:collection2@5`, discord.js 14, and a TypeScript/Zod pass. It touches 823 files (+44.6k / −42.0k). Its first commit is titled "Machine translation to Meteor 3, vue 3 composition, vuetify 3", and its latest is "Zod schemas WIP", so it is still in progress.
- Our fork changes 205 files under `app/` versus upstream. **101 of those are also rewritten on upstream's Meteor 3 branch**, including most of the RA hotspots in `RA_FORK_CHANGES.md` (`applyActionProperty.ts`, `applyDamagePropTask.ts`, `applyCheckTask.ts`, `computeVariableAsAttribute.js`, `DialogStack.vue`, `CheckInput.vue`, `AdvantageInput.vue`, `Sidebar.vue`, `Home.vue`, ...).

So merging upstream's branch later means re-applying roughly half of the RA work by hand. That is still probably less work than doing Vue 3 ourselves, but it isn't a merge, it's a port.

## Branching: keep live fixes flowing

```
ra-main ──●──●──hotfix──●──hotfix──●──────────────●── (live, deployed by update.sh)
           \           \          \              /
ra-upgrade  ●──up──up───●──up──up──●──up──up────●     (merge ra-main in, never the reverse until cut-over)
```

1. **`ra-main` stays the live line.** Nothing changes for fixes: one `ra/<topic>` branch per fix, PR into `ra-main`, deploy with `sh update.sh`. RA content and rules work keeps going here too.
2. **`ra-upgrade` is a new long-lived branch** cut from `ra-main`. Upgrade work goes in `ra-upgrade/<topic>` branches with PRs into `ra-upgrade`.
3. **Forward-merge `ra-main` into `ra-upgrade` after every merged fix** (or at least weekly). Use a merge, not a rebase, so the history of both lines stays intact. Never merge `ra-upgrade` back into `ra-main` until cut-over.
4. **Anything that works on both stacks lands on `ra-main` first**, then flows forward. This keeps `ra-upgrade` small (see Phase 1).
5. **Staging:** `update.sh` already takes `BRANCH=...` and the bundle workflow builds whatever ref it is given. Add a second compose project on the A1 (own port, own Mongo volume restored from a production backup) and deploy it with `BRANCH=ra-upgrade`. Production is never pointed at `ra-upgrade` until cut-over.
6. **Cut-over:** freeze `ra-main` briefly, last forward merge, back up production, deploy `ra-upgrade` to staging against a fresh copy of prod data, smoke test, then merge `ra-upgrade` into `ra-main` and run `update.sh`. Tag the last Meteor 2 release (for example `tac-v1.x-meteor2`) so rollback is `git checkout` of that tag plus `restore.sh`.

## Phases, lowest risk first

### Phase 0: safety net (on `ra-main`, ships live, low risk)
- Get the whole test suite green and stable in `deploy/dev` (the six suites still on the 8s timeout).
- Prove `backup.sh` / `restore.sh` round-trip into a throwaway stack.
- Add the staging compose project described above.

### Phase 1: go async while still on Meteor 2.16 (on `ra-main`, ships live, medium risk)
Meteor 2.16 already has `findOneAsync`, `insertAsync`, `updateAsync`, `fetchAsync`, `countAsync` and async methods/publications. This is the path Meteor recommends, and it means most of the risky server work ships and gets tested live in small pieces instead of piling up on a branch.
- About 300 synchronous collection calls in `app/imports` and `app/server` (rough grep), and 4 files using `Fiber` / `wrapAsync` / `Promise.await` (`authenticateUserByToken.js`, `archiveCreatureToFile.js`, `updatePatreonDetails.js`, `dbv3.ts`).
- Convert one area at a time (engine, creature methods, library, publications, REST), each as its own `ra/async-<area>` PR.
- Swap packages that have Meteor 3 versions and also run on 2.16 where possible (for example `littledata:synced-cron` → `quave:synced-cron`, as upstream did).
- Drop the `request` npm package (deprecated) for `fetch`.

### Phase 2: Meteor 3 + Node 22 (on `ra-upgrade`, high risk)
- `meteor update --release 3.5.x`, Node 22 in all Dockerfiles (`deploy/production`, `deploy/dev`, `deploy/arm-poc`), rebuild `sharp` / `bcrypt` native modules for ARM (`verify-native.js` already checks this).
- **`aldeed:collection2` 3.5.0 → 4.x, `aldeed:schema-index` → 4.0, and SimpleSchema from the Meteor package.** On Meteor 2.16 the `*Async` writes call the sync ones, so collection2 3.5.0 still validates them (checked with a test on 2026-12-11). On Meteor 3 they are native and 3.5.0 would skip validation, so this must land with the Meteor 3 bump. collection2 4.2.2 alone stops the server booting (`Collection2.on is not a function` from schema-index 3.1.1). schema-index 4.0 needs the `aldeed:simple-schema` Meteor package, so the 79 files importing npm `simpl-schema` switch to `meteor/aldeed:simple-schema` in the same step.
- Replace or drop packages with no Meteor 3 version: `peerlibrary:reactive-publish`, `peerlibrary:subscription-data`, `simple:rest*`, `zodern:fix-async-stubs`, the `lmieulet` coverage packages. Upstream's branch shows which replacements it chose.
- **The blocker:** `akryum:vue-component` (the Vue 2 `.vue` compiler) is unmaintained and not built for Meteor 3; upstream dropped it for rspack. Needs a quick spike to confirm it cannot be made to work. Either build Vue 2 through Meteor's rspack integration with `vue-loader` 15, or do Phase 3 at the same time. This decision drives the whole schedule; see "Decision" below.

### Phase 3: Vue 3 + Vuetify 3 (on `ra-upgrade`, highest effort)
- About 350 `.vue` files. Vuetify 3 renames or reworks many components (`v-list-item` content slots, `v-data-table`, dialogs, theme API), so `DialogStack.vue`, the roll prompts and the character sheet need hands-on checking.
- Keep DiceCloud's editable, modular style: no RA rules move into Vue or engine code during the port; formulas and values stay in libraries and properties.

## What we take from upstream's Meteor 3 branch

Surveyed 2026-12-12 at upstream `2a1011de` (10 Nov 2026, "Zod schemas WIP"). We use it as a parts list, not a merge: it bundles Meteor 3.5 with Vue 3, Vuetify 3, rspack and an unfinished TypeScript/Zod rewrite. Each item is its own step; "ra-main" items work on 2.16 and ship live, "ra-upgrade" items need Meteor 3.

| Step | Where | From upstream | Notes |
| --- | --- | --- | --- |
| Replace `batchInsert` with sequential `await insertAsync` loops, bulk updates via a `bulkWrite` helper | ra-main | `engine/shared/bulkWrite.ts`, the insert loops in restore/import/duplicate/insertFromLibrary/copy methods | Removes `mikowals:batch-insert`, the last Fibers-only package in our insert code |
| Publications off `peerlibrary:reactive-publish` / `subscription-data` | ra-main where possible | `server/publications/*.ts` | Two patterns: async read-once returning cursors (stops updating live, e.g. library subscriptions, lost access) or manual `observeChanges` with `added/changed/removed`. Use `observeChanges` wherever the sheet relies on live updates |
| `littledata:synced-cron` → `quave:synced-cron` | ra-main if it runs on 2.16, else ra-upgrade | `.meteor/packages` | Same `SyncedCron` API, only the import changes |
| REST: drop `simple:rest*`, keep `simple:json-routes` + `rest-json-error-handler` | ra-upgrade | `server/rest/middleware/parseBearerToken.js` | |
| `aldeed:collection2` 5 + `aldeed:simple-schema` 3, drop `aldeed:schema-index` | ra-upgrade, with the Meteor 3 bump | `.meteor/packages` | Avoids the schema-index crash seen with collection2 4. Upstream keeps npm `simpl-schema` imports alongside |
| **Admin and docs permissions on the `roles` package** | ra-upgrade | `api/users/Users.ts` (creates `admin`, `contributor`, `DOCS_EDIT`), `sharingPermissions.ts`, `Docs.ts` | Upstream's switch is half done; we finish it: (1) publish the user's own role assignments to the browser; (2) switch `client/ui/router.js` admin checks and `DocToolbar.vue` to `Roles.userIsInRole`; (3) one name for the docs role (`DOCS_EDIT` replaces our `docsWriter`, also in `server/publications/docs.js`); (4) make upstream's remaining sync `Roles.userIsInRole` in `sharingPermissions.ts` async; (5) one-off migration moving `user.roles` into the package (Darryn is the only admin today), then drop the `roles` field from the user schema and publications; (6) check Darryn still has admin and docs rights afterwards. Until the migration runs, admin checks refuse him |
| Node 22 Dockerfiles, `mongo:7`, `MONGO_URL` with `authSource=admin`, `engines` node 22 / npm 10 | ra-upgrade | `Dockerfile`, `docker-compose.yml`, `package.json` | Adapt to our `deploy/production` (A1, ARM) and `deploy/dev` |
| Cross-check our async conversions | reference only | 18 server files with mostly-async diffs (tabletop methods, `addEmail`/`removeEmail`, `insertAction`/`runAction`/`updateAction`, `writeErrorsAndPropCount.js`, `assertUserHasFileSpace.ts`, `limitLoginTokens.js`, REST `creature.js`) | Ours are already converted (PRs 30 to 36); use theirs to spot misses |

Not taken: Vue 3 / Vuetify 3 / rspack (Phase 3, its own decision), the Zod schema rewrite, `Docs.ts` startup seeding (disabled upstream with a TODO), and upstream's `tabletopUsers` publication, which still lists any tabletop's usernames to any caller (fix ours separately).

## Decision: how to get to Meteor 3

- **A. Port RA onto upstream's `DC-16-migrate-to-meteor-3`** once it is further along. Least front-end work for us, but we re-apply ~100 files of RA changes by hand, and we depend on an unfinished, unmerged branch.
- **B. Our own staged upgrade** (Phases 1 to 3 above), borrowing from upstream's branch file by file where it helps. Most control, keeps live in step, but we do the Vue 3 work ourselves.
- **C. Phase 0 and 1 now, decide A vs B later.** Phases 0 and 1 are needed either way, ship live, and make both A and B smaller. By the time they are done, upstream's branch will be either merged, further along, or clearly stalled.

Recommendation: **C**.
