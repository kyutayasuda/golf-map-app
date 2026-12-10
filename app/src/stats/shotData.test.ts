// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analysable, byClub, toShotFact, type ShotContext } from './shotData.ts';
import type { Shot } from '../shots/shots.ts';

type P = [number, number];
const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);
const O: P = [-34.355, 150.896];
const at = (n: number, e = 0): P => [O[0] + n / 111195, O[1] + e / (111195 * Math.cos((O[0] * Math.PI) / 180))];

const shot = (id: number, extra: Partial<Shot> = {}): Shot => ({
  id, roundId: 1, holeNumber: 2, seq: 1, clubId: 7, start: at(0), startAccuracyM: 3, startLie: 'fairway',
  startLieManual: false, startSlope: null, startSideSlope: null, startSource: 'gps',
  end: at(140, -6), endAccuracyM: 5, endLie: 'green', endSource: 'gps', target: at(150), targetSource: 'green', intendedShape: null, shape: null, result: 'normal', createdAt: 1000, ...extra,
});

const ctx: ShotContext = {
  clubs: new Map([[7, { name: '7 Iron', type: 'iron' }]]),
  rounds: new Map([[1, { courseSlug: 'russell-vale' }]]),
  parOf: (slug, n) => (slug === 'russell-vale' && n === 2 ? 4 : null),
};

test('fact: distance, left/right, short/long, context', () => {
  const f = toShotFact(shot(1), ctx);
  near(f.distanceM!, Math.hypot(140, 6), 0.5);
  near(f.offlineM!, -6, 0.3); // left
  near(f.longShortM!, -10, 0.3); // 10 m short of the 150 m target
  near(f.targetM, 150, 0.3);
  assert.equal(f.accuracyM, 5);
  assert.equal(f.clubName, '7 Iron');
  assert.equal(f.courseSlug, 'russell-vale');
  assert.equal(f.par, 4);
});

test('fact: open shot has no metrics; accuracy only when both points are GPS', () => {
  const f = toShotFact(shot(1, { end: null, endSource: null }), ctx);
  assert.equal(f.distanceM, null);
  assert.equal(f.longShortM, null);
  assert.equal(toShotFact(shot(1, { endSource: 'edited' }), ctx).accuracyM, null);
});

test('analysable: drops penalties, open shots, test positions, green starts; filters work', () => {
  const facts = [
    shot(1),
    shot(2, { result: 'ob', end: null, endSource: null }),
    shot(3, { startSource: 'test' }),
    shot(4, { startLie: 'green' }),
    shot(5, { createdAt: 5000 }),
    shot(6, { startLie: 'deep_rough' }),
  ].map((s) => toShotFact(s, ctx));
  assert.deepEqual(analysable(facts).map((f) => f.shotId), [1, 5]);
  assert.deepEqual(analysable(facts, { includeUntrusted: true }).map((f) => f.shotId), [1, 3, 5]);
  assert.deepEqual(analysable(facts, { from: 2000 }).map((f) => f.shotId), [5]);
  assert.deepEqual(analysable(facts, { startLies: ['deep_rough'] }).map((f) => f.shotId), [6]);
  assert.deepEqual(analysable(facts, { courseSlug: 'elsewhere' }), []);
  assert.deepEqual(analysable(facts, { maxAccuracyM: 4 }), []);
  assert.deepEqual([...byClub(facts).keys()], [7]);
});

test('fact carries lie detail, shape and aim source; shape filter', () => {
  const f = toShotFact(shot(1, { startLie: 'rough', startLieManual: true, startSlope: 'downhill', startSideSlope: 'ball_above', shape: 'fade', targetSource: 'fairway' }), ctx);
  assert.equal(f.startLieManual, true);
  assert.equal(f.startSlope, 'downhill');
  assert.equal(f.startSideSlope, 'ball_above');
  assert.equal(f.shape, 'fade');
  assert.equal(f.targetSource, 'fairway');
  const facts = [f, toShotFact(shot(2), ctx)];
  assert.deepEqual(analysable(facts, { shapes: ['fade', 'slice'] }).map((x) => x.shotId), [1]);
});

test('fact: planned vs actual shape', () => {
  assert.equal(toShotFact(shot(1, { intendedShape: 'draw', shape: 'draw' }), ctx).shapeMatched, true);
  assert.equal(toShotFact(shot(1, { intendedShape: 'draw', shape: 'fade' }), ctx).shapeMatched, false);
  assert.equal(toShotFact(shot(1, { intendedShape: 'draw' }), ctx).shapeMatched, null);
});
