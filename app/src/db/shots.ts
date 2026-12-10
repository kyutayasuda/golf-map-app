import { useMemo } from 'react';
import type { LatLon } from '../course/types';
import { countsForStats, derivedStrokes, rechain, shotMetrics, type Lie, type Shot, type ShotResult } from '../shots/shots';
import { changed, useDbVersion } from './changes';
import { getDb } from './db';
import { getScores, saveScore } from './rounds';

/** Lie lookup for the hole being played (built by the caller from the course's shapes). */
export type LieAt = (p: LatLon) => Lie;

interface ShotRow {
  id: number;
  round_id: number;
  hole_number: number;
  seq: number;
  club_id: number | null;
  start_lat: number;
  start_lon: number;
  start_accuracy_m: number | null;
  start_lie: Lie;
  end_lat: number | null;
  end_lon: number | null;
  end_accuracy_m: number | null;
  end_lie: Lie | null;
  target_lat: number;
  target_lon: number;
  result: ShotResult;
  created_at: number;
}

const toShot = (r: ShotRow): Shot => ({
  id: r.id,
  roundId: r.round_id,
  holeNumber: r.hole_number,
  seq: r.seq,
  clubId: r.club_id,
  start: [r.start_lat, r.start_lon],
  startAccuracyM: r.start_accuracy_m,
  startLie: r.start_lie,
  end: r.end_lat !== null && r.end_lon !== null ? [r.end_lat, r.end_lon] : null,
  endAccuracyM: r.end_accuracy_m,
  endLie: r.end_lie,
  target: [r.target_lat, r.target_lon],
  result: r.result,
  createdAt: r.created_at,
});

// --- queries ---

export function listHoleShots(roundId: number, holeNumber: number): Shot[] {
  return getDb()
    .getAllSync<ShotRow>('SELECT * FROM shots WHERE round_id = ? AND hole_number = ? ORDER BY seq', roundId, holeNumber)
    .map(toShot);
}

export function listRoundShots(roundId: number): Shot[] {
  return getDb().getAllSync<ShotRow>('SELECT * FROM shots WHERE round_id = ? ORDER BY hole_number, seq', roundId).map(toShot);
}

export function listAllShots(): Shot[] {
  return getDb().getAllSync<ShotRow>('SELECT * FROM shots ORDER BY created_at').map(toShot);
}

export function shotCountForClub(clubId: number): number {
  return getDb().getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM shots WHERE club_id = ?', clubId)?.n ?? 0;
}

/** Distances (m) of every shot that counts for club stats, keyed by club id. */
export function clubDistanceHistory(shots: Shot[]): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const s of shots) {
    if (s.clubId === null || !countsForStats(s)) continue;
    const d = shotMetrics(s)!.distanceM;
    const list = out.get(s.clubId) ?? [];
    list.push(d);
    out.set(s.clubId, list);
  }
  return out;
}

// --- writes ---

/** Rewrite the chain (ends, lies, seq) for one hole after any change. */
function rechainHole(roundId: number, holeNumber: number, lieAt: LieAt) {
  const db = getDb();
  const fixed = rechain(listHoleShots(roundId, holeNumber), lieAt);
  for (const s of fixed) {
    db.runSync(
      'UPDATE shots SET seq = ?, end_lat = ?, end_lon = ?, end_accuracy_m = ?, end_lie = ? WHERE id = ?',
      s.seq, s.end?.[0] ?? null, s.end?.[1] ?? null, s.endAccuracyM, s.endLie, s.id,
    );
  }
}

/**
 * On a hole with tracked shots the score follows the shots: strokes = shots + putts + penalties.
 * `penaltyDelta` adjusts the hole's penalty count when a shot's result changes to/from normal.
 */
function syncHoleScore(roundId: number, holeNumber: number, penaltyDelta = 0) {
  const n = getDb().getFirstSync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM shots WHERE round_id = ? AND hole_number = ?', roundId, holeNumber,
  )?.n ?? 0;
  const existing = getScores(roundId).find((s) => s.holeNumber === holeNumber);
  if (n === 0) {
    // No tracked shots left: the hole is scored by hand again, so only adjust its penalty count.
    if (existing && penaltyDelta) saveScore(roundId, { ...existing, penalties: Math.max(0, existing.penalties + penaltyDelta) });
    return;
  }
  const putts = existing?.putts ?? null;
  const penalties = Math.max(0, (existing?.penalties ?? 0) + penaltyDelta);
  saveScore(roundId, {
    holeNumber,
    strokes: derivedStrokes(n, putts, penalties),
    putts,
    penalties,
    fairway: existing?.fairway ?? null,
  });
}

export interface NewShot {
  roundId: number;
  holeNumber: number;
  clubId: number | null;
  start: LatLon;
  startAccuracyM: number | null;
  target: LatLon;
}

