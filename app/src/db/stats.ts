import { useMemo } from 'react';
import { getCourse } from '../course/courses';
import { toShotFact, type ShotFact } from '../stats/shotData';
import { useDbVersion } from './changes';
import { listClubs } from './clubs';
import { listRounds } from './rounds';
import { listAllShots } from './shots';

/** Every recorded shot as an analysis-ready fact (filter with `analysable`). */
export function listShotFacts(): ShotFact[] {
  const clubs = new Map(listClubs().map((c) => [c.id, { name: c.name, type: c.type }]));
  const rounds = new Map(listRounds().map((r) => [r.id, { courseSlug: r.courseSlug }]));
  const parOf = (slug: string, n: number) => getCourse(slug)?.holes.find((h) => h.number === n)?.par ?? null;
  return listAllShots().map((s) => toShotFact(s, { clubs, rounds, parOf }));
}

export function useShotFacts(): ShotFact[] {
  const v = useDbVersion();
  return useMemo(() => listShotFacts(), [v]);
}
