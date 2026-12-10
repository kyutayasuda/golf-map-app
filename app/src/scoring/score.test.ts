// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmtToPar, isGir, normalise, summarise, type HoleInfo, type HoleScore } from './score.ts';

const s = (holeNumber: number, strokes: number, putts: number | null = null, extra: Partial<HoleScore> = {}): HoleScore => ({
  holeNumber, strokes, putts, penalties: 0, fairway: null, ...extra,
});

// 18 holes: par 4 everywhere except 3s on holes 3/12 and 5s on 9/18 → par 72.
const holes: HoleInfo[] = Array.from({ length: 18 }, (_, i) => {
  const n = i + 1;
  return { number: n, par: n === 3 || n === 12 ? 3 : n === 9 || n === 18 ? 5 : 4 };
});

test('GIR: par 4 in 2 strokes is a GIR, in 3 is not', () => {
  assert.equal(isGir(4, 2, 4), true);
  assert.equal(isGir(5, 2, 4), false);
  assert.equal(isGir(3, 2, 3), true); // par 3: on in 1
  assert.equal(isGir(4, null, 4), null);
  assert.equal(isGir(4, 2, null), null);
});

test('normalise: strokes can never be less than putts + penalties, or less than 1', () => {
  assert.deepEqual(normalise(s(1, 2, 3, { penalties: 1 })).strokes, 4);
  assert.equal(normalise(s(1, 0)).strokes, 1);
  assert.equal(normalise(s(1, 5, -1)).putts, 0);
});

test('summary: empty round', () => {
  const r = summarise(holes, []);
  assert.equal(r.holesPlayed, 0);
  assert.equal(r.thru, 0);
  assert.equal(r.front.par, 36);
  assert.equal(r.back.par, 36);
});

test('summary: to par, thru, putts, distribution', () => {
  const r = summarise(holes, [s(1, 4, 2), s(2, 5, 2), s(3, 2, 1), s(4, 6, 3, { penalties: 1 })]);
  assert.equal(r.strokes, 17);
  assert.equal(r.parPlayed, 15);
  assert.equal(r.toPar, 2);
  assert.equal(r.thru, 4);
  assert.equal(r.putts, 8);
  assert.equal(r.penalties, 1);
  assert.deepEqual(r.dist, { eagleOrBetter: 0, birdie: 1, par: 1, bogey: 1, doubleOrWorse: 1 });
  assert.equal(r.gir, 2); // holes 1 and 3
  assert.equal(r.girPossible, 4);
});

test('summary: thru stops at the first gap', () => {
  const r = summarise(holes, [s(1, 4), s(2, 4), s(5, 4)]);
  assert.equal(r.thru, 2);
  assert.equal(r.holesPlayed, 3);
});

test('summary: front and back nine split', () => {
  const r = summarise(holes, [s(9, 5), s(10, 6)]);
  assert.deepEqual(r.front, { strokes: 5, par: 36, holesPlayed: 1 });
  assert.deepEqual(r.back, { strokes: 6, par: 36, holesPlayed: 1 });
});

test('summary: fairways only count on par 4/5 with a recorded result', () => {
  const r = summarise(holes, [
    s(1, 4, 2, { fairway: 'hit' }),
    s(2, 4, 2, { fairway: 'left' }),
    s(3, 3, 2, { fairway: 'hit' }), // par 3, ignored
    s(4, 4, 2), // not recorded
  ]);
  assert.equal(r.fairwaysHit, 1);
  assert.equal(r.fairwaysPossible, 2);
});

test('summary: holes with unknown par still count strokes but not to-par', () => {
  const r = summarise([{ number: 1, par: null }, { number: 2, par: 4 }], [s(1, 5), s(2, 5)]);
  assert.equal(r.strokes, 10);
  assert.equal(r.toPar, 1);
  assert.equal(r.parPlayed, 4);
});

test('fmtToPar', () => {
  assert.equal(fmtToPar(0), 'E');
  assert.equal(fmtToPar(3), '+3');
  assert.equal(fmtToPar(-2), '−2');
});
