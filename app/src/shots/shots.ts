// Pure shot-tracking logic: no React, no database. Unit-tested in shots.test.ts.
import type { Course, LatLon, Ring } from '../course/types';
import type { ClubSpec } from '../bag/clubs';
// Runtime import needs the .ts extension so `node --test` can load it directly.
import { distanceM, offlineM, pointInRing, toLocal } from '../geo/geo.ts';

/** Surface the ball sits on. 'deep_rough' is only ever chosen by hand; detection can't tell rough depth. */
export type Lie = 'tee' | 'fairway' | 'rough' | 'deep_rough' | 'bunker' | 'green' | 'water';
/** Slope along the line of play. */
export type UpDown = 'level' | 'uphill' | 'downhill';
/** Slope across the stance: ball above the feet = toe of the club up; below = toe down. */
export type SideSlope = 'level' | 'ball_above' | 'ball_below';

/** Lie at a shot's start as recorded. Slopes are null when not recorded (not the same as level). */
export interface StartLie {
  surface: Lie;
  slope: UpDown | null;
  sideSlope: SideSlope | null;
}

/** Ball flight, as the golfer saw it (for a right-hander: hook/draw curve left, fade/slice right). */
export type ShotShape = 'hook' | 'draw' | 'straight' | 'fade' | 'slice';
export const SHAPES: ShotShape[] = ['hook', 'draw', 'straight', 'fade', 'slice'];
export const SHAPE_LABEL: Record<ShotShape, string> = { hook: 'Hook', draw: 'Draw', straight: 'Straight', fade: 'Fade', slice: 'Slice' };

/**
 * How the aim point was set: green = green centre (in reach) · fairway = down the centreline at the
 * club's expected distance · tapped = marked on the map before the shot · edited = dragged afterwards.
 */
export type TargetSource = 'green' | 'fairway' | 'tapped' | 'edited';
export const TARGET_SOURCE_LABEL: Record<TargetSource, string> = {
  green: 'the green', fairway: 'down the fairway', tapped: 'your marked spot', edited: 'your marked spot',
};

/** Surfaces offered when picking a lie by hand. */
export const PICKABLE_LIES: Lie[] = ['tee', 'fairway', 'rough', 'deep_rough', 'bunker', 'green'];
export const SLOPE_LABEL: Record<UpDown, string> = { level: 'Level', uphill: 'Uphill', downhill: 'Downhill' };
export const SIDE_SLOPE_LABEL: Record<SideSlope, string> = {
  level: 'Level',
  ball_above: 'Ball above feet (toe up)',
  ball_below: 'Ball below feet (toe down)',
};
export type ShotResult = 'normal' | 'penalty' | 'ob' | 'lost';
/**
 * Where a shot's start or end point came from, so analysis can trust or skip it:
 * gps = the phone's real position · test = long-press test position · tee = no GPS on the hole, so
 * the tee was used · edited = dragged on the map · estimated = assumed (e.g. green centre).
 */
export type PointSource = 'gps' | 'test' | 'tee' | 'edited' | 'estimated';

export const LIE_LABEL: Record<Lie, string> = {
  tee: 'Tee', fairway: 'Fairway', rough: 'Rough', deep_rough: 'Deep rough', bunker: 'Bunker', green: 'Green', water: 'Water',
};
export const RESULT_LABEL: Record<ShotResult, string> = { normal: 'Normal', penalty: 'Penalty', ob: 'OB', lost: 'Lost' };

/** GPS accuracy worse than this (metres) gets a warning before a shot is saved. */
export const POOR_ACCURACY_M = 10;

export interface Shot {
  id: number;
  roundId: number;
  holeNumber: number;
  seq: number;
  clubId: number | null;
  start: LatLon;
  startAccuracyM: number | null;
  startLie: Lie;
  /** True when the golfer picked the surface; false when it was detected from the map. */
  startLieManual: boolean;
  startSlope: UpDown | null;
  startSideSlope: SideSlope | null;
  startSource: PointSource;
  end: LatLon | null;
  endAccuracyM: number | null;
  endLie: Lie | null;
  endSource: PointSource | null;
  target: LatLon;
  targetSource: TargetSource;
  /** The shape the golfer planned to hit. */
  intendedShape: ShotShape | null;
  /** The shape the ball actually flew. */
  shape: ShotShape | null;
  result: ShotResult;
  createdAt: number;
}

