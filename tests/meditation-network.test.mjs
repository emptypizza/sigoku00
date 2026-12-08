import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRoomCore, MAX_ROOM_VISITORS } from '../worker/src/room-core.mjs';
import {
  isValidNoviceName,
  noviceNameFromId,
  pickNoviceName,
  sanitizeRoomId,
  uniqueNoviceName,
} from '../src/names.js';
import { validateMoveState } from '../src/sanctuary-protocol.js';

test('poetic novice names allow curated combinations only and deduplicate peers', () => {
  const randomName = pickNoviceName();
  assert.ok(isValidNoviceName(randomName));
  assert.ok(isValidNoviceName(noviceNameFromId('peer-123')));
  assert.equal(isValidNoviceName('임의 채팅 문장'), false);
  assert.equal(isValidNoviceName('hello world'), false);
  assert.equal(sanitizeRoomId('  My-Temple-1 '), 'my-temple-1');
  assert.equal(sanitizeRoomId('bad/room?'), null);

  const used = new Set(['고요한 구름']);
  const deduped = uniqueNoviceName('고요한 구름', used, 'seed-1');
  assert.notEqual(deduped, '고요한 구름');
  assert.ok(isValidNoviceName(deduped));
});

test('only a seated visitor’s hand gesture is shared while meditating', () => {
  const room = createRoomCore({ roomName: 'sanctuary-1' });
  const actor = room.join({ id: 'actor', appearance: 'boy', name: '고요한 구름' });
  const observer = room.join({ id: 'observer', appearance: 'girl', name: '고요한 구름' });

  assert.equal(actor.visitor.name, '고요한 구름');
  assert.notEqual(observer.visitor.name, '고요한 구름');
  assert.ok(isValidNoviceName(observer.visitor.name));
  assert.equal(room.snapshot('observer').length, 1);

  const state = {
    x: 1,
    y: 2,
    z: 3,
    yaw: 0,
    phase: 0.4,
    breath: 0.9,
    cycles: 2,
    stage: 0,
    area: 'hall',
    mode: 'meditate',
    mat: 1,
    surfaceId: 'hall',
    meditationStage: 'play',
    score: 8,
  };

  assert.equal(room.claimMat('actor', true, [1, 2]).mat, 1);
  assert.equal(room.claimMat('observer', true, [1, 2]).mat, 2);

  for (const gesture of [1, 2, 3, 4, 0]) {
    const res = room.move('actor', { ...state, gesture });
    assert.equal(res.ok, true);
    assert.equal(res.ignore, false);
    assert.equal(res.peer.gesture, gesture);
    assert.equal(res.peer.phase, state.phase);
    assert.equal(res.peer.breath, state.breath);
    assert.equal(res.peer.cycles, state.cycles);
    assert.equal(res.peer.meditationStage, undefined);
    assert.equal(res.peer.score, undefined);
  }

  for (const invalid of [-1, 5, 1.2, '1', null]) {
    assert.equal(room.move('actor', { ...state, gesture: invalid }).ok, false);
  }

  const fallback = room.move('actor', state);
  assert.equal(fallback.ok, true);
  assert.equal(fallback.peer.gesture, 0, 'older seated clients rest their hands in their lap');

  assert.equal(room.claimMat('actor', false).mat, null);
  assert.equal(room.claimSeat('actor', true, 0).seat, 0);
  const summit = room.move('actor', {
    ...state,
    area: 'island',
    mode: 'sit',
    mat: null,
    seat: 0,
    gesture: 3,
  });
  assert.equal(summit.ok, true);
  assert.equal(summit.peer.gesture, 3);

  assert.equal(room.claimSeat('actor', false).seat, null);
  const standing = room.move('actor', {
    ...state,
    area: 'island',
    mode: 'idle',
    mat: null,
    gesture: 3,
  });
  assert.equal(standing.ok, true);
  assert.ok(!Object.hasOwn(standing.peer, 'gesture'));

  // Releasing observer makes mat 2 available again for a new visitor.
  assert.equal(room.leave('observer'), true);
  room.join({ id: 'latecomer', appearance: 'girl', name: '다정한 이끼' });
  assert.equal(room.claimMat('latecomer', true, [2]).mat, 2);
});

test('room core caps auto-sharded sanctuary rooms at 24 visitors and validates hibernation hydration', () => {
  const room = createRoomCore({ roomName: 'sanctuary-1' });
  for (let i = 0; i < MAX_ROOM_VISITORS; i++) {
    assert.equal(room.canJoin(false), true);
    room.join({ id: 'v-' + i, appearance: i % 2 ? 'girl' : 'boy', name: '맑은 바람' });
  }
  assert.equal(room.canJoin(false), false);
  assert.equal(room.canJoin(true), true, 'explicit ?room= bypasses auto-shard cap');

  const rehydrated = createRoomCore({ roomName: 'sanctuary-1' });
  const restored = room.snapshot();
  rehydrated.hydrate(
    restored.map((peer) => ({
      id: peer.id,
      name: peer.name,
      appearance: peer.appearance,
      mat: peer.mat,
      seat: peer.seat,
      state: validateMoveState(peer, peer.mat, peer.seat).state,
    })),
  );
  assert.equal(rehydrated.size, MAX_ROOM_VISITORS);
});
