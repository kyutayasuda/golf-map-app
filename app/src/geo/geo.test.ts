// Run: node --test src/geo/   (Node 22.18+ runs TypeScript directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bearingDeg, distanceM, greenDistances, offlineM, pointInRing } from './geo.ts';

type P = [number, number];
const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

// A point ~ at Russell Vale; 1e-5 deg latitude ≈ 1.11 m.
const O: P = [-34.355, 150.896];
const north = (m: number): P => [O[0] + m / 111195, O[1]];
const east = (m: number): P => [O[0], O[1] + m / (111195 * Math.cos((O[0] * Math.PI) / 180))];

test('distance: 100 m north', () => near(distanceM(O, north(100)), 100, 0.2));
test('distance: 150 m east', () => near(distanceM(O, east(150)), 150, 0.2));

test('bearing: north / east / south', () => {
  near(bearingDeg(O, north(100)), 0, 0.01);
  near(bearingDeg(O, east(100)), 90, 0.01);
  near(bearingDeg(north(100), O), 180, 0.01);
});

// Square green 20 m x 20 m centred 150 m north of the player.
const square = (cN: number, half: number): P[] => {
  const c = north(cN);
  const dLat = half / 111195;
  const dLon = half / (111195 * Math.cos((O[0] * Math.PI) / 180));
  return [
    [c[0] - dLat, c[1] - dLon],
    [c[0] - dLat, c[1] + dLon],
    [c[0] + dLat, c[1] + dLon],
    [c[0] + dLat, c[1] - dLon],
    [c[0] - dLat, c[1] - dLon],
  ];
};

test('green front/centre/back straight on', () => {
  const g = greenDistances(O, north(150), square(150, 10));
  near(g.front, 140, 0.3);
  near(g.centre, 150, 0.3);
  near(g.back, 160, 0.3);
});

test('green: player on the green → front is 0', () => {
  const g = greenDistances(north(145), north(150), square(150, 10));
  assert.equal(g.front, 0);
  near(g.back, 15, 0.3);
});

test('green: no outline falls back to centre', () => {
  const g = greenDistances(O, north(150), null);
  assert.equal(g.front, g.centre);
  assert.equal(g.back, g.centre);
});

test('point in ring', () => {
  assert.ok(pointInRing(north(150), square(150, 10)));
  assert.ok(!pointInRing(north(170), square(150, 10)));
});

test('offline: right of line is positive', () => {
  near(offlineM(O, north(200), [north(150)[0], east(10)[1]]), 10, 0.2);
  near(offlineM(O, north(200), [north(150)[0], east(-12)[1]]), -12, 0.2);
});