type Features = Course['features'];

const inAny = (p: LatLon, rings: Ring[]) => rings.some((r) => r.length >= 3 && pointInRing(p, r));

/**
 * Lie at a point from the course's OSM shapes. Most specific first: green, bunker, water, tee,
 * fairway; anywhere else counts as rough.
 */
export function detectLie(p: LatLon, f: Features, holeGreen: Ring | null = null): Lie {
  if ((holeGreen && holeGreen.length >= 3 && pointInRing(p, holeGreen)) || inAny(p, f.green)) return 'green';
  if (inAny(p, f.bunker)) return 'bunker';
  if (inAny(p, f.water)) return 'water';
  if (inAny(p, f.tee)) return 'tee';
  if (inAny(p, f.fairway)) return 'fairway';
  return 'rough';
}

export interface ShotMetrics {
  distanceM: number;
  /** + right / − left of the start→target line. */
  offlineM: number;
}

/** Distance and offline for a shot whose end is known; null while the shot is still open. */
export function shotMetrics(s: Pick<Shot, 'start' | 'end' | 'target'>): ShotMetrics | null {
  if (!s.end) return null;
  return { distanceM: distanceM(s.start, s.end), offlineM: offlineM(s.start, s.target, s.end) };
}

/**
 * Shots whose distance says something about the club: a normal result, ended, not from the green,
 * and both points real positions (not a test position or the tee fallback).
 */
export function countsForStats(s: Shot): boolean {
  const real = (p: PointSource | null) => p !== 'test' && p !== 'tee';
  return s.result === 'normal' && s.end !== null && s.startLie !== 'green' && real(s.startSource) && real(s.endSource);
}

/**
 * Fix up the shot chain on one hole (shots in play order): each shot ends where the next one
 * starts, with that shot's start lie (detected or picked by hand) as its end lie.
 * - An end the golfer marked on the map (endSource 'edited') is always kept, even if the next shot
 *   starts elsewhere (a drop after water, a ball found off a GPS error).
 * - OB and lost balls have no end unless marked (the next shot is replayed or dropped elsewhere).
 * - The last shot keeps whatever end it has ("On the green" or marked), or stays open.
 */
export function rechain<
  T extends Pick<Shot, 'start' | 'startAccuracyM' | 'startLie' | 'startSource' | 'end' | 'endAccuracyM' | 'endLie' | 'endSource' | 'result' | 'seq'>,
>(
  shots: T[],
  lieAt: (p: LatLon) => Lie,
): T[] {
  return shots.map((s, i) => {
    const next = shots[i + 1];
    const base = { ...s, seq: i + 1 };
    if (base.endSource === 'edited' && base.end) return { ...base, endLie: base.endLie ?? lieAt(base.end) };
    if (s.result === 'ob' || s.result === 'lost') return { ...base, end: null, endAccuracyM: null, endLie: null, endSource: null };
    if (!next) return base.end ? { ...base, endLie: base.endLie ?? lieAt(base.end) } : base;
    return { ...base, end: next.start, endAccuracyM: next.startAccuracyM, endLie: next.startLie, endSource: next.startSource };
  });
}

/** Score on a hole with tracked shots: every shot, plus putts, plus penalty strokes. */
export function derivedStrokes(shotCount: number, putts: number | null, penalties: number): number {
  return Math.max(1, shotCount + (putts ?? 0) + penalties);
}

/**
 * Rough expected total distance (metres) for a club from its loft, for an average amateur, used
 * until there are enough recorded shots with that club. Driver ≈ 215 m, 7 iron ≈ 140 m, SW ≈ 65 m.
 */
export function typicalDistanceM(club: Pick<ClubSpec, 'type' | 'loft'>): number | null {
  if (club.type === 'putter') return null;
  const loft = club.loft ?? { driver: 10.5, wood: 16, hybrid: 22, iron: 32, wedge: 52 }[club.type];
  return Math.max(20, 215 - (loft - 10.5) * 3.3);
}

