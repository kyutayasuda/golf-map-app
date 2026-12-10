// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { availablePresets, CLUB_PRESETS, DEFAULT_BAG, MAX_CLUBS, moveItem, parseLoft, shortClubName } from './clubs.ts';

test('default bag: 14 clubs, all of them presets', () => {
  assert.equal(DEFAULT_BAG.length, MAX_CLUBS);
  for (const name of DEFAULT_BAG) assert.ok(CLUB_PRESETS.some((p) => p.name === name), name);
});

test('availablePresets hides clubs already in the bag, ignoring case and spaces', () => {
  const left = availablePresets(['driver ', '7 IRON']).map((p) => p.name);
  assert.ok(!left.includes('Driver'));
  assert.ok(!left.includes('7 Iron'));
  assert.ok(left.includes('3 Wood'));
  assert.equal(availablePresets(CLUB_PRESETS.map((p) => p.name)).length, 0);
});

test('moveItem: up, down, clamped, out of range', () => {
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, 1), ['a', 'c', 'b']);
  assert.deepEqual(moveItem(['a', 'b', 'c'], 0, 1), ['b', 'a', 'c']);
  assert.deepEqual(moveItem(['a', 'b', 'c'], 0, -1), ['a', 'b', 'c']);
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, 5), ['a', 'b', 'c']);
  assert.deepEqual(moveItem(['a', 'b', 'c'], 7, 0), ['a', 'b', 'c']);
});

test('parseLoft', () => {
  assert.deepEqual(parseLoft(''), { ok: true, value: null });
  assert.deepEqual(parseLoft(' 56 '), { ok: true, value: 56 });
  assert.deepEqual(parseLoft('10,5'), { ok: true, value: 10.5 });
  assert.deepEqual(parseLoft('9°'), { ok: true, value: 9 });
  assert.deepEqual(parseLoft('abc'), { ok: false });
  assert.deepEqual(parseLoft('95'), { ok: false });
});

test('shortClubName', () => {
  assert.equal(shortClubName('7 Iron'), '7i');
  assert.equal(shortClubName('3 wood'), '3W');
  assert.equal(shortClubName('4 Hybrid'), '4H');
  assert.equal(shortClubName('Driver'), 'Dr');
  assert.equal(shortClubName('SW'), 'SW');
  assert.equal(shortClubName('Mini driver'), 'Mini');
});
