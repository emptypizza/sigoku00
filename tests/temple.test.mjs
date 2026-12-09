import assert from 'node:assert/strict';
import test from 'node:test';
import { createRunner, MOTION } from '../src/course.js';
import { COURTYARD_SPAWN, HALL_ORIGIN } from '../src/art/hall-layout.js';
import { createTemple } from '../src/temple.js';

const tick = () => new Promise((resolve) => setImmediate(resolve));
const forward = { z: 1, sprint: true };
const delta = 1 / 120;

function walk(runner, controls, until, limit = 15) {
  for (let i = 0; i < limit / delta; i++) {
    const { x, y, z } = runner.state;
    runner.step(delta, controls);
    assert.ok(
      Math.hypot(runner.state.x - x, runner.state.z - z) <= MOTION.sprint * delta + 0.00001,
      'continuous stride',
    );
    assert.ok(Math.abs(runner.state.y - y) < 0.06, 'continuous floor');
    if (until(runner.state)) return;
  }
  assert.fail('Target not reached: ' + JSON.stringify(runner.state));
}

function scene(reserve = (_claim, order) => order[0] ?? null) {
  const runner = createRunner();
  const temple = createTemple({ state: runner.state, reserve, emit() {}, announce() {} });
  return { runner, temple };
}

test('a single player walks from the overlook, up the stair-bridge across Cloud Stage into Unlimdang, then back to the pier', () => {
  const { runner } = scene(),
    self = runner.state;
  assert.deepEqual({ x: self.x, y: self.y, z: self.z }, COURTYARD_SPAWN);
  assert.equal(self.yaw, Math.PI);
  assert.equal(self.area, 'courtyard');
  walk(runner, forward, (s) => s.surfaceId === 'temple-steps');
  walk(runner, forward, (s) => s.y > 2.5);
  assert.ok(self.y < HALL_ORIGIN.y && self.area === 'courtyard');
  walk(runner, forward, (s) => s.surfaceId === 'temple-stage');
  assert.equal(self.y, HALL_ORIGIN.y);
  walk(runner, forward, (s) => s.area === 'hall');
  assert.ok(self.z >= HALL_ORIGIN.z - 4 && self.z < HALL_ORIGIN.z - 3.9);
  assert.equal(self.y, HALL_ORIGIN.y);
  walk(runner, { z: -1, sprint: true }, (s) => s.area === 'courtyard');
  walk(runner, { z: -1, sprint: true }, (s) => s.area === 'island');
  assert.equal(self.surfaceId, 'pier');
  assert.equal(self, runner.state);
  assert.equal(self.falls, 0);
});

test('walking or jumping against closed facades or stage balustrades stays safely bounded', () => {
  const { runner } = scene();
  walk(runner, forward, (s) => s.z > 37);
  walk(runner, { x: 1, sprint: true }, (s) => s.x > 12);
  for (let i = 0; i < 180; i++) runner.step(delta, { z: -1, sprint: true });
  assert.ok(runner.state.z > 35.4 && runner.state.z < 36.0);
  assert.equal(runner.state.y, HALL_ORIGIN.y);
  walk(runner, forward, (s) => s.z > 41.1);
  for (let i = 0; i < 240; i++) runner.step(delta, forward);
  const stop = runner.state.z;
  assert.ok(stop > 41.5 && stop < 41.8);
  assert.equal(runner.state.area, 'courtyard');
  runner.step(delta, { ...forward, jump: true });
  for (let i = 0; i < 180; i++) runner.step(delta, forward);
  assert.equal(runner.state.z, stop);
  assert.equal(runner.state.mode, 'sprint');
  walk(runner, { x: -1, sprint: true }, (s) => s.x < 1);
  walk(runner, forward, (s) => s.area === 'hall');
  assert.equal(runner.state.falls, 0);
});

test('leaving a hall with an outstanding reservation returns the mat after assignment', async () => {
  const calls = [];
  let assign;
  const { temple, runner } = scene((claim) => {
    calls.push(claim);
    return claim
      ? new Promise((resolve) => {
          assign = resolve;
        })
      : null;
  });
  await temple.select('pray');
  assert.deepEqual(calls, [], 'a visitor cannot reserve from the courtyard');
  walk(runner, forward, (s) => s.area === 'hall');
  const pending = temple.select('pray');
  await tick();
  temple.stop();
  walk(runner, { z: -1, sprint: true }, (s) => s.area === 'courtyard');
  assign(20);
  await pending;
  await tick();
  assert.deepEqual(calls, [true, false]);
  assert.equal(temple.state.mat, null);
  assert.equal(temple.practice.state.kind, null);
  assert.equal(temple.active, false);
});

test('the hall uses the same player for its cushion approach, rituals and walk back outside', async () => {
  const calls = [];
  const { runner, temple } = scene((claim, order) => {
    calls.push(claim);
    return order[0] ?? null;
  });
  assert.equal(temple.state, runner.state);
  walk(runner, forward, (s) => s.area === 'hall');
  await temple.select('pray');
  for (let i = 0; i < 3 / delta; i++) temple.step(delta);
  const self = runner.state,
    mat = self.mat;
  assert.equal(self.mode, 'pray');
  assert.ok(self.y > HALL_ORIGIN.y);
  assert.equal(self.yaw, Math.PI);
  temple.act();
  await temple.select('meditate');
  temple.step(delta);
  assert.equal(self.mat, mat);
  assert.equal(self.mode, 'meditate');
  temple.practice.meditation.choose('free');
  for (let i = 0; i < 7 / delta; i++) temple.step(delta);
  const before = { x: self.x, y: self.y, z: self.z };
  temple.stop();
  await tick();
  assert.deepEqual(calls, [true, false]);
  assert.deepEqual({ x: self.x, y: self.y, z: self.z }, before);
  assert.equal(temple.active, false);
  walk(runner, { z: -1, sprint: true }, (s) => s.area === 'courtyard');
  assert.equal(temple.practice.state.totals.pray, 1);
  assert.equal(temple.practice.state.totals.meditate, 1);
});
