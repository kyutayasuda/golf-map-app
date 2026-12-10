// Pure scoring maths: no React, no database. Unit-tested in score.test.ts.

/** Fairway result off the tee. Only asked on par 4s and 5s. */
export type Fairway = 'hit' | 'left' | 'right';

export interface HoleScore {
  holeNumber: number;
  /** Total strokes on the hole, including putts and penalty strokes. */
  strokes: number;
  putts: number | null;
  penalties: number;
  fairway: Fairway | null;
}

export interface HoleInfo {
  number: number;
  par: number | null;
}

export interface NineSummary {
  strokes: number;
  par: number;
  holesPlayed: number;
}

export interface RoundSummary {
  strokes: number;
  putts: number;
  /** Holes where putts were recorded (for putts per hole). */
  holesWithPutts: number;
  penalties: number;
  holesPlayed: number;
  /** Strokes minus par, over played holes that have a known par. */
  toPar: number;
  /** Par of the played holes (only those with a known par). */
  parPlayed: number;
  /** Highest hole number played in order from hole 1 ("thru 7"). */
  thru: number;
  front: NineSummary;
  back: NineSummary;
  gir: number;
  girPossible: number;
  fairwaysHit: number;
  fairwaysPossible: number;
  /** Count of holes by result relative to par. */
  dist: { eagleOrBetter: number; birdie: number; par: number; bogey: number; doubleOrWorse: number };
}

/** Green in regulation: on the green in (par − 2) strokes or fewer. Needs putts to be known. */
export function isGir(strokes: number, putts: number | null, par: number | null): boolean | null {
  if (putts === null || par === null) return null;
  return strokes - putts <= par - 2;
}

/** Keep a score internally consistent: at least 1 stroke, and putts + penalties can't exceed strokes. */
export function normalise(s: HoleScore): HoleScore {
  const putts = s.putts === null ? null : Math.max(0, s.putts);
  const penalties = Math.max(0, s.penalties);
  const strokes = Math.max(1, s.strokes, (putts ?? 0) + penalties);
  return { ...s, strokes, putts, penalties };
}

export function summarise(holes: HoleInfo[], scores: HoleScore[]): RoundSummary {
  const byNo = new Map(scores.map((s) => [s.holeNumber, s]));
  const sum: RoundSummary = {
    strokes: 0, putts: 0, holesWithPutts: 0, penalties: 0, holesPlayed: 0, toPar: 0, parPlayed: 0, thru: 0,
    front: { strokes: 0, par: 0, holesPlayed: 0 },
    back: { strokes: 0, par: 0, holesPlayed: 0 },
    gir: 0, girPossible: 0, fairwaysHit: 0, fairwaysPossible: 0,
    dist: { eagleOrBetter: 0, birdie: 0, par: 0, bogey: 0, doubleOrWorse: 0 },
  };
  let inOrder = true;
  for (const h of holes) {
    const nine = h.number <= 9 ? sum.front : sum.back;
    if (h.par !== null) nine.par += h.par;
    const s = byNo.get(h.number);
    if (!s) {
      inOrder = false;
      continue;
    }
    if (inOrder) sum.thru = h.number;
    sum.strokes += s.strokes;
    if (s.putts !== null) {
      sum.putts += s.putts;
      sum.holesWithPutts++;
    }
    sum.penalties += s.penalties;
    sum.holesPlayed++;
    nine.strokes += s.strokes;
    nine.holesPlayed++;
    if (h.par !== null) {
      sum.parPlayed += h.par;
      const diff = s.strokes - h.par;
      sum.toPar += diff;
      if (diff <= -2) sum.dist.eagleOrBetter++;
      else if (diff === -1) sum.dist.birdie++;
      else if (diff === 0) sum.dist.par++;
      else if (diff === 1) sum.dist.bogey++;
      else sum.dist.doubleOrWorse++;
    }
    const gir = isGir(s.strokes, s.putts, h.par);
    if (gir !== null) {
      sum.girPossible++;
      if (gir) sum.gir++;
    }
    if (h.par !== null && h.par >= 4 && s.fairway !== null) {
      sum.fairwaysPossible++;
      if (s.fairway === 'hit') sum.fairwaysHit++;
    }
  }
  return sum;
}

/** "E", "+3", "−2" */
export function fmtToPar(n: number): string {
  if (n === 0) return 'E';
  return n > 0 ? `+${n}` : `−${-n}`;
}
