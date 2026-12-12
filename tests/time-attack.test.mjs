import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HP_START, HP_MAX, HP_MINUTE, hpAt, isRound, startRound, recover, timeLabel } from '../src/time-attack.js';
import { createRoomCore } from '../worker/src/room-core.mjs';
import { openProfile, closeProfile, checkpoint, recordAction, readMerit } from '../worker/src/merit-store.mjs';

const t = 1_800_432_012_345;
function ledger(merit = 0) {
  const db = new Map([['balance', merit]]);
  return { get: (k) => structuredClone(db.get(k)), put: (k, v) => db.set(k, structuredClone(v)) };
}

test('the countdown and HP agree on both sides of every minute including exact zero', () => {
  const r = startRound(t);
  assert.deepEqual([HP_START, HP_MAX, HP_MINUTE], [60, 120, 60_000]);
  assert.ok(isRound(r));
  assert.equal(timeLabel(r.expiresAt - t), '60:00');
  for (let i = 1; i <= 60; i++) {
    const at = t + 60_000 * i;
    assert.equal(hpAt(r, at - 1), 61 - i);
    assert.equal(hpAt(r, at), 60 - i);
    assert.equal(hpAt(r, at + 1), 60 - i);
  }
  assert.equal(hpAt(r, t + 86400000), 0);
  assert.equal(timeLabel(1), '00:01');
  assert.equal(timeLabel(-5000), '00:00');
  assert.equal(timeLabel(120 * HP_MINUTE), '120:00');
});

test('one accepted action adds a minute without resetting its phase or banking time at 120', () => {
  let round = recover(startRound(t), t + 59_999);
  assert.equal(hpAt(round, t + 59_999), 61);
  assert.equal(hpAt(round, t + 60_000), 60);
  assert.equal(timeLabel(round.expiresAt - t - 59_999), '60:01');
  for (let i = 0; i < 500; i++) round = recover(round, t + 60_100);
  assert.equal(hpAt(round, t + 119_999), 120);
  assert.equal(hpAt(round, t + 120_000), 119);
  assert.equal(recover(round, round.expiresAt), round);
  assert.equal(hpAt(recover(round, round.expiresAt - 1), round.expiresAt), 1);
});

test('rejoining, duplicate retries and new rooms keep the current round and existing merit', () => {
  const kv = ledger(-80);
  const first = openProfile(kv, 'a', t);
  const hit = recordAction(kv, 'strike', 'a', t + 59000);
  assert.equal(hit.change.value, -90);
  assert.equal(hit.healed, true);
  const next = openProfile(kv, 'b', t + 60001, true);
  assert.equal(next.round.startedAt, first.round.startedAt);
  assert.equal(hpAt(next.round, t + 60001), 60);
  const end = next.round.expiresAt;
  for (let at = t + 120000; at <= end; at += 60000) checkpoint(kv, 'a', at);
  closeProfile(kv, 'a', end);
  closeProfile(kv, 'b', end);
  assert.equal(recordAction(kv, 'patience', 'a', end), null);
  assert.equal(hpAt(openProfile(kv, 'c', end + 9).round, end + 9), 0);
  const restarted = openProfile(kv, 'c', end + 1000, true);
  assert.equal(hpAt(restarted.round, end + 1000), 60);
  assert.equal(restarted.merit, -90);
  assert.deepEqual(openProfile(kv, 'c', end + 32000, true), restarted);
  assert.equal(recordAction(kv, 'strike', 'a', t + 1000), null);
  assert.equal(readMerit(kv), -90);
});

test('healing depends on the accepted action, including both merit limits', () => {
  for (const [initial, reason] of [[-1000, 'strike'], [1000, 'patience'], [1000, 'breath']]) {
    const kv = ledger(initial);
    openProfile(kv, 'a', t);
    const { round, change, healed } = recordAction(kv, reason, 'a', t + 1000);
    assert.equal(change.delta, 0);
    assert.equal(healed, true);
    assert.equal(hpAt(round, t + 1000), 61);
    assert.throws(() => recordAction(kv, 'heal', 'a', t + 1001));
    assert.deepEqual(openProfile(kv, 'a', t + 1002).round, round);
  }
});

test('hits credit both players once, misses and spam do not, HP stays private across hydration', () => {
  const room = createRoomCore({ botCount: 0 });
  const a = room.join({ id: 'a', round: startRound(t) }).visitor;
  const b = room.join({ id: 'b', round: startRound(t) }).visitor;
  room.move('a', { ...a.state, hp: 120, round: startRound(t + 30000) }, t);
  room.punch('a', { targetId: null }, t);
  assert.equal(hpAt(a.round, t), 60);
  const hit = room.punch('a', { targetId: 'b' }, t + 500);
  assert.deepEqual(hit.meritUpdates.map((u) => u.healed), [true, true]);
  assert.equal(room.punch('a', { targetId: 'b' }, t + 520).ok, false);
  room.hydrate(structuredClone([a, b]));
  for (const visitor of [a, b]) assert.equal(hpAt(room.visitor(visitor.id).round, t + 600), 61);
  for (const peer of room.snapshot()) {
    for (const field of ['hp', 'round', 'expiresAt', 'merit', 'ledgerId']) assert.ok(!(field in peer));
  }
});

