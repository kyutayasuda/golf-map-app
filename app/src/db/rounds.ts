import { useMemo, useSyncExternalStore } from 'react';
import { normalise, type Fairway, type HoleScore } from '../scoring/score';
import { getDb } from './db';

export interface Round {
  id: number;
  courseSlug: string;
  startedAt: number;
  finishedAt: number | null;
  notes: string | null;
}

interface RoundRow {
  id: number;
  course_slug: string;
  started_at: number;
  finished_at: number | null;
  notes: string | null;
}

interface ScoreRow {
  hole_number: number;
  strokes: number;
  putts: number | null;
  penalties: number;
  fairway: Fairway | null;
}

const toRound = (r: RoundRow): Round => ({
  id: r.id, courseSlug: r.course_slug, startedAt: r.started_at, finishedAt: r.finished_at, notes: r.notes,
});
const toScore = (r: ScoreRow): HoleScore => ({
  holeNumber: r.hole_number, strokes: r.strokes, putts: r.putts, penalties: r.penalties, fairway: r.fairway,
});

// --- change notification: every write bumps the version so mounted screens re-query ---

let version = 0;
const listeners = new Set<() => void>();
function changed() {
  version++;
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
const useDbVersion = () => useSyncExternalStore(subscribe, () => version);

// --- queries ---

export function getRound(id: number): Round | null {
  const r = getDb().getFirstSync<RoundRow>('SELECT * FROM rounds WHERE id = ?', id);
  return r ? toRound(r) : null;
}

/** Unfinished rounds older than this are treated as abandoned: they stay in history but aren't resumed. */
export const STALE_ROUND_MS = 16 * 60 * 60 * 1000;

export const isInProgress = (r: Round) => r.finishedAt === null && Date.now() - r.startedAt < STALE_ROUND_MS;

/** The unfinished round on this course started in the last 16 hours, if any. */
export function getActiveRound(courseSlug: string): Round | null {
  const r = getDb().getFirstSync<RoundRow>(
    `SELECT * FROM rounds WHERE course_slug = ? AND finished_at IS NULL AND started_at > ?
     ORDER BY started_at DESC LIMIT 1`,
    courseSlug, Date.now() - STALE_ROUND_MS,
  );
  return r ? toRound(r) : null;
}

export function listRounds(): Round[] {
  return getDb().getAllSync<RoundRow>('SELECT * FROM rounds ORDER BY started_at DESC').map(toRound);
}

export function getScores(roundId: number): HoleScore[] {
  return getDb()
    .getAllSync<ScoreRow>('SELECT * FROM hole_scores WHERE round_id = ? ORDER BY hole_number', roundId)
    .map(toScore);
}

/** All scores for many rounds at once, keyed by round id (for the history list). */
export function getScoresByRound(): Map<number, HoleScore[]> {
  const rows = getDb().getAllSync<ScoreRow & { round_id: number }>('SELECT * FROM hole_scores ORDER BY hole_number');
  const out = new Map<number, HoleScore[]>();
  for (const r of rows) {
    const list = out.get(r.round_id) ?? [];
    list.push(toScore(r));
    out.set(r.round_id, list);
  }
  return out;
}

// --- writes ---

export function startRound(courseSlug: string): Round {
  const now = Date.now();
  const res = getDb().runSync('INSERT INTO rounds (course_slug, started_at) VALUES (?, ?)', courseSlug, now);
  changed();
  return { id: Number(res.lastInsertRowId), courseSlug, startedAt: now, finishedAt: null, notes: null };
}

export function saveScore(roundId: number, score: HoleScore) {
  const s = normalise(score);
  getDb().runSync(
    `INSERT INTO hole_scores (round_id, hole_number, strokes, putts, penalties, fairway)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (round_id, hole_number) DO UPDATE SET
       strokes = excluded.strokes, putts = excluded.putts,
       penalties = excluded.penalties, fairway = excluded.fairway`,
    roundId, s.holeNumber, s.strokes, s.putts, s.penalties, s.fairway,
  );
  changed();
}

export function clearScore(roundId: number, holeNumber: number) {
  getDb().runSync('DELETE FROM hole_scores WHERE round_id = ? AND hole_number = ?', roundId, holeNumber);
  changed();
}

export function finishRound(roundId: number) {
  getDb().runSync('UPDATE rounds SET finished_at = ? WHERE id = ?', Date.now(), roundId);
  changed();
}

export function reopenRound(roundId: number) {
  getDb().runSync('UPDATE rounds SET finished_at = NULL WHERE id = ?', roundId);
  changed();
}

export function deleteRound(roundId: number) {
  getDb().runSync('DELETE FROM rounds WHERE id = ?', roundId);
  changed();
}

// --- hooks: re-run the query whenever anything is written ---

export function useRound(id: number | null): { round: Round | null; scores: HoleScore[] } {
  const v = useDbVersion();
  return useMemo(() => {
    if (id === null) return { round: null, scores: [] };
    return { round: getRound(id), scores: getScores(id) };
  }, [id, v]);
}

export function useActiveRound(courseSlug: string | undefined): Round | null {
  const v = useDbVersion();
  return useMemo(() => (courseSlug ? getActiveRound(courseSlug) : null), [courseSlug, v]);
}

export function useRounds(): { rounds: Round[]; scores: Map<number, HoleScore[]> } {
  const v = useDbVersion();
  return useMemo(() => ({ rounds: listRounds(), scores: getScoresByRound() }), [v]);
}
