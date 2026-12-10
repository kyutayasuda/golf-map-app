# Golf GPS & Shot-Tracking App: Build Plan

## 1. Goals

**Core (like a typical golf GPS app)**
- Pick a course.
- Show live GPS distance to the green: front, centre and back.
- Show where you are on the current hole, on a satellite map.
- Enter a score for each hole.

**What sets this app apart**
- Choose a club for every shot.
- Record each shot: start point, end point, distance, and the lie at both ends (tee, fairway, rough, bunker, green).
- Per-club analysis: average distance, consistency, and left/right dispersion.

## 2. Tech stack (free to build and test)

| Area | Choice | Why |
|---|---|---|
| App framework | **React Native + Expo** (TypeScript) | One codebase for iPhone and Android. Test on your own phone for free with the Expo Go app. |
| Map | **react-native-maps** in satellite mode | Uses Apple Maps on iPhone and Google Maps on Android. Both mobile map SDKs are free at any usage. |
| GPS | **expo-location** | High-accuracy location, and lets you fake a location for testing at home. |
| Local storage | **expo-sqlite** | Rounds and shots are saved on the phone, so it works with no reception on the course. |
| Course data | The GeoJSON we already made in `data/courses/`, bundled in the app | No server needed. Works offline. |
| Geo maths | **@turf/turf** | Distances, point-in-polygon tests (to detect the lie) and line intersections. |
| Charts | **react-native-svg** / **victory-native** | Dispersion plots. |
| Later: cloud sync | Supabase free tier | Backups and multiple devices. Optional. |

Costs only start at publishing: Apple Developer is US$99 a year, Google Play is a one-off US$25.
The Esri imagery in the current viewer is fine for development, but a commercial app should use the
native maps above.

## 3. Data model

```
Course   (id, name, osm_id, geojson)                      ← bundled
Hole     (course_id, number, par, handicap, tee, green_centre, green_polygon, centreline)

Club     (id, name, type, loft?, active, sort_order)      ← your bag, e.g. "7i", "Driver"

Round    (id, course_id, started_at, finished_at, tee_set?, notes)
HoleScore(round_id, hole_number, strokes, putts, penalties, fairway_hit?, gir?)
Shot     (id, round_id, hole_number, seq,
          club_id,
          start_lat, start_lon, start_accuracy_m, start_lie,
          end_lat,   end_lon,   end_accuracy_m,   end_lie,
          distance_m,
          target_lat, target_lon,    -- where you were aiming (green centre by default)
          offline_m,                 -- + right / - left of the target line
          result: normal | penalty | ob | lost,
          created_at)
```

Recording each shot's **start point** together with the **target** is what makes dispersion analysis
possible. Distance alone wouldn't be enough.

## 4. How shot tracking works on the course

Phone GPS can't see where the ball lands, so a shot is marked **where you stand when you hit it**:

1. Stand at your ball. Tap **"Hit"**, then choose a club (your most likely club is pre-selected based on distance to the green).
2. The app saves your GPS position as the shot's start, and the target as the green centre. You can drag the target pin if you were aiming elsewhere, such as laying up.
3. Walk to your ball and tap **"Hit"** for the next shot. The previous shot's **end point is filled in from this position**, and its distance and offline value are calculated.
4. On the green, enter the **number of putts** instead of tracking them by GPS. Phone GPS is only accurate to about 3–5 m, which is too coarse for putts. The approach shot ends at the green, either at the green centre or where you tap.
5. Penalty, OB or lost ball: one button that adds a penalty stroke. The next shot can start from the same spot (stroke and distance) or from a drop point.
6. **The score is the count of shots + putts + penalties**, so tracking every shot fills in the scorecard automatically. You can also just enter a score without tracking shots.

**Automatic help**
- **Lie detection:** a point-in-polygon test against the course's fairway, bunker, green and tee shapes. Anywhere else counts as rough.
- **Automatic hole switching:** when you're close to the next hole's tee, the app suggests moving to it.
- **Accuracy guard:** if the GPS accuracy is worse than about 10 m, the app shows a warning and waits a few seconds for a better fix before saving.

