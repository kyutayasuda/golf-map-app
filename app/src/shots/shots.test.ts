// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  alongLineM, countsForStats, defaultTarget, derivedStrokes, detectLie, greenLanding, median, pointAlongLine, rechain, shotMetrics,
  suggestClub, typicalDistanceM,
  type Lie, type Shot,
} from './shots.ts';

type P = [number, number];
const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

const O: P = [-34.355, 150.896];
const at = (northM: number, eastM = 0): P => [O[0] + northM / 111195, O[1] + eastM / (111195 * Math.cos((O[0] * Math.PI) / 180))];
/** Square ring of half-size `half` m centred `n` m north, `e` m east. */
const sq = (n: number, half: number, e = 0): P[] => [at(n - half, e - half), at(n - half, e + half), at(n + half, e + half), at(n + half, e - half), at(n - half, e - half)];

// A simple hole running north: tee at 0, fairway 150–250, bunker at 200 m (inside the fairway), green at 350.
const features = {
  tee: [sq(0, 5)],
  fairway: [sq(200, 50)],
  bunker: [sq(200, 5, 20)],
  water: [sq(300, 10, -40)],
  green: [sq(350, 12)],
};

test('lie detection', () => {
  assert.equal(detectLie(at(0), features), 'tee');
  assert.equal(detectLie(at(180), features), 'fairway');
  assert.equal(detectLie(at(200, 20), features), 'bunker'); // bunker wins over the fairway around it
  assert.equal(detectLie(at(300, -40), features), 'water');
  assert.equal(detectLie(at(350), features), 'green');
  assert.equal(detectLie(at(100, 60), features), 'rough');
  // the hole's own green counts even if it's missing from the feature list
  assert.equal(detectLie(at(350), { ...features, green: [] }, sq(350, 12)), 'green');
});

test('shot metrics: distance and offline (right is +)', () => {
  const m = shotMetrics({ start: at(0), target: at(350), end: at(200, 15) })!;
  near(m.distanceM, Math.hypot(200, 15), 0.5);
  near(m.offlineM, 15, 0.3);
  assert.equal(shotMetrics({ start: at(0), target: at(350), end: null }), null);
});

const mk = (seq: number, start: P, extra: Partial<Shot> = {}): Shot => ({
  id: seq, roundId: 1, holeNumber: 1, seq, clubId: 1, start, startAccuracyM: 4, startLie: 'fairway',
  startLieManual: false, startSlope: null, startSideSlope: null, startSource: 'gps',
  end: null, endAccuracyM: null, endLie: null, endSource: null, target: at(350), targetSource: 'green', intendedShape: null, shape: null, result: 'normal', createdAt: 0, ...extra,
});
const lieAt = (p: P): Lie => detectLie(p, features);

test('rechain: each shot ends where the next starts; last stays open', () => {
  const out = rechain([mk(1, at(0)), mk(2, at(210)), mk(3, at(340))], lieAt);
  assert.deepEqual(out[0].end, at(210));
  assert.equal(out[0].endLie, 'fairway');
  assert.equal(out[0].endAccuracyM, 4);
  assert.deepEqual(out[1].end, at(340));
  assert.equal(out[2].end, null);
  assert.deepEqual(out.map((s) => s.seq), [1, 2, 3]);
});

test('rechain: after deleting a middle shot, the gap closes and seq renumbers', () => {
  const out = rechain([mk(1, at(0)), mk(3, at(340))], lieAt);
  assert.deepEqual(out[0].end, at(340));
  assert.deepEqual(out.map((s) => s.seq), [1, 2]);
});

test('rechain: OB/lost have no end; last shot keeps its "on the green" end', () => {
  const out = rechain([mk(1, at(0), { result: 'ob' }), mk(2, at(0)), mk(3, at(250), { end: at(350) })], lieAt);
  assert.equal(out[0].end, null);
  assert.deepEqual(out[1].end, at(250));
  assert.deepEqual(out[2].end, at(350));
  assert.equal(out[2].endLie, 'green');
});

test('rechain: end lie and source follow the next shot start (incl. a lie picked by hand)', () => {
  const out = rechain([mk(1, at(0)), mk(2, at(120, 30), { startLie: 'deep_rough', startLieManual: true, startSource: 'test' })], lieAt);
  assert.equal(out[0].endLie, 'deep_rough');
  assert.equal(out[0].endSource, 'test');
});

test('countsForStats', () => {
  assert.ok(countsForStats(mk(1, at(0), { end: at(200) })));
  assert.ok(!countsForStats(mk(1, at(0))));
  assert.ok(!countsForStats(mk(1, at(0), { end: at(200), result: 'penalty' })));
  assert.ok(!countsForStats(mk(1, at(345), { end: at(350), startLie: 'green' })));
  // test positions and the tee fallback never count
  assert.ok(!countsForStats(mk(1, at(0), { end: at(200), startSource: 'test', endSource: 'gps' })));
  assert.ok(!countsForStats(mk(1, at(0), { end: at(200), endSource: 'tee' })));
  assert.ok(countsForStats(mk(1, at(0), { end: at(200), endSource: 'edited' })));
});

