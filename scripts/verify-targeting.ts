/**
 * Pure checks for src/game/targeting.ts.
 *
 * Usage: npx tsx scripts/verify-targeting.ts
 */
import assert from 'node:assert/strict';
import {
  TargetLock,
  clampAimPoint,
  pickTarget,
  type TargetCandidate,
} from '../src/game/targeting';

const candidate = (
  id: string,
  distance: number,
  hp: number,
  maxHp: number,
  threat: number
): TargetCandidate => ({
  id,
  x: distance,
  z: 0,
  hp,
  maxHp,
  level: 1,
  threat,
  distance,
});

const candidates = [
  candidate('near', 2, 90, 100, 10),
  candidate('low', 6, 20, 100, 10),
  candidate('danger', 8, 80, 100, 90),
];

assert.equal(pickTarget(candidates, 'nearest')?.id, 'near');
assert.equal(pickTarget(candidates, 'lowestHp')?.id, 'low');
assert.equal(pickTarget(candidates, 'threat')?.id, 'danger');
assert.equal(
  pickTarget([candidate('dead', 1, 0, 100, 999)], 'nearest'),
  null
);

// Ties fall back to distance for every priority.
const tieA = candidate('tie-far', 5, 50, 100, 20);
const tieB = candidate('tie-near', 3, 50, 100, 20);
assert.equal(pickTarget([tieA, tieB], 'lowestHp')?.id, 'tie-near');
assert.equal(pickTarget([tieA, tieB], 'threat')?.id, 'tie-near');

// Lock toggles on/off and validates alive + range.
const lock = new TargetLock();
assert.equal(lock.id, null);
assert.equal(lock.toggle('near'), true);
assert.equal(lock.id, 'near');
assert.equal(lock.validate(candidates, 16)?.id, 'near');
assert.equal(lock.toggle('near'), false);
assert.equal(lock.id, null);

lock.toggle('near');
assert.equal(lock.validate(candidates, 1), null);
assert.equal(lock.id, null, 'out-of-range lock must clear');

lock.toggle('low');
assert.equal(
  lock.validate([candidate('low', 4, 0, 100, 10)], 16),
  null
);
assert.equal(lock.id, null, 'dead lock must clear');

// Aim clamp keeps inside points and pulls outside points to the radius.
const origin = { x: 0, z: 0 };
assert.deepEqual(clampAimPoint(origin, { x: 3, z: 4 }, 10), {
  x: 3,
  z: 4,
});
const clamped = clampAimPoint(origin, { x: 30, z: 40 }, 10);
assert.equal(Math.round(Math.hypot(clamped.x, clamped.z) * 1e6) / 1e6, 10);
assert.equal(clamped.x, 6);
assert.equal(clamped.z, 8);

console.log('verify-targeting: all checks passed');
