# Golf Map App: context for Claude

A golf GPS app in the style of Hole19, with two extras: tracking every shot (which club, where from,
where to, how far) and per-club dispersion analysis. Full roadmap: [PLAN.md](PLAN.md). Run
instructions: [README.md](README.md).

## The user and their constraints
- Tests on an **iPhone using Expo Go**, with no Mac and no custom dev build. Only use libraries that
  are included in Expo Go: react-native-maps, expo-location, expo-sqlite, expo-keep-awake and expo-router.
  Don't use expo-maps (it needs a dev build).
- Prefers **free** approaches first: course data from OpenStreetMap, native Apple/Google maps.
  Ask before adding anything that costs money.
- Australian user: distances default to **metres**, with a yards toggle.

## Status (as of 2026-12-10)
- Done: PLAN.md **phases 0–1**: course list, hole map oriented tee→green, live front/centre/back
  distances, tap-to-measure, long-press "test position", metres/yards toggle.
- Done: **phase 2, the scorecard** (not yet tried on a device). Score/putts/penalties/fairway per hole
  from a panel on the hole screen (`src/components/ScorePanel.tsx`); a round starts on the first score
  entered. Scorecard + summary at `/round/[id]`, history at `/history` ("Rounds" on the course list).
  SQLite in `src/db/` (schema migrations by `PRAGMA user_version` in `db.ts`; append, never edit).
  Scoring maths in `src/scoring/score.ts` (unit-tested). GIR is computed, not stored. Unfinished rounds
  older than 16 h aren't resumed.
- Done: **phase 3, bag setup** (not yet tried on a device). `/bag` ("Bag" on the course list):
  switch clubs on/off, reorder with arrows, sort by loft; `/bag/edit` adds/edits/deletes with quick-add
  presets. New installs get a default 14-club bag (migration 2). Club logic in `src/bag/clubs.ts`
  (unit-tested), queries in `src/db/clubs.ts`. DB writes call `changed()` from `src/db/changes.ts`.
- **Next: phase 4, shot tracking**, then phase 5 club stats and dispersion. In phase 4, stop
  `deleteClub` from deleting clubs that have shots (offer switching off instead).
- Not yet checked on a real device: the hole camera zoom (`altitude: span * 1.6` in
  `app/src/app/course/[slug].tsx`) is a guess and may need tuning.

## Courses
Russell Vale, Calderwood Valley, The Ridge (Barden Ridge, Sutherland Shire), Massey Park (Concord).
Pipeline: `python scripts/fetch_osm_courses.py`, then `python scripts/build_app_courses.py`, which
regenerates `app/src/data/courses/` (don't edit those files by hand). The public Overpass servers are
often overloaded; the fetch script retries and rotates between mirrors.
Data © OpenStreetMap contributors (ODbL). The app must show this credit.

## Gotchas
- **Never keep this project in OneDrive.** OneDrive turns files in node_modules into cloud
  placeholders and Metro fails with `EINVAL readlink`. That's why the project moved to
  `C:\dev\golf_map_app`.
- `app/package.json` pins `react-dom` to the same version as `react`; without it, `npm install` fails
  with ERESOLVE.
- `npx expo lint` can't install eslint (it conflicts with expo-router's radix packages), and the failed
  install leaves eslint entries in package.json. Use `npm run typecheck` instead.
- Expo SDK 58: check the versioned Expo docs before using any Expo API (see `app/AGENTS.md`).

## Commands (run in `app/`)
- `npx expo start` (use `--tunnel` if the phone can't connect)
- `npm test`: geo, scoring and club unit tests (`node --test`, no Jest)
- `npm run typecheck` and `npx expo-doctor`
- `npx expo export --platform ios --output-dir <tmp>`: checks the iOS bundle compiles without a phone

## Git
Private repo https://github.com/kyutayasuda/golf-map-app, branch `main`. There's no `gh` CLI on this
machine, but plain `git push` works.
