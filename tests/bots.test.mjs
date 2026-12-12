import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRoomCore, MAX_ROOM_VISITORS, validateMoveState } from '../worker/src/room-core.mjs';
import { isValidNoviceName } from '../src/names.js';
import { startRound } from '../src/time-attack.js';
import { HALL_CUSHIONS } from '../src/art/hall-layout.js';

test('sanctuary rooms host 5 distinct poetic-named resident bots excluded from human visitor cap', () => {
  const room = createRoomCore({ roomName: 'sanctuary-1' });
  assert.equal(room.size, 0, 'human visitor count starts at 0 despite 5 resident bots');

  const initialPeers = room.snapshot();
  const bots = initialPeers.filter((p) => p.bot === true);
  assert.equal(bots.length, 5);

  const botNames = new Set();
  for (const bot of bots) {
    assert.ok(isValidNoviceName(bot.name), 'bot name is valid curated 2-word Korean name');
    assert.ok(!botNames.has(bot.name), 'bot names are distinct');
    botNames.add(bot.name);
    const checked = validateMoveState(bot, bot.mat, bot.seat);
    assert.equal(checked.ok, true, `bot ${bot.id} initial pose passes protocol validation`);
    assert.equal(checked.ignore, false);
  }

  // Joining a human who happens to pick a bot's name assigns a non-colliding name
  const firstBotName = bots[0].name;
  const joined = room.join({ id: 'human-1', appearance: 'boy', name: firstBotName });
  assert.equal(room.size, 1);
  assert.ok(!botNames.has(joined.visitor.name), 'human name does not collide with any bot');

  // Room capacity allows full 24 humans alongside the 5 resident bots
  for (let i = 2; i <= MAX_ROOM_VISITORS; i++) {
    assert.equal(room.canJoin(false), true);
    room.join({ id: 'human-' + i, appearance: i % 2 ? 'girl' : 'boy', name: '맑은 바람' });
  }
  assert.equal(room.canJoin(false), false);
});

test('resident bots walk, perform rituals, meditate with mudras, traverse island trail, and emit valid poses', () => {
  const room = createRoomCore({ roomName: 'trail-test' });
  const seenSurfaces = new Set();
  const seenModes = new Set();
  const seenGestures = new Set();

  let now = 10000;
  room.tickBots(now);
  for (let step = 0; step < 520; step++) {
    now += 150; // 78 seconds total simulated time
    const { peers } = room.tickBots(now);
    for (const p of peers) {
      const checked = validateMoveState(p, p.mat, p.seat);
      assert.equal(checked.ok, true, `ticked pose valid for ${p.id} in mode ${p.mode} area ${p.area}`);
      seenSurfaces.add(p.surfaceId);
      seenModes.add(p.mode);
      if (p.gesture !== undefined) seenGestures.add(p.gesture);
    }
  }

  assert.ok(seenModes.has('walk') || seenModes.has('sprint'), 'bots actively move');
  assert.ok(seenModes.has('pray') || seenModes.has('bow') || seenModes.has('chant'), 'bots practice rituals');
  assert.ok(seenModes.has('meditate'), 'bots meditate');
  assert.ok(seenGestures.size >= 2, 'meditating bot performs rhythm mudra gestures');
  assert.ok(seenSurfaces.has('steppingStone'), 'mountaineer bot leaps across Windbrook stepping stones');
  assert.ok(seenSurfaces.has('farBank'), 'mountaineer bot lands on far bank');
  assert.ok(seenSurfaces.has('ledge') || seenSurfaces.has('ridge') || seenSurfaces.has('summit'), 'mountaineer bot climbs cliff ledge');
});