/** Median of a non-empty list. */
export function median(xs: number[]): number {
  const s = xs.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Shots with a club needed before its own median replaces the loft-based guess. */
export const MIN_SHOTS_FOR_AVERAGE = 3;

/**
 * The club most likely to be hit: the one whose expected distance is closest to the distance
 * left. Expected = median of the golfer's own shots with it when there are enough, else from loft.
 * Putters are never suggested.
 */
/** Expected distance with a club: own median once there are enough shots, else the loft-based guess. */
export function expectedDistanceM(club: Pick<ClubSpec, 'type' | 'loft'> & { id: number }, history: Map<number, number[]>): number | null {
  if (club.type === 'putter') return null;
  const own = history.get(club.id);
  return own && own.length >= MIN_SHOTS_FOR_AVERAGE ? median(own) : typicalDistanceM(club);
}

export function suggestClub<C extends Pick<ClubSpec, 'type' | 'loft'> & { id: number }>(
  distanceToTargetM: number,
  clubs: C[],
  history: Map<number, number[]>,
): C | null {
  let best: C | null = null;
  let bestErr = Infinity;
  for (const c of clubs) {
    const expected = expectedDistanceM(c, history);
    if (expected === null) continue;
    const err = Math.abs(expected - distanceToTargetM);
    if (err < bestErr) {
      best = c;
      bestErr = err;
    }
  }
  return best;
}

/**
 * Where an approach shot ends when the golfer says "On the green": their own position if it's on
 * (or within a few metres of) the green, otherwise the green centre.
 */
export function greenLanding(me: LatLon, greenCentre: LatLon, green: Ring | null): LatLon {
  if (green && green.length >= 3 && pointInRing(me, green)) return me;
  if (distanceM(me, greenCentre) <= (green ? 5 : 15)) return me;
  return greenCentre;
}

/** How far along a polyline (metres from its first point) the closest point to `p` is. */
export function alongLineM(line: LatLon[], p: LatLon): number {
  let best = Infinity;
  let bestAlong = 0;
  let cum = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = toLocal(p, line[i]);
    const [bx, by] = toLocal(p, line[i + 1]);
    const ex = bx - ax;
    const ey = by - ay;
    const len2 = ex * ex + ey * ey;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * ex + ay * ey) / len2));
    const d = Math.hypot(ax + t * ex, ay + t * ey);
    const segLen = Math.sqrt(len2);
    if (d < best) {
      best = d;
      bestAlong = cum + t * segLen;
    }
    cum += segLen;
  }
  return bestAlong;
}

/** The point `s` metres along a polyline (clamped to its ends). */
export function pointAlongLine(line: LatLon[], s: number): LatLon {
  let left = Math.max(0, s);
  for (let i = 0; i < line.length - 1; i++) {
    const seg = distanceM(line[i], line[i + 1]);
    if (left <= seg) {
      const t = seg === 0 ? 0 : left / seg;
      return [line[i][0] + t * (line[i + 1][0] - line[i][0]), line[i][1] + t * (line[i + 1][1] - line[i][1])];
    }
    left -= seg;
  }
  return line[line.length - 1];
}

/** Within this much of a club's expected distance, the green counts as reachable and is the target. */
export const REACH_MARGIN_M = 15;

/**
 * Default aim for a shot when the golfer hasn't tapped one: the green centre if it's within reach
 * of the club, otherwise the point down the hole's centreline at the club's expected distance (so a
 * drive on a dogleg is judged against the fairway, not a line straight at the green).
 */
export function defaultTarget(start: LatLon, centreline: LatLon[], greenCentre: LatLon, expectedM: number | null): LatLon {
  if (expectedM === null || centreline.length < 2) return greenCentre;
  if (distanceM(start, greenCentre) <= expectedM + REACH_MARGIN_M) return greenCentre;
  let total = 0;
  for (let i = 0; i < centreline.length - 1; i++) total += distanceM(centreline[i], centreline[i + 1]);
  for (let s = alongLineM(centreline, start); s <= total; s += 2) {
    const p = pointAlongLine(centreline, s);
    if (distanceM(start, p) >= expectedM) return p;
  }
  return greenCentre;
}