test('derived strokes', () => {
  assert.equal(derivedStrokes(3, 2, 0), 5);
  assert.equal(derivedStrokes(3, null, 1), 4);
  assert.equal(derivedStrokes(0, null, 0), 1);
});

test('typical distances get shorter with loft; putter has none', () => {
  near(typicalDistanceM({ type: 'driver', loft: 10.5 })!, 215, 0.01);
  near(typicalDistanceM({ type: 'iron', loft: 33 })!, 140.75, 0.01);
  assert.ok(typicalDistanceM({ type: 'wedge', loft: 56 })! < typicalDistanceM({ type: 'wedge', loft: 46 })!);
  assert.equal(typicalDistanceM({ type: 'putter', loft: null }), null);
  assert.ok(typicalDistanceM({ type: 'hybrid', loft: null })! > 0);
});

test('median', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
});

const bag = [
  { id: 1, name: 'Driver', type: 'driver' as const, loft: 10.5 },
  { id: 2, name: '7 Iron', type: 'iron' as const, loft: 33 },
  { id: 3, name: 'SW', type: 'wedge' as const, loft: 56 },
  { id: 4, name: 'Putter', type: 'putter' as const, loft: null },
];

test('suggestClub: closest expected distance, driver when further than everything, never putter', () => {
  assert.equal(suggestClub(140, bag, new Map())!.id, 2);
  assert.equal(suggestClub(380, bag, new Map())!.id, 1);
  assert.equal(suggestClub(5, bag, new Map())!.id, 3);
});

test('suggestClub: uses own median once there are enough shots', () => {
  // This golfer hits their 7 iron 120 m, so at 120 m it beats the SW guess (65) and the 7i guess (141) is replaced.
  assert.equal(suggestClub(118, bag, new Map([[2, [118, 122, 120]]]))!.id, 2);
  // With only 2 shots the loft guesses are used: at 100 m, SW (65, 35 off) beats 7i (141, 41 off).
  assert.equal(suggestClub(100, bag, new Map([[2, [100, 100]]]))!.id, 3);
  assert.equal(suggestClub(100, bag, new Map([[2, [100, 100, 100]]]))!.id, 2);
});

test('greenLanding: own position if on the green, otherwise green centre', () => {
  assert.deepEqual(greenLanding(at(355), at(350), sq(350, 12)), at(355));
  assert.deepEqual(greenLanding(at(300), at(350), sq(350, 12)), at(350));
  assert.deepEqual(greenLanding(at(360), at(350), null), at(360)); // 10 m, no outline → within 15 m
});

// Dogleg right: 250 m north, then 150 m east to the green.
const dogleg: P[] = [at(0), at(250), at(250, 150)];

test('alongLineM / pointAlongLine', () => {
  near(alongLineM(dogleg, at(100, 5)), 100, 0.5);
  near(alongLineM(dogleg, at(255, 50)), 300, 0.5);
  const p = pointAlongLine(dogleg, 300);
  near(p[0], at(250, 50)[0], 1e-6);
  near(p[1], at(250, 50)[1], 1e-6);
  assert.deepEqual(pointAlongLine(dogleg, 9999), dogleg[2]);
});

test('defaultTarget: green when in reach, otherwise down the centreline at the club distance', () => {
  const green = at(250, 150);
  // Driver (215 m) from the tee: the green (~292 m) is out of reach → aim 215 m down the fairway.
  const t = defaultTarget(at(0), dogleg, green, 215);
  near(t[0], at(215)[0], 2e-5);
  near(t[1], at(0)[1], 2e-5);
  // From the corner, a 150 m club reaches the green.
  assert.deepEqual(defaultTarget(at(250), dogleg, green, 150), green);
  // Unknown club distance or no centreline → green.
  assert.deepEqual(defaultTarget(at(0), dogleg, green, null), green);
  assert.deepEqual(defaultTarget(at(0), [at(0)], green, 215), green);
});

test('rechain: a finish marked on the map is kept (water drop, marked OB)', () => {
  const water = at(300, -40);
  const out = rechain(
    [
      mk(1, at(0), { result: 'penalty', end: water, endSource: 'edited', endLie: 'water' }),
      mk(2, at(290, -20)), // dropped here
      mk(3, at(100), { result: 'ob', end: at(120, 80), endSource: 'edited' }),
      mk(4, at(100)),
    ],
    lieAt,
  );
  assert.deepEqual(out[0].end, water);
  assert.equal(out[0].endLie, 'water');
  assert.deepEqual(out[1].end, at(100));
  assert.deepEqual(out[2].end, at(120, 80));
  assert.equal(out[2].endLie, 'rough');
});

test('rechain: an OB shot never keeps an automatic finish', () => {
  const out = rechain([mk(1, at(0), { result: 'ob', end: at(200), endSource: 'gps' })], lieAt);
  assert.equal(out[0].end, null);
});