## 5. Distance to the green

- **Centre:** distance from you to the green centre.
- **Front and back:** draw a line from you through the green centre and find where it crosses the green outline (using turf `lineIntersect`).
- **Pin:** defaults to the green centre. Tap the green to set today's pin position.
- **Distances to hazards:** for bunkers and water near your line of play, show the distance to carry and to reach each one.
- **Tap anywhere on the map:** shows the distance from you to that point and from that point to the green, like the current viewer.

## 6. Club analysis (stats screen)

For each club, using only shots with result `normal` that started from tee, fairway or rough:
- **Distance:** average, median, spread (P10–P90), and total shot count.
- **Dispersion plot:** each shot drawn relative to its own target line, with distance up the chart and left/right across. A 1-SD ellipse shows the typical shot shape.
- **Tendencies:** average miss left or right, and whether you tend to come up short or long relative to the target.
- **Filters:** by date range, course and lie.
- Club recommendation during a round uses these averages instead of guesses.

Note: what the app measures is **total distance (carry + roll)**, not carry. That's fine for club
selection. Carry would need a launch monitor.

## 7. Build phases

| Phase | What you get | Rough effort |
|---|---|---|
| **0. Setup** | Expo project, TypeScript, course data bundled, runs on your phone | 1 day |
| **1. Course & GPS** | Course list → hole view on satellite map, your position as a blue dot, front/centre/back distances, hole switching, tap-to-measure | 1 week |
| **2. Scorecard** | Score, putts, penalties per hole; round summary; round history saved locally | 3–4 days |
| **3. Bag setup** | Add, order and switch off your clubs | 1–2 days |
| **4. Shot tracking** | "Hit" button + club picker, automatic shot chaining, lie detection, editing or deleting shots, shot lines drawn on the hole map | 1–2 weeks |
| **5. Club stats** | Distance table, dispersion plot per club, filters | 1 week |
| **6. Polish** | Screen stays on during a round, battery-friendly GPS, offline map caching, CSV export, more courses | Ongoing |
| **7. Optional later** | Cloud sync and accounts, Apple Watch / Wear OS, strokes-gained stats, sharing rounds with friends | — |

Phases 1–2 give you a usable GPS and scorecard app. Phases 4–5 are the parts that set this app apart.

## 8. Testing without being on the course

- **Simulated GPS:** a dev menu where you tap the map to "teleport" there, plus a replay mode that walks a fake round along the hole centrelines.
- **Unit tests** for the geo maths: front/back distances, lie detection, offline calculation and shot chaining. These are the parts most likely to be wrong without anyone noticing.
- Then play a real round at Russell Vale. Its map data is the most accurate of the four courses.

## 9. Risks and how to handle them

| Risk | How to handle it |
|---|---|
| Phone GPS error of ±3–5 m | Save the accuracy with every point, warn when it's poor, and judge dispersion over many shots rather than single ones |
| Forgetting to tap "Hit" | Let shots be edited afterwards by dragging points on the map; optionally prompt when you've stopped near your last position |
| Gaps in OpenStreetMap data (e.g. Massey Park's rough fairway shapes) | Improve them in OpenStreetMap or with an in-app course editor, then re-run `fetch_osm_courses.py` |
| Battery drain | Track GPS at full rate only while the hole screen is open; slow it down when you're not moving |
| App store rules on location use | Ask for location only while the app is in use, not in the background |

## 10. Folder layout (proposed)

```
golf_map_app/
  app/                 Expo app (screens: Courses, Hole, Scorecard, Bag, Stats, RoundHistory)
    src/geo/           distance, front/back, lie detection, offline calculation (+ tests)
    src/db/            SQLite schema & queries
    assets/courses/    copied from data/courses at build time
  data/courses/        OSM exports (existing)
  scripts/             fetch_osm_courses.py, build_standalone_viewer.py (existing)
  viewer/              web viewer (existing, still useful for checking course data)
```
