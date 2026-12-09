import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRunner, LANDMARKS, MOTION } from '../src/course.js';

const forward = { x: 0, z: -1 };
const run = { ...forward, sprint: true };
const step = 1 / 120;

function drive(runner, input, reached, seconds = 150) {
  const events = [];
  for (let i = 0; i < seconds / step; i++) {
    events.push(...runner.step(step, input));
    if (reached(runner.state, events)) return events;
  }
  assert.fail('Timed out at ' + JSON.stringify(runner.state));
}
const untilZ = z => state => state.z <= z;

function leap(runner, input) {
  const events = runner.step(step, { ...input, jump: true });
  assert.deepEqual(events, ['jump']);
}

function firstRock(runner) {
  drive(runner, run, untilZ(-47.76));
  leap(runner, forward);
  drive(runner, {}, state => state.stage === 1);
}

function farBank(runner) {
  firstRock(runner);
  drive(runner, run, untilZ(-60.5));
  leap(runner, run);
  drive(runner, {}, state => state.stage === 2);
}

test('measure flat-ground range from walking and sprinting controller inputs', t => {
  for (const sprint of [false, true]) {
    const r = createRunner();
    const start = r.state.z;
    leap(r, { ...forward, sprint });
    drive(r, {}, (_, events) => events.includes('land'));
    const range = start - r.state.z;
    t.diagnostic((sprint ? 'sprint' : 'walk') + ' range = ' + range.toFixed(3) + ' m');
    assert.ok(sprint ? range > 2.85 : range > 1.05 && range < 2.85);
    const landing = r.state.z;
    for (let i = 0; i < 120; i++) r.step(step, {});
    assert.equal(r.state.z, landing);
  }
});

test('short second jump falls and restores the last rock, followed by full successful route', () => {
  const r = createRunner();
  assert.equal(r.sit(0), false);
  firstRock(r);
  drive(r, forward, untilZ(-60.91));
  leap(r, forward);
  // Pressing jump again while airborne cannot reset the vertical velocity.
  const failed = drive(r, { jump: true }, s => s.falls === 1);
  assert.ok(failed.includes('fall'));
  assert.ok(!failed.includes('jump'));
  assert.equal(r.state.surfaceId, 'steppingStone');
  assert.equal(r.state.z, r.state.checkpoint.z);
  assert.equal(r.state.mode, 'idle');
  drive(r, run, untilZ(-60.58));
  leap(r, run);
  drive(r, {}, s => s.stage === 2);
  drive(r, run, untilZ(-109.17));
  leap(r, run);
  const contact = drive(r, {}, s => s.mode === 'hang');
  assert.ok(contact.includes('hang'));
  assert.ok(Math.abs(r.state.y + MOTION.handHeight - LANDMARKS.ledge.y) < 0.00001);
  const mantle = drive(r, {}, s => s.mode === 'climb');
  assert.ok(mantle.includes('climb'));
  drive(r, {}, s => s.stage === 3);
  assert.equal(r.state.y, LANDMARKS.ledge.y);
  drive(r, run, untilZ(-176));
  assert.equal(r.nearby(), 'sit');
  assert.ok(r.sit(1));
  r.meditation.choose('free');
  drive(r, {}, s => s.cycles === 1);
  assert.ok(r.stand());
  assert.equal(r.state.complete, false);
  assert.ok(r.sit(0));
  r.meditation.choose('free');
  drive(r, {}, s => s.complete);
  assert.equal(r.state.cycles, 3);
  const before = r.state;
  r.restart();
  assert.equal(before, r.state);
  assert.equal(r.state.surfaceId, 'pier');
  assert.deepEqual({x:r.state.x,y:r.state.y,z:r.state.z},LANDMARKS.pier);
  assert.equal(r.state.complete,false);
  assert.equal(r.state.falls,0);
});

test('running off the cliff and jumping outside the marked handhold both miss the wall', () => {
  const r = createRunner();
  farBank(r);
  drive(r, run, s => s.falls === 1);
  assert.equal(r.state.surfaceId, 'wallRun');
  drive(r, {x: 1, z: 0}, s => s.x > LANDMARKS.ledge.halfWidth + 0.18);
  drive(r, run, untilZ(-109.16));
  leap(r, run);
  const events = drive(r, {}, s => s.falls === 2);
  assert.ok(!events.includes('hang'));
  assert.equal(r.state.stage, 2);
});

test('a reachable handhold needs room for the body above the mantle', async () => {
  // This isolated course copy adds one low rock overhang beyond the visible lip.
  // The player still reaches the wall by walking and jumping from the harbor.
  const fixture = await import('../src/course.js?low-clearance-fixture');
  const edge = fixture.LANDMARKS.ledge;
  fixture.SURFACES.push({
    id: 'overhang', material: 'stone', bottom: edge.y + 1.13,
    heightAt: () => edge.y + 1.48, safeZ: edge.z - 0.75,
    polygon: [[-1, edge.z - 0.3], [1, edge.z - 0.3], [1, edge.z - 1.3], [-1, edge.z - 1.3]],
  });
  const r = fixture.createRunner();
  farBank(r);
  drive(r, run, untilZ(-109.17));
  leap(r, run);
  const events = drive(r, {}, s => s.falls === 1);
  assert.ok(!events.includes('hang'));
  assert.equal(r.state.stage, 2);
  assert.equal(r.state.surfaceId, 'wallRun');
});

test('knockback impulse pushes standing novice without rotating yaw and respects sit lock', () => {
  const r = createRunner();
  const initialYaw = r.state.yaw;
  const startZ = r.state.z;
  assert.equal(r.impulse(0, -1, 5), true);
  for (let i = 0; i < 60; i++) r.step(step, {});
  assert.ok(r.state.z < startZ - 0.35, 'knockback shifts position along impulse direction');
  assert.equal(r.state.yaw, initialYaw, 'knockback leaves facing yaw intact');
  assert.equal(r.state.mode, 'idle', 'knockback does not trigger walk mode');

  // Cannot apply knockback while seated at summit overlook until stand() is called.
  farBank(r);
  drive(r, run, untilZ(-109.17));
  leap(r, run);
  drive(r, {}, s => s.stage === 3);
  drive(r, run, untilZ(-176));
  assert.equal(r.sit(0), true);
  const sitZ = r.state.z;
  assert.equal(r.impulse(0, -1, 5.8), false);
  r.stand();
  assert.equal(r.impulse(0, -1, 5.8), true);
  for (let i = 0; i < 60; i++) r.step(step, {});
  assert.ok(r.state.z < sitZ - 0.35);
});
