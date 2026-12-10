// Pure shot-tracking logic: no React, no database. Unit-tested in shots.test.ts.
import type { Course, LatLon, Ring } from '../course/types';
import type { ClubSpec } from '../bag/clubs';
// Runtime import needs the .ts extension so `node --test` can load it directly.
import { distanceM, offlineM, pointInRing } from '../geo/geo.ts';

export type Lie = 'tee' | 'fairway' | 'rough' | 'bunker' | 'green' | 'water';
export type ShotResult = 'normal' | 'penalty' | 'ob' | 'lost';

export const LIE_LABEL: Record<Lie, string> = {
  tee: 'Tee', fairway: 'Fairway', rough: 'Rough', bunker: 'Bunker', green: 'Green', water: 'Water',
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
  end: LatLon | null;
  endAccuracyM: number | null;
  endLie: Lie | null;
  target: LatLon;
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

/** Shots whose distance says something about the club: a normal result, ended, not from the green. */
export function countsForStats(s: Shot): boolean {
  return s.result === 'normal' && s.end !== null && s.startLie !== 'green';
}

/**
 * Fix up the shot chain on one hole (shots in play order): each shot ends where the next one
 * starts. OB and lost balls have no known end (the next shot is replayed or dropped elsewhere).
 * The last shot keeps whatever end it has (set by "On the green" or dragged), or stays open.
 */
export function rechain<T extends Pick<Shot, 'start' | 'startAccuracyM' | 'end' | 'endAccuracyM' | 'endLie' | 'result' | 'seq'>>(
  shots: T[],
  lieAt: (p: LatLon) => Lie,
): T[] {
  return shots.map((s, i) => {
    const next = shots[i + 1];
    const base = { ...s, seq: i + 1 };
    if (s.result === 'ob' || s.result === 'lost') return { ...base, end: null, endAccuracyM: null, endLie: null };
    if (!next) return base.end ? { ...base, endLie: base.endLie ?? lieAt(base.end) } : base;
    return { ...base, end: next.start, endAccuracyM: next.startAccuracyM, endLie: lieAt(next.start) };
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
export function suggestClub<C extends Pick<ClubSpec, 'type' | 'loft'> & { id: number }>(
  distanceToTargetM: number,
  clubs: C[],
  history: Map<number, number[]>,
): C | null {
  let best: C | null = null;
  let bestErr = Infinity;
  for (const c of clubs) {
    const own = history.get(c.id);
    const expected = own && own.length >= MIN_SHOTS_FOR_AVERAGE ? median(own) : typicalDistanceM(c);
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
