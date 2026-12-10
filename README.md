# Golf map app

See [PLAN.md](PLAN.md) for the full build plan. Done so far: phase 0 (setup), phase 1 (course and GPS), phase 2 (scorecard), phase 3 (bag setup) and phase 4 (shot tracking).

## Mobile app (`app/`): run it on your iPhone

1. Install **Expo Go** from the App Store.
2. In a terminal:
   ```
   cd app
   npx expo start
   ```
3. Scan the QR code with the iPhone Camera app. It opens in Expo Go.
   Your PC and phone must be on the same Wi-Fi. If the phone can't connect (common on work
   networks), use `npx expo start --tunnel` instead.

What the app does now:
- A course list, sorted by distance once it knows your location.
- A hole view on satellite imagery, with the tee at the bottom and the green at the top.
- Live distances to the front, centre and back of the green.
- Tap the map to measure from you to that point and from that point to the green.
- Prev / next hole buttons, plus a prompt to switch when you're standing on another hole's tee.
- **Test mode:** long-press the map to pretend you're standing there. Off the course, distances are measured from the tee.
- Metres / yards toggle (top right).

Dev commands (run in `app/`): `npm test` (geo maths unit tests), `npm run typecheck`, `npx expo-doctor`.
After changing course data: `python scripts/build_app_courses.py` regenerates `app/src/data/courses/`.

## Course data (free: OpenStreetMap)

Course geometry comes from OpenStreetMap via the public Overpass API. It costs nothing,
but the app must show this credit: "© OpenStreetMap contributors (ODbL)".

```
python scripts/fetch_osm_courses.py              # all courses
python scripts/fetch_osm_courses.py the-ridge    # just one
```

Output goes in `data/courses/`:
- `<slug>.geojson`: every feature on the course (boundary, holes, tees, fairways, greens, bunkers, water, paths, pins)
- `<slug>.holes.json`: one entry per hole with number, par, handicap, tee point, green centre, centreline and length

To add a course, find its `leisure=golf_course` way or relation ID on openstreetmap.org
and add it to `COURSES` in the script.

## Viewer

The quickest way to look at the courses is to double-click `viewer/standalone.html`.
It needs no server. After re-fetching course data, rebuild it with
`python scripts/build_standalone_viewer.py`. To open a specific course, add its slug to
the end of the link, for example `standalone.html#massey-park`.

To run the viewer from a local server instead:

```
python -m http.server 8000
```
Then open http://localhost:8000/viewer/. It draws the course over satellite imagery.
You can step through the holes, and clicking the map gives the distance from the tee
and the distance to the green.