test('expired players cannot move, hold new reservations, hit, be hit or earn another breath', () => {
  const room = createRoomCore({ botCount: 0 });
  const a = room.join({ id: 'a', round: startRound(t) }).visitor;
  room.join({ id: 'b', round: startRound(t + 30_000) });
  const seat = room.claimSeat('a', true, 0, t).seat;
  const pose = { ...a.state, area: 'island', mode: 'sit', seat };
  room.move('a', pose, t);
  room.move('a', { ...pose, cycles: 1 }, t + 5600);
  room.move('a', { ...pose, cycles: 1 }, t + 11200);
  assert.equal(hpAt(a.round, t + 11200), 61);
  const now = a.round.expiresAt;
  room.visitor('b').round = startRound(now - 10);
  assert.equal(room.move('a', { ...pose, cycles: 2 }, now).ok, false);
  assert.equal(room.punch('a', { targetId: 'b' }, now).ok, false);
  assert.equal(room.punch('b', { targetId: 'a' }, now).meritUpdates.length, 0);
  assert.equal(room.claimMat('a', true, [1], now).mat, null);
  assert.equal(room.claimSeat('a', true, 1, now).seat, null);
  assert.deepEqual(room.expired(now).map((v) => v.id), ['a']);
  room.leave('a');
  assert.equal(room.claimSeat('b', true, 0, now).seat, 0);
});


test('40 seconds online, a day away and 20 more seconds use exactly one HP', () => {
  const kv = ledger(30);
  openProfile(kv, 'a', t);
  closeProfile(kv, 'a', t + 40000);
  const resume = t + 40000 + 86400000;
  const { round, merit } = openProfile(kv, 'b', resume);
  assert.equal(merit, 30);
  assert.equal(hpAt(round, resume + 19999), 60);
  assert.equal(hpAt(round, resume + 20000), 59);
  assert.equal(recordAction(kv, 'breath', 'a', resume + 20000), null);
  const action = recordAction(kv, 'breath', 'b', resume + 20000);
  assert.equal(hpAt(action.round, resume + 20000), 60);
});

test('two concurrent rooms share one clock, including an action in the other tab', () => {
  const kv = ledger();
  openProfile(kv, 'a', t);
  openProfile(kv, 'b', t + 15000);
  recordAction(kv, 'strike', 'b', t + 16000);
  const profile = checkpoint(kv, 'a', t + 20000);
  assert.equal(hpAt(profile.round, t + 20000), 61);
  assert.equal(profile.merit, -10);
  closeProfile(kv, 'a', t + 26000);
  closeProfile(kv, 'b', t + 40000);
  closeProfile(kv, 'a', t + 50000);
  const { round } = openProfile(kv, 'c', t + 300000);
  assert.equal(hpAt(round, t + 319999), 61);
  assert.equal(hpAt(round, t + 320000), 60);
});

test('a lost socket without a close event resumes from its last server checkpoint', () => {
  const kv = ledger();
  openProfile(kv, 'a', t);
  checkpoint(kv, 'a', t + 25000);
  const resumed = t + 86400000;
  const { round } = openProfile(kv, 'b', resumed);
  assert.equal(hpAt(round, resumed + 34999), 60);
  assert.equal(hpAt(round, resumed + 35000), 59);
  assert.equal(checkpoint(kv, 'a', resumed + 1000), null);
});

test('a lost socket never overwrites a later confirmed exit in a different tab', () => {
  const kv = ledger();
  openProfile(kv, 'lost', t);
  checkpoint(kv, 'lost', t + 25000);
  openProfile(kv, 'second', t + 35000);
  checkpoint(kv, 'second', t + 60000);
  closeProfile(kv, 'second', t + 80000);
  const later = t + 86400000;
  const { round } = openProfile(kv, 'third', later);
  assert.equal(later - round.startedAt, 80000);
  assert.equal(hpAt(round, later), 59);
  assert.equal(hpAt(round, later + 40000), 58);
});

test('a clock sync includes the latest merit when HP is full in another room', () => {
  const kv = ledger();
  openProfile(kv, 'a', t);
  openProfile(kv, 'b', t + 1);
  for (let i = 0; i < 60; i++) recordAction(kv, 'strike', 'a', t + 500 * i);
  const first = checkpoint(kv, 'b', t + 30000);
  assert.equal(hpAt(first.round, t + 30000), 120);
  const action = recordAction(kv, 'breath', 'a', t + 36000);
  assert.equal(action.healed, false);
  const second = checkpoint(kv, 'b', t + 37000);
  assert.deepEqual(second.round, first.round);
  assert.equal(second.merit, first.merit + 5);
});

test('late disconnect, clock sync or action after sleep cannot spend offline minutes', () => {
  for (const signal of ['close', 'time', 'action']) {
    const kv = ledger(10);
    openProfile(kv, 'a', t);
    checkpoint(kv, 'a', t + 25000);
    const late = t + 17 * 60000;
    if (signal === 'close') closeProfile(kv, 'a', late);
    if (signal === 'time') assert.equal(checkpoint(kv, 'a', late), null);
    if (signal === 'action') assert.equal(recordAction(kv, 'breath', 'a', late), null);
    const now = late + 50000;
    const { round, merit } = openProfile(kv, 'b', now);
    assert.equal(now - round.startedAt, 25000);
    assert.equal(merit, 10);
    assert.equal(hpAt(round, now + 34999), 60);
    assert.equal(hpAt(round, now + 35000), 59);
  }
});

test('room checks a silent connection after hibernation but leaves a slow active tab alone', () => {
  const room = createRoomCore({ botCount: 0 });
  const a = room.join({ id: 'a', ledgerId: 'profile', round: startRound(t) }).visitor;
  a.lastTimeSync = t;
  room.hydrate(structuredClone([a]));
  assert.deepEqual(room.expired(t + 60000), []);
  assert.deepEqual(room.expired(t + 100001).map((v) => v.id), ['a']);
  const kv = ledger();
  openProfile(kv, 'a', t);
  for (let i = 1; i <= 59; i++) assert.ok(checkpoint(kv, 'a', t + 60000 * i));
  const final = checkpoint(kv, 'a', t + 3600000);
  assert.equal(hpAt(final.round, t + 3600000), 0);
});
