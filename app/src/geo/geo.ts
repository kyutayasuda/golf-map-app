// Pure geo maths, no imports, so it can be unit-tested directly with `node --test`.
// Points are [lat, lon].

type P = [number, number];

const R = 6371008.8; // mean Earth radius, metres
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export const M_TO_YD = 1.0936133;

/** Great-circle distance in metres. */
export function distanceM(a: P, b: P): number {
  const dLat = rad(b[0] - a[0]);
  const dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing from a to b, degrees clockwise from north, 0..360. */
export function bearingDeg(a: P, b: P): number {
  const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]));
  const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

export function midpoint(a: P, b: P): P {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** Local flat projection (metres east, metres north) around an origin. Accurate to well under 1 m at golf-hole scale. */
export function toLocal(origin: P, p: P): [number, number] {
  return [rad(p[1] - origin[1]) * R * Math.cos(rad(origin[0])), rad(p[0] - origin[0]) * R];
}

export function pointInRing(p: P, ring: P[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i];
    const [yj, xj] = ring[j];
    if (yi > p[0] !== yj > p[0] && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export interface GreenDistances {
  front: number; // metres
  centre: number;
  back: number;
}

/**
 * Front / centre / back of the green as seen from the player: cast a ray from the
 * player through the green centre and find where it enters and leaves the green outline.
 * Falls back to centre ± 0 when the green outline is unknown or the ray misses it.
 */
export function greenDistances(player: P, centre: P, green: P[] | null): GreenDistances {
  const c = distanceM(player, centre);
  if (!green || green.length < 3) return { front: c, centre: c, back: c };

  const [dx, dy] = toLocal(player, centre);
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return { front: 0, centre: 0, back: 0 };
  const ux = dx / len;
  const uy = dy / len;

  // Intersect the ray (player + t*u, t >= 0) with each edge of the green outline.
  const ts: number[] = [];
  for (let i = 0; i < green.length; i++) {
    const a = toLocal(player, green[i]);
    const b = toLocal(player, green[(i + 1) % green.length]);
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const denom = ux * ey - uy * ex;
    if (Math.abs(denom) < 1e-12) continue; // parallel
    const t = (a[0] * ey - a[1] * ex) / denom; // distance along ray
    const s = (a[0] * uy - a[1] * ux) / denom; // position along edge 0..1
    if (t >= 0 && s >= 0 && s <= 1) ts.push(t);
  }
  if (ts.length === 0) return { front: c, centre: c, back: c };
  const inside = pointInRing(player, green);
  return { front: inside ? 0 : Math.min(...ts), centre: c, back: Math.max(...ts) };
}

/**
 * Signed perpendicular distance of point p from the line start→target, in metres
 * (+ = right of the line when looking from start to target). Used later for shot dispersion.
 */
export function offlineM(start: P, target: P, p: P): number {
  const [tx, ty] = toLocal(start, target);
  const [px, py] = toLocal(start, p);
  const len = Math.hypot(tx, ty);
  if (len === 0) return 0;
  return (px * ty - py * tx) / len;
}

/** Format a distance in metres for display in the chosen unit. */
export function fmt(m: number, unit: 'yd' | 'm'): string {
  return String(Math.round(unit === 'yd' ? m * M_TO_YD : m));
}
