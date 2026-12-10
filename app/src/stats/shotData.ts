// The dataset club analysis (phase 5) reads: one flat, pre-computed "fact" per shot, plus filters.
// Pure: no React, no database. Unit-tested in shotData.test.ts.
import type { ClubType } from '../bag/clubs.ts';
import type { LatLon } from '../course/types.ts';
import { distanceM, toLocal } from '../geo/geo.ts';
import {
  shotMetrics, type Lie, type PointSource, type Shot, type ShotResult, type ShotShape, type SideSlope, type TargetSource, type UpDown,
} from '../shots/shots.ts';

export interface ShotFact {
  shotId: number;
  roundId: number;
  courseSlug: string;
  holeNumber: number;
  /** Par of the hole, when known. */
  par: number | null;
  seq: number;
  /** When the shot was hit (ms since epoch). */
  at: number;
  clubId: number | null;
  clubName: string | null;
  clubType: ClubType | null;
  startLie: Lie;
  startLieManual: boolean;
  startSlope: UpDown | null;
  startSideSlope: SideSlope | null;
  endLie: Lie | null;
  /** Shape the golfer planned, and whether the actual shape matched (null if either is unknown). */
  intendedShape: ShotShape | null;
  shapeMatched: boolean | null;
  shape: ShotShape | null;
  targetSource: TargetSource;
  result: ShotResult;
  startSource: PointSource;
  endSource: PointSource | null;
  /** Worst GPS accuracy of the two points (m), when both came from GPS. */
  accuracyM: number | null;
  /** Distance start→target: what the golfer was trying to hit. */
  targetM: number;
  /** Start→end distance; null while the shot has no end (open, OB, lost). */
  distanceM: number | null;
  /** Left/right of the target line, + right / − left. */
  offlineM: number | null;
  /** Along the target line, relative to the target: + long / − short. */
  longShortM: number | null;
}

export interface ShotContext {
  clubs: Map<number, { name: string; type: ClubType }>;
  rounds: Map<number, { courseSlug: string }>;
  /** Par lookup for a course's hole. */
  parOf: (courseSlug: string, holeNumber: number) => number | null;
}

/** Signed distance of `p` along the start→target direction, in metres. */
function alongTargetM(start: LatLon, target: LatLon, p: LatLon): number {
  const [tx, ty] = toLocal(start, target);
  const [px, py] = toLocal(start, p);
  const len = Math.hypot(tx, ty);
  return len === 0 ? 0 : (px * tx + py * ty) / len;
}

export function toShotFact(s: Shot, ctx: ShotContext): ShotFact {
  const club = s.clubId !== null ? ctx.clubs.get(s.clubId) : undefined;
  const courseSlug = ctx.rounds.get(s.roundId)?.courseSlug ?? '';
  const m = shotMetrics(s);
  const targetM = distanceM(s.start, s.target);
  const bothGps = s.startSource === 'gps' && s.endSource === 'gps';
  return {
    shotId: s.id,
    roundId: s.roundId,
    courseSlug,
    holeNumber: s.holeNumber,
    par: courseSlug ? ctx.parOf(courseSlug, s.holeNumber) : null,
    seq: s.seq,
    at: s.createdAt,
    clubId: s.clubId,
    clubName: club?.name ?? null,
    clubType: club?.type ?? null,
    startLie: s.startLie,
    startLieManual: s.startLieManual,
    startSlope: s.startSlope,
    startSideSlope: s.startSideSlope,
    endLie: s.endLie,
    intendedShape: s.intendedShape,
    shapeMatched: s.intendedShape && s.shape ? s.intendedShape === s.shape : null,
    shape: s.shape,
    targetSource: s.targetSource,
    result: s.result,
    startSource: s.startSource,
    endSource: s.endSource,
    accuracyM: bothGps && s.startAccuracyM !== null && s.endAccuracyM !== null ? Math.max(s.startAccuracyM, s.endAccuracyM) : null,
    targetM,
    distanceM: m?.distanceM ?? null,
    offlineM: m?.offlineM ?? null,
    longShortM: s.end ? alongTargetM(s.start, s.target, s.end) - targetM : null,
  };
}

/** Points we can't trust as real positions on the course. */
const UNTRUSTED: PointSource[] = ['test', 'tee'];

export interface FactFilter {
  from?: number;
  to?: number;
  courseSlug?: string;
  clubId?: number;
  /** Start lies to include (default: tee, fairway, rough, the PLAN's set for club distances). */
  startLies?: Lie[];
  /** Include shots recorded from a test position or the tee fallback (default false). */
  includeUntrusted?: boolean;
  /** Skip shots where GPS accuracy was worse than this (m). */
  maxAccuracyM?: number;
  /** Only shots with one of these recorded shapes. */
  shapes?: ShotShape[];
}

export const DEFAULT_STAT_LIES: Lie[] = ['tee', 'fairway', 'rough'];

/**
 * Shots that say something about a club: normal result, a known end, trusted positions, and
 * matching the filter.
 */
export function analysable(facts: ShotFact[], f: FactFilter = {}): ShotFact[] {
  const lies = f.startLies ?? DEFAULT_STAT_LIES;
  return facts.filter(
    (x) =>
      x.result === 'normal' &&
      x.distanceM !== null &&
      x.clubId !== null &&
      lies.includes(x.startLie) &&
      (f.includeUntrusted || (!UNTRUSTED.includes(x.startSource) && !UNTRUSTED.includes(x.endSource ?? 'gps'))) &&
      (f.from === undefined || x.at >= f.from) &&
      (f.to === undefined || x.at <= f.to) &&
      (f.courseSlug === undefined || x.courseSlug === f.courseSlug) &&
      (f.clubId === undefined || x.clubId === f.clubId) &&
      (f.maxAccuracyM === undefined || x.accuracyM === null || x.accuracyM <= f.maxAccuracyM) &&
      (f.shapes === undefined || (x.shape !== null && f.shapes.includes(x.shape))),
  );
}

/** Group facts by club id. */
export function byClub(facts: ShotFact[]): Map<number, ShotFact[]> {
  const out = new Map<number, ShotFact[]>();
  for (const x of facts) {
    if (x.clubId === null) continue;
    const list = out.get(x.clubId) ?? [];
    list.push(x);
    out.set(x.clubId, list);
  }
  return out;
}
