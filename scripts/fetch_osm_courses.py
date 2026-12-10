"""Fetch golf course geometry from OpenStreetMap (free) via the Overpass API.

For each course boundary (an OSM way/relation tagged leisure=golf_course), downloads
every golf-related feature inside it and writes a GeoJSON FeatureCollection to
data/courses/<slug>.geojson, plus a structured per-hole summary in <slug>.holes.json.

Usage:  python scripts/fetch_osm_courses.py [slug ...]
Data © OpenStreetMap contributors, ODbL 1.0 — attribution required in the app.
"""
import json
import math
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]
USER_AGENT = "golf-map-prototype/0.1"

COURSES = [
    {"slug": "russell-vale", "name": "Russell Vale Public Golf Course", "osm": ("way", 30575410)},
    {"slug": "calderwood-valley", "name": "Calderwood Valley Golf Course", "osm": ("way", 439443950)},
    {"slug": "the-ridge", "name": "The Ridge Golf Course & Driving Range", "osm": ("way", 50875824)},
    {"slug": "massey-park", "name": "Massey Park Golf Course", "osm": ("way", 173947871)},
]

OUT_DIR = Path(__file__).resolve().parent.parent / "data" / "courses"


def overpass(query: str) -> dict:
    body = urllib.parse.urlencode({"data": query}).encode()
    for attempt in range(6):
        url = OVERPASS_URLS[attempt % len(OVERPASS_URLS)]
        req = urllib.request.Request(url, data=body, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception as e:  # busy server (429/502/504) or timeout: exponential backoff, rotate mirrors
            wait = 5 * 2 ** attempt
            print(f"  {url} error ({e}); retrying in {wait}s...", file=sys.stderr)
            time.sleep(wait)
    raise RuntimeError("Overpass failed repeatedly")


def boundary_query(osm_type: str, osm_id: int) -> str:
    return f"[out:json][timeout:60];{osm_type}({osm_id});out geom;"


def features_query(bbox) -> str:
    s, w, n, e = bbox
    b = f"{s},{w},{n},{e}"
    # Everything golf-ish in the course bbox, plus water/trees that are often tagged generically.
    # Filtered to the boundary polygon afterwards (Overpass area() is unreliable for these ways).
    return f"""
[out:json][timeout:120];
(
  nwr["golf"]({b});
  nwr["natural"~"water|wood|scrub|tree_row|wetland"]({b});
  nwr["water"]({b});
  nwr["landuse"="forest"]({b});
);
out geom;
"""


def point_in_ring(pt, ring):
    x, y = pt
    inside = False
    for i in range(len(ring) - 1):
        x1, y1 = ring[i]
        x2, y2 = ring[i + 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def near_or_inside(pt, rings, buffer_m=30):
    if any(point_in_ring(pt, r) for r in rings):
        return True
    return any(haversine_m(pt, v) <= buffer_m for r in rings for v in r)


def representative_point(geom):
    t, c = geom["type"], geom["coordinates"]
    if t == "Point":
        return c
    pts = c if t == "LineString" else c[0] if t == "Polygon" else c[0][0]
    return [sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)]


def stitch_rings(members):
    """Join way segments end-to-end into closed rings (OSM splits multipolygon outlines across ways)."""
    segs = [[[p["lon"], p["lat"]] for p in m["geometry"]] for m in members]
    rings = []
    while segs:
        ring = segs.pop(0)
        while ring[0] != ring[-1]:
            for i, seg in enumerate(segs):
                if seg[0] == ring[-1]:
                    ring += seg[1:]
                elif seg[-1] == ring[-1]:
                    ring += seg[::-1][1:]
                elif seg[-1] == ring[0]:
                    ring = seg[:-1] + ring
                elif seg[0] == ring[0]:
                    ring = seg[::-1][:-1] + ring
                else:
                    continue
                segs.pop(i)
                break
            else:
                break  # cannot close: broken data, drop it
        if len(ring) >= 4 and ring[0] == ring[-1]:
            rings.append(ring)
    return rings


def element_to_geometry(el: dict):
    if el["type"] == "node":
        return {"type": "Point", "coordinates": [el["lon"], el["lat"]]}
    if el["type"] == "way":
        coords = [[p["lon"], p["lat"]] for p in el.get("geometry", [])]
        if len(coords) >= 4 and coords[0] == coords[-1] and el["tags"].get("golf") != "hole":
            return {"type": "Polygon", "coordinates": [coords]}
        return {"type": "LineString", "coordinates": coords}
    if el["type"] == "relation":  # multipolygons: stitch member ways into closed rings
        outers = stitch_rings([m for m in el.get("members", []) if m.get("role") in ("outer", "") and m.get("geometry")])
        inners = stitch_rings([m for m in el.get("members", []) if m.get("role") == "inner" and m.get("geometry")])
        polys = [[o] + [i for i in inners if point_in_ring(i[0], o)] for o in outers]
        return {"type": "MultiPolygon", "coordinates": polys} if polys else None
    return None


def haversine_m(a, b):
    R = 6371000.0
    lon1, lat1, lon2, lat2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def polygon_centroid(coords):
    ring = coords[0]
    xs = [p[0] for p in ring[:-1]]
    ys = [p[1] for p in ring[:-1]]
    return [sum(xs) / len(xs), sum(ys) / len(ys)]


def summarise_holes(features):
    """Per-hole: number, par, handicap, centreline, tee point, green centre, length."""
    greens = [f for f in features if f["properties"].get("golf") == "green" and f["geometry"]["type"] == "Polygon"]
    holes = []
    for f in features:
        p = f["properties"]
        if p.get("golf") != "hole" or f["geometry"]["type"] != "LineString":
            continue
        line = f["geometry"]["coordinates"]
        length = sum(haversine_m(line[i], line[i + 1]) for i in range(len(line) - 1))
        end = line[-1]
        green = min(greens, key=lambda g: haversine_m(polygon_centroid(g["geometry"]["coordinates"]), end), default=None)
        green_centre = polygon_centroid(green["geometry"]["coordinates"]) if green else end
        holes.append({
            "ref": p.get("ref"),
            "name": p.get("name"),
            "par": p.get("par"),
            "handicap": p.get("handicap"),
            "osm_dist": p.get("dist"),
            "tee": line[0],
            "green_centre": green_centre,
            "centreline": line,
            "centreline_length_m": round(length, 1),
        })
    def key(h):
        try:
            return int(h["ref"])
        except (TypeError, ValueError):
            return 999
    return sorted(holes, key=key)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    report = []
    wanted = set(sys.argv[1:])  # optional: only fetch these slugs
    for c in COURSES:
        if wanted and c["slug"] not in wanted:
            continue
        print(f"Fetching {c['name']} ...")
        b_el = overpass(boundary_query(*c["osm"]))["elements"][0]
        b_geom = element_to_geometry(b_el)
        rings = b_geom["coordinates"] if b_geom["type"] == "Polygon" else [p[0] for p in b_geom["coordinates"]]
        bb = b_el["bounds"]
        pad = 0.0005  # ~50 m
        bbox = (bb["minlat"] - pad, bb["minlon"] - pad, bb["maxlat"] + pad, bb["maxlon"] + pad)
        time.sleep(2)
        data = overpass(features_query(bbox))
        b_props = dict(b_el.get("tags", {}), **{"@id": f"{b_el['type']}/{b_el['id']}", "@role": "course_boundary"})
        features = [{"type": "Feature", "geometry": b_geom, "properties": b_props}]
        seen = {(b_el["type"], b_el["id"])}
        for el in data["elements"]:
            k = (el["type"], el["id"])
            if k in seen:
                continue
            seen.add(k)
            geom = element_to_geometry(el)
            if not geom or not geom["coordinates"]:
                continue
            if el.get("tags", {}).get("leisure") == "golf_course":
                continue  # neighbouring course boundaries
            if not near_or_inside(representative_point(geom), rings):
                continue
            props = dict(el.get("tags", {}))
            props["@id"] = f"{el['type']}/{el['id']}"
            features.append({"type": "Feature", "geometry": geom, "properties": props})

        fc = {"type": "FeatureCollection",
              "properties": {"course": c["name"], "source": "OpenStreetMap (ODbL)", "osm": f"{c['osm'][0]}/{c['osm'][1]}"},
              "features": features}
        (OUT_DIR / f"{c['slug']}.geojson").write_text(json.dumps(fc), encoding="utf-8")
        holes = summarise_holes(features)
        (OUT_DIR / f"{c['slug']}.holes.json").write_text(json.dumps({"course": c["name"], "holes": holes}, indent=2), encoding="utf-8")

        counts = {}
        for f in features:
            t = f["properties"].get("golf") or f["properties"].get("natural") or f["properties"].get("landuse") or f["properties"].get("water") or "other"
            counts[t] = counts.get(t, 0) + 1
        report.append((c["name"], len(holes), counts))
        time.sleep(3)  # be polite to the free public Overpass server

    print("\n=== Coverage report ===")
    for name, n_holes, counts in report:
        print(f"\n{name}: {n_holes} hole centrelines")
        print("  " + ", ".join(f"{k}={v}" for k, v in sorted(counts.items(), key=lambda kv: -kv[1])))


if __name__ == "__main__":
    main()
