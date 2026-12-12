import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMOTES, EMOTE_MS, emoteDistance, canEmote, inPractice } from '../src/emotes.js';
import { createRoomCore } from '../worker/src/room-core.mjs';
import { createRoomEmotes } from '../worker/src/room-emotes.mjs';
import { startRound } from '../src/time-attack.js';

const wave = { t: 'emote', kind: 'wave' };
const join = (room, id) => room.join({ id, round: startRound(0), merit: -15 }).visitor;

test('only curated ids are accepted, and expressions never change HP, breath credit, or merit', () => {
  const room = createRoomCore({ botCount: 0 });
  const a = join(room, 'a');
  assert.equal(new Set(EMOTES.map((e) => e.id)).size, 8);
  const before = structuredClone(a);
  for (const bad of [null, {}, { t: 'emote', kind: 'raw' }, { ...wave, id: 'fake' },
    { ...wave, bot: 'reply' }, { ...wave, text: 'hi' }, { ...wave, kind: ['wave'] }])
    assert.equal(room.emote('a', bad, 1000), null);
  for (const [i, { id }] of EMOTES.entries()) {
    const time = i * EMOTE_MS + 1000;
    const { event, ids } = room.emote('a', { t: 'emote', kind: id }, time);
    assert.deepEqual(event, { t: 'emote', id: 'a', kind: id });
    assert.deepEqual([...ids], ['a']);
    assert.equal(room.emote('a', wave, time + EMOTE_MS - 1), null);
  }
  assert.deepEqual(a, { ...before, lastEmoteAt: 22000 });
  assert.equal(room.emote('a', wave, a.round.expiresAt), null);
  assert.equal(room.emote('fake', wave, 60000), null);
});

test('3D range includes 12 m across the outdoor path, excludes indoor and expired visitors', () => {
  const room = createRoomCore({ botCount: 0 });
  const a = join(room, 'a');
  for (const [id, patch] of Object.entries({
    edge: { area: 'island', z: a.state.z - 12 }, tooFar: { x: 12.001 },
    above: { x: 10, y: 10 }, hall: { area: 'hall' }, near: { x: 6 }, expired: {},
  })) {
    const visitor = join(room, id);
    assert.ok(room.move(id, { ...visitor.state, ...patch }, 10).ok);
    if (id === 'expired') visitor.round.expiresAt = 100;
  }
  assert.equal(emoteDistance(a.state, room.visitor('near').state), 6);
  assert.deepEqual([...room.emote('a', wave, 1000).ids], ['a', 'edge', 'near']);
  assert.deepEqual([...room.emote('hall', wave, 1000).ids], ['hall']);
  assert.equal(emoteDistance({}, null), Infinity);
});

test('cooldown survives sleep, but the expression is never present in peer state or replayed', () => {
  const room = createRoomCore({ botCount: 0 });
  const visitor = join(room, 'a');
  room.emote('a', wave, 1000);
  const restored = createRoomCore({ botCount: 0 });
  restored.hydrate([structuredClone(visitor)]);
  assert.equal(restored.emote('a', wave, 3999), null);
  assert.equal(restored.emote('a', wave, 4000).event.kind, 'wave');
  assert.doesNotMatch(JSON.stringify(restored.snapshot()), /emote|wave|ledgerId|expiresAt/i);
  restored.leave('a');
  assert.equal(restored.emote('a', wave, 8000), null);
});

test('receiving does not disturb practice, falling, hanging or a climb', () => {
  const room = createRoomCore({ botCount: 0 });
  join(room, 'a');
  const b = join(room, 'b');
  for (const mode of ['sit', 'bow', 'pray', 'chant', 'meditate', 'climb', 'hang', 'jump', 'fall']) {
    b.state.mode = mode;
    assert.equal(inPractice(b.state), ['sit', 'bow', 'pray', 'chant', 'meditate'].includes(mode));
    assert.equal(room.emote('b', wave, 4000), null);
  }
  b.state.mode = 'meditate';
  const before = structuredClone(b);
  assert.ok(room.emote('a', wave, 4000).ids.has('b'));
  assert.deepEqual(b, before);
  for (const mode of ['idle', 'walk', 'sprint']) assert.ok(canEmote({ mode }));
});

function fixture() {
  const visitors = new Map();
  const visitor = { id: 'a', state: { x: 0, y: 1, z: 0, mode: 'idle' }, round: startRound(0) };
  visitors.set(visitor.id, visitor);
  const bots = [5, 2, 1].map((x, index) => ({
    id: 'bot-' + index, persona: 'devoted', behavior: 'idle_pause', mat: null,
    runner: { state: { ...visitor.state, x, mode: index === 2 ? 'sit' : 'idle' } },
    lastPunchAt: -Infinity, lastHitAt: -Infinity,
  }));
  return { visitor, visitors, bots, channel: createRoomEmotes(visitors, bots) };
}
test('only the closest eligible resident replies after a delay, no chained responses', () => {
  const { visitor, visitors, bots, channel } = fixture();
  visitors.set('b', { ...visitor, id: 'b' });
  channel.send('a', wave, 1000);
  for (const now of [1100, 1400, 1599]) assert.deepEqual(channel.tick(now), []);
  const replies = [];
  for (let now = 1600; now <= 7000; now += 100) replies.push(...channel.tick(now));
  assert.equal(replies.length, 1);
  assert.deepEqual(replies[0].event, { t: 'emote', id: 'bot-1', kind: 'thanks', bot: 'reply' });
  assert.equal(bots[0].lastEmoteAt, undefined);
  bots[0].behavior = 'duel';
  channel.send('a', wave, 8000);
  for (let now = 8000; now < 11000; now += 100) assert.deepEqual(channel.tick(now), []);
  assert.equal(channel.send('bot-1', wave, 20000), null);
});

test('a pending reply is discarded when the player leaves, walks away, or the bot starts practice', () => {
  for (const action of ['leave', 'walk', 'pray', 'restore']) {
    const { visitor, visitors, bots, channel } = fixture();
    channel.send('a', wave, 1000);
    if (action === 'leave') visitors.clear();
    if (action === 'walk') visitor.state.z = 13;
    if (action === 'pray') bots[1].runner.state.mode = 'pray';
    if (action === 'restore') channel.restore();
    for (let now = 1000; now <= 3000; now += 100) assert.deepEqual(channel.tick(now), []);
  }
});

test('autonomous greeting requires solitude, respects a minute after restoration, and ignores sitting', () => {
  const { visitor, visitors, channel } = fixture();
  visitors.set('b', { ...visitor, id: 'b' });
  channel.tick(1000);
  assert.deepEqual(channel.tick(4600), []);
  visitors.delete('b');
  visitor.state.mode = 'sit';
  assert.deepEqual(channel.tick(5600), []);
  visitor.state.mode = 'idle';
  assert.equal(channel.tick(6600)[0].event.bot, 'greeting');
  channel.restore();
  assert.deepEqual(channel.tick(66599), []);
  assert.equal(channel.tick(66600).length, 1);
});
