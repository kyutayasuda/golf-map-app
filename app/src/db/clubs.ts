import { useMemo } from 'react';
import type { ClubSpec, ClubType } from '../bag/clubs';
import { changed, useDbVersion } from './changes';
import { getDb } from './db';

export interface Club extends ClubSpec {
  id: number;
  active: boolean;
  sortOrder: number;
}

interface ClubRow {
  id: number;
  name: string;
  type: ClubType;
  loft: number | null;
  active: number;
  sort_order: number;
}

const toClub = (r: ClubRow): Club => ({
  id: r.id, name: r.name, type: r.type, loft: r.loft, active: r.active === 1, sortOrder: r.sort_order,
});

export function listClubs(): Club[] {
  return getDb().getAllSync<ClubRow>('SELECT * FROM clubs ORDER BY sort_order, id').map(toClub);
}

export function getClub(id: number): Club | null {
  const r = getDb().getFirstSync<ClubRow>('SELECT * FROM clubs WHERE id = ?', id);
  return r ? toClub(r) : null;
}

/** Add a club. With no position given it goes where it belongs by loft among the existing clubs. */
export function addClub(spec: ClubSpec): Club {
  const db = getDb();
  const clubs = listClubs();
  // Insert before the first club with more loft (putters always last); otherwise at the end.
  let at = clubs.length;
  if (spec.type !== 'putter') {
    const i = clubs.findIndex((c) => c.type === 'putter' || (spec.loft !== null && c.loft !== null && c.loft > spec.loft));
    if (i >= 0) at = i;
  }
  let id = 0;
  db.withTransactionSync(() => {
    db.runSync('UPDATE clubs SET sort_order = sort_order + 1 WHERE sort_order >= ?', at);
    const res = db.runSync(
      'INSERT INTO clubs (name, type, loft, active, sort_order) VALUES (?, ?, ?, 1, ?)',
      spec.name.trim(), spec.type, spec.loft, at,
    );
    id = Number(res.lastInsertRowId);
  });
  changed();
  return getClub(id)!;
}

export function updateClub(id: number, spec: ClubSpec) {
  getDb().runSync('UPDATE clubs SET name = ?, type = ?, loft = ? WHERE id = ?', spec.name.trim(), spec.type, spec.loft, id);
  changed();
}

export function setClubActive(id: number, active: boolean) {
  getDb().runSync('UPDATE clubs SET active = ? WHERE id = ?', active ? 1 : 0, id);
  changed();
}

/** Save a new order: `ids` in the order they should appear. */
export function reorderClubs(ids: number[]) {
  const db = getDb();
  db.withTransactionSync(() => {
    ids.forEach((id, i) => db.runSync('UPDATE clubs SET sort_order = ? WHERE id = ?', i, id));
  });
  changed();
}

// NOTE for phase 4: once shots reference clubs, block deleting a club that has shots (offer
// "switch off" instead), so club stats keep their history.
export function deleteClub(id: number) {
  getDb().runSync('DELETE FROM clubs WHERE id = ?', id);
  changed();
}

export function useClubs(): Club[] {
  const v = useDbVersion();
  return useMemo(() => listClubs(), [v]);
}