/** Record a shot at the end of the hole's chain; the previous shot's end becomes this start. */
export function addShot(s: NewShot, lieAt: LieAt) {
  const db = getDb();
  db.withTransactionSync(() => {
    const seq = (db.getFirstSync<{ m: number | null }>(
      'SELECT MAX(seq) AS m FROM shots WHERE round_id = ? AND hole_number = ?', s.roundId, s.holeNumber,
    )?.m ?? 0) + 1;
    db.runSync(
      `INSERT INTO shots (round_id, hole_number, seq, club_id, start_lat, start_lon, start_accuracy_m, start_lie,
                          target_lat, target_lon, result, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'normal', ?)`,
      s.roundId, s.holeNumber, seq, s.clubId, s.start[0], s.start[1], s.startAccuracyM, lieAt(s.start),
      s.target[0], s.target[1], Date.now(),
    );
    // The previous shot now ends here (replacing any "On the green" end it had).
    rechainHole(s.roundId, s.holeNumber, lieAt);
    syncHoleScore(s.roundId, s.holeNumber);
  });
  changed();
}

/** "On the green": the last shot on the hole ends at `end` (on the green). */
export function endHoleOnGreen(roundId: number, holeNumber: number, end: LatLon, accuracyM: number | null) {
  getDb().runSync(
    `UPDATE shots SET end_lat = ?, end_lon = ?, end_accuracy_m = ?, end_lie = 'green'
     WHERE round_id = ? AND hole_number = ? AND seq = (SELECT MAX(seq) FROM shots WHERE round_id = ? AND hole_number = ?)
       AND result NOT IN ('ob', 'lost')`,
    end[0], end[1], accuracyM, roundId, holeNumber, roundId, holeNumber,
  );
  changed();
}

export interface ShotPatch {
  clubId?: number | null;
  result?: ShotResult;
  start?: LatLon;
  /** Only meaningful for the last shot on a hole (other ends follow the next shot's start). */
  end?: LatLon;
}

export function updateShot(id: number, patch: ShotPatch, lieAt: LieAt) {
  const db = getDb();
  const row = db.getFirstSync<ShotRow>('SELECT * FROM shots WHERE id = ?', id);
  if (!row) return;
  const before = toShot(row);
  db.withTransactionSync(() => {
    if (patch.clubId !== undefined) db.runSync('UPDATE shots SET club_id = ? WHERE id = ?', patch.clubId, id);
    if (patch.result !== undefined) db.runSync('UPDATE shots SET result = ? WHERE id = ?', patch.result, id);
    if (patch.start) {
      db.runSync(
        'UPDATE shots SET start_lat = ?, start_lon = ?, start_accuracy_m = NULL, start_lie = ? WHERE id = ?',
        patch.start[0], patch.start[1], lieAt(patch.start), id,
      );
    }
    if (patch.end) {
      db.runSync(
        'UPDATE shots SET end_lat = ?, end_lon = ?, end_accuracy_m = NULL, end_lie = ? WHERE id = ?',
        patch.end[0], patch.end[1], lieAt(patch.end), id,
      );
    }
    rechainHole(before.roundId, before.holeNumber, lieAt);
    let delta = 0;
    if (patch.result !== undefined) {
      const wasPen = before.result !== 'normal';
      const isPen = patch.result !== 'normal';
      delta = isPen && !wasPen ? 1 : wasPen && !isPen ? -1 : 0;
    }
    syncHoleScore(before.roundId, before.holeNumber, delta);
  });
  changed();
}

export function deleteShot(id: number, lieAt: LieAt) {
  const db = getDb();
  const row = db.getFirstSync<ShotRow>('SELECT * FROM shots WHERE id = ?', id);
  if (!row) return;
  const s = toShot(row);
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM shots WHERE id = ?', id);
    rechainHole(s.roundId, s.holeNumber, lieAt);
    syncHoleScore(s.roundId, s.holeNumber, s.result !== 'normal' ? -1 : 0);
  });
  changed();
}

// --- hooks ---

export function useHoleShots(roundId: number | null, holeNumber: number): Shot[] {
  const v = useDbVersion();
  return useMemo(() => (roundId === null ? [] : listHoleShots(roundId, holeNumber)), [roundId, holeNumber, v]);
}

export function useRoundShots(roundId: number | null): Shot[] {
  const v = useDbVersion();
  return useMemo(() => (roundId === null ? [] : listRoundShots(roundId)), [roundId, v]);
}

/** Per-club distance history from every round (for club suggestions). */
export function useClubDistanceHistory(): Map<number, number[]> {
  const v = useDbVersion();
  return useMemo(() => clubDistanceHistory(listAllShots()), [v]);
}
