"""Build viewer/standalone.html with all course data embedded (opens via double-click, no server)."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
src = (ROOT / "viewer" / "index.html").read_text(encoding="utf-8")
data = {}
for geo in sorted((ROOT / "data" / "courses").glob("*.geojson")):
    slug = geo.stem
    data[slug] = {
        "geo": json.loads(geo.read_text(encoding="utf-8")),
        "holes": json.loads((geo.parent / f"{slug}.holes.json").read_text(encoding="utf-8")),
    }

old = """  const [geo, h] = await Promise.all([
    fetch(`../data/courses/${slug}.geojson`).then(r => r.json()),
    fetch(`../data/courses/${slug}.holes.json`).then(r => r.json()),
  ]);"""
assert old in src, "viewer/index.html changed; update build script"
out = src.replace(old, "  const geo = structuredClone(EMBEDDED[slug].geo), h = EMBEDDED[slug].holes;")
out = out.replace("<script>\nconst COURSES", "<script>\nconst EMBEDDED = " + json.dumps(data) + ";\nconst COURSES", 1)
(ROOT / "viewer" / "standalone.html").write_text(out, encoding="utf-8")
print("wrote viewer/standalone.html", round(len(out) / 1024), "KB")
