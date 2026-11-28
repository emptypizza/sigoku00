import assert from 'node:assert/strict';
import test from 'node:test';
import { createTemple } from '../src/temple.js';

const tick = () => new Promise((resolve) => setImmediate(resolve));

test('leaving a hall with an outstanding claim returns the mat after its assignment arrives', async () => {
  const calls = [];
  let assign;
  const temple = createTemple({
    reserve(claim) {
      calls.push(claim);
      return claim
        ? new Promise((resolve) => {
            assign = resolve;
          })
        : null;
    },
    emit() {},
    announce() {},
  });
  const pending = temple.select('pray');
  await tick();
  temple.stop();
  assign(20);
  await pending;
  await tick();
  temple.step(0.1, {});
  assert.deepEqual(calls, [true, false]);
  assert.equal(temple.state.mat, null);
  assert.equal(temple.practice.state.kind, null);
});

test('practice changes share one reservation and moving away from a cushion returns to the floor', async () => {
  const calls = [];
  const temple = createTemple({
    reserve(claim, order) {
      calls.push(claim);
      return order[0] ?? null;
    },
    emit() {},
    announce() {},
  });
  await temple.select('pray');
  for (let i = 0; i < 150; i++) temple.step(1 / 60, {});
  assert.equal(temple.state.mode, 'pray');
  const mat = temple.state.mat;
  assert.ok(temple.state.y > 0);
  await temple.select('meditate');
  temple.step(0.05, {});
  assert.equal(temple.state.mat, mat);
  assert.equal(temple.state.mode, 'meditate');
  temple.stop();
  await tick();
  assert.deepEqual(calls, [true, false]);
  for (let i = 0; i < 28; i++) temple.step(1 / 60, { z: 1 });
  assert.equal(temple.state.y, 0);
});

test('the central doorway is reachable and closed paper screens block free walking', () => {
  const temple = createTemple({ reserve() {}, emit() {}, announce() {} });
  for (let i = 0; i < 60; i++) temple.step(1 / 60, { z: 1 });
  assert.equal(temple.atDoor(), true);
  for (let i = 0; i < 160; i++) temple.step(1 / 60, { x: 1 });
  assert.ok(temple.state.x < 3.1);
  temple.reset();
  for (let i = 0; i < 110; i++) temple.step(1 / 60, { x: 1 });
  for (let i = 0; i < 100; i++) temple.step(1 / 60, { z: 1 });
  assert.ok(temple.state.x > 4);
  assert.ok(temple.state.z < 3.5);
});
