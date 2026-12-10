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
- Done: **phase 4, shot tracking** (not yet tried on a device). Hole screen footer:
  ‹ | Score | Shots | Hit | ›. Hit → `ClubPicker` (suggested club from own median after 3 shots,
  else from loft; one tap saves). Start = GPS/test position, target = green centre or the
  tap-to-measure point. Next Hit closes the previous shot (`rechain` in `src/shots/shots.ts`);
  "On the green" ends the last one. Shot dots are draggable to fix positions. On holes with shots,
  strokes = shots + putts + penalties (SCORE stepper is read-only); marking a shot penalty/OB/lost
  adds a penalty stroke. Distance/offline are computed, not stored. Clubs with shots can't be deleted.
  `src/shots/shots.ts` imports `../geo/geo.ts` with the extension (needed for `node --test`;
  tsconfig has `allowImportingTsExtensions`).
- Done: **data collection for analysis** (migrations 4–6, not yet tried on a device). Per shot, five
  things the golfer can set in the club picker: lie (+ slope), planned shape (`intended_shape`), aim
  on the map, actual shape, and where it finished on the map. A finish marked by hand
  (`end_source = 'edited'`) is kept by `rechain` even when the next shot starts elsewhere (water drop,
  OB); otherwise a shot ends where the next starts. Each shot also records: where each point came from (`start_source`/`end_source`: gps | test | tee | edited |
  estimated; test/tee are excluded from stats and club suggestions), a lie picked by hand (surface incl.
  deep rough, slope up/down, ball above/below feet), the ball flight (hook/draw/straight/fade/slice), and
  how the aim was set (`target_source`: green | fairway | tapped | edited). When the green is out of
  reach, the default aim is the centreline point at the club's expected distance (`defaultTarget`).
  Phase 5 should read `listShotFacts()` (`src/db/stats.ts`) and filter with `analysable()`
  (`src/stats/shotData.ts`): flat per-shot facts with distance, offline and long/short already worked out.
- **Next: phase 5, club stats screens** (distance table, dispersion plot, filters) on top of the
  facts. `react-native-svg` is in Expo Go; ask before adding it.
- Not yet checked on a real device: the hole camera zoom (`altitude: span * 1.6` in
  `app/src/app/course/[slug].tsx`) is a guess and may need tuning.

## Running on the phone without the laptop (EAS Update)
- The app is published to Expo's servers with EAS Update (free plan) and opens in **Expo Go** from
  anywhere: `exp://u.expo.dev/bf03d19b-1aa6-4099-9068-510dae6a7b9d?channel-name=main&runtime-version=exposdk:58.0.0`
  (Expo project `@kyutayasuda/golf-map`, channel `main` → branch `main`). Confirmed working on the
  user's iPhone on 2026-12-10.
- Publish a new version: `npm run publish:ios` in `app/` (`eas update --branch main --platform ios
  --environment production`). iOS only: `--platform all` fails because the project has no web support.
- Keep `runtimeVersion: { policy: "sdkVersion" }` in app.json. Expo Go only loads updates whose runtime
  is `exposdk:<sdk>`; the `appVersion` policy that `eas update:configure` writes breaks this. Bumping the
  Expo SDK changes the runtime version, so the link above changes with it.
- Publishing uploads the JS bundle to Expo; anyone with the link can load it. No personal data is in it.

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
- `npm run publish:ios`: publish the current code so Expo Go on the phone gets it (see above)
- `npm test`: unit tests for geo, scoring, clubs, shots and the stats dataset (`node --test`, no Jest)
- `npm run typecheck` and `npx expo-doctor`
- `npx expo export --platform ios --output-dir <tmp>`: checks the iOS bundle compiles without a phone

## Git
Private repo https://github.com/kyutayasuda/golf-map-app, branch `main`. There's no `gh` CLI on this
machine, but plain `git push` works.