test('punching bots applies knockback, 2-hit consecutive cultivation cancellation, and feisty counter-punches', () => {
  const room = createRoomCore({ roomName: 'pvp-bot-test' });
  room.join({ id: 'human-a', appearance: 'boy', name: '푸른 솔잎', merit: 80, round: startRound(0) });

  const bot1 = room.snapshot('human-a').find((p) => p.id === 'bot-1');
  assert.notEqual(bot1.mat, null, 'bot-1 starts cultivating on a cushion');

  // Position human-a directly in front of bot-1
  room.move('human-a', {
    area: 'hall',
    mat: null,
    seat: null,
    x: bot1.x,
    y: bot1.y,
    z: bot1.z - 1.1,
    yaw: Math.PI,
    mode: 'idle',
    phase: 0,
    breath: 0,
    cycles: 0,
    stage: 0,
    surfaceId: 'temple-floor',
  }, 1000);

  // 1st hit: bot-1 endures on cushion
  const hit1 = room.punch('human-a', { arm: 1, targetId: 'bot-1', x: bot1.x, y: bot1.y, z: bot1.z - 1.1, yaw: Math.PI }, 2000);
  assert.equal(hit1.ok, true);
  assert.equal(hit1.event.targetId, 'bot-1');
  assert.equal(hit1.meritUpdates[0].healed, true);
  assert.deepEqual(hit1.meritUpdates.map(({ change }) => change), [
    { value: 70, delta: -10, reason: 'strike' },
  ]);
  assert.notEqual(hit1.dirtyPeers[0].mat, null, '1st hit preserves bot cultivation');

  // 2nd consecutive hit (within 2.5s): cancels bot-1 cultivation and knocks back
  const hit2 = room.punch('human-a', { arm: -1, targetId: 'bot-1', x: bot1.x, y: bot1.y, z: bot1.z - 1.1, yaw: Math.PI }, 2450);
  assert.equal(hit2.ok, true);
  assert.equal(hit2.dirtyPeers[0].mat, null, '2nd consecutive hit cancels bot cultivation');
  assert.equal(hit2.dirtyPeers[0].mode, 'idle', 'cancelled bot leaves practice mode');

  room.tickBots(2500);
  for (let t = 2600; t <= 3100; t += 100) room.tickBots(t);
  const movedBot1 = room.snapshot('human-a').find((p) => p.id === 'bot-1');
  assert.ok(movedBot1.z > bot1.z + 0.25, 'bot-1 physically knocked back off cushion');

  // Test feisty counter-punch from bot-3 (martial novice)
  const bot3 = room.snapshot('human-a').find((p) => p.id === 'bot-3');
  room.move('human-a', {
    area: bot3.area,
    mat: null,
    seat: null,
    x: bot3.x,
    y: bot3.y,
    z: bot3.z - 1.1,
    yaw: Math.PI,
    mode: 'idle',
    phase: 0,
    breath: 0,
    cycles: 0,
    stage: 0,
    surfaceId: bot3.surfaceId,
  }, 3200);

  // Hit bot-3 until duel kicks in (probabilistic 0.78 on non-seeded or deterministic Seeded PRNG; try up to 5 hits spaced past duel cooldown or check punches)
  let counterPunch = null;
  let clock = 5000;
  for (let round = 0; round < 5 && !counterPunch; round++) {
    const snap3 = room.snapshot('human-a').find((p) => p.id === 'bot-3');
    room.move('human-a', {
      area: snap3.area,
      mat: null,
      seat: null,
      x: snap3.x,
      y: snap3.y,
      z: snap3.z - 1.0,
      yaw: Math.PI,
      mode: 'idle',
      phase: 0,
      breath: 0,
      cycles: 0,
      stage: 0,
      surfaceId: snap3.surfaceId,
    }, clock);
    room.punch('human-a', { arm: 1, targetId: 'bot-3', x: snap3.x, y: snap3.y, z: snap3.z - 1.0, yaw: Math.PI }, clock);
    for (let s = 0; s < 20; s++) {
      clock += 100;
      const out = room.tickBots(clock);
      const hitHuman = out.punches.find((e) => e.id === 'bot-3' && e.targetId === 'human-a');
      if (hitHuman) {
        assert.ok(out.meritUpdates.some(({ visitor, change, healed }) =>
          visitor.id === 'human-a' && change.reason === 'patience' && change.delta === 5 && healed));
        counterPunch = hitHuman;
        break;
      }
    }
    clock += 7000;
  }
  assert.ok(counterPunch, 'martial novice bot-3 chases and lands counter-punch on attacker');

  // Verify human priority cushion yielding when claiming a mat occupied by a bot
  const botMatId = room.snapshot('human-a').find((p) => p.mat !== null).mat;
  const onlyOrder = [botMatId];
  assert.equal(room.claimMat('human-a', true, onlyOrder, clock).mat, botMatId, 'human claim reclaims bot cushion');
  assert.ok(onlyOrder[0] < HALL_CUSHIONS.length);
});

test('bot serialize and hydrate preserve bot identity and placement across hibernation', () => {
  const room = createRoomCore({ roomName: 'hibernation-test' });
  let clock = 1000;
  room.tickBots(clock);
  for (let i = 0; i < 20; i++) {
    clock += 100;
    room.tickBots(clock);
  }
  const saved = room.serializeBots();
  const before = room.snapshot();

  const restored = createRoomCore({ roomName: 'hibernation-test' });
  restored.hydrateBots(saved);
  const after = restored.snapshot();
  assert.equal(after.length, before.length);
  for (let i = 0; i < before.length; i++) {
    assert.equal(after[i].name, before[i].name);
    assert.ok(Math.hypot(after[i].x - before[i].x, after[i].z - before[i].z) < 0.05);
  }
});
