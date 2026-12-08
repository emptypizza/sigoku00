import { HALL_CUSHIONS, COURTYARD_SPAWN } from '../../src/art/hall-layout.js';
import { uniqueNoviceName, isValidNoviceName, noviceNameFromId } from '../../src/names.js';
import { MAX_ROOM_VISITORS, validateMoveState } from '../../src/sanctuary-protocol.js';

export { MAX_ROOM_VISITORS, validateMoveState };

function toPeer(visitor) {
  return {
    id: visitor.id,
    name: visitor.name,
    appearance: visitor.appearance,
    ...visitor.state,
  };
}

function defaultState() {
  return {
    area: 'courtyard',
    mat: null,
    ...COURTYARD_SPAWN,
    yaw: Math.PI,
    mode: 'idle',
    phase: 0,
    breath: 0,
    cycles: 0,
    stage: 0,
    seat: null,
    surfaceId: 'courtyard',
  };
}

export function createRoomCore({ roomName = 'sanctuary-1', maxVisitors = MAX_ROOM_VISITORS } = {}) {
  const visitors = new Map();

  function hydrate(records) {
    visitors.clear();
    for (const rec of records || []) {
      if (!rec || typeof rec.id !== 'string' || !rec.state) continue;
      visitors.set(rec.id, {
        id: rec.id,
        name: isValidNoviceName(rec.name) ? rec.name : noviceNameFromId(rec.id),
        appearance: rec.appearance === 'girl' ? 'girl' : 'boy',
        mat: Number.isInteger(rec.mat) ? rec.mat : null,
        seat: Number.isInteger(rec.seat) ? rec.seat : null,
        state: rec.state,
      });
    }
  }

  function canJoin(forceRoom = false) {
    return forceRoom || visitors.size < maxVisitors;
  }

  function join({ id, appearance, name }) {
    const usedNames = new Set();
    for (const peer of visitors.values()) usedNames.add(peer.name);
    const visitor = {
      id,
      name: uniqueNoviceName(name, usedNames, id),
      appearance: appearance === 'girl' ? 'girl' : 'boy',
      mat: null,
      seat: null,
      state: defaultState(),
    };
    visitors.set(id, visitor);
    return { visitor, peer: toPeer(visitor), room: roomName };
  }

  function leave(id) {
    return visitors.delete(id);
  }

  function claimMat(id, claim, order) {
    const v = visitors.get(id);
    if (!v) return { mat: null };
    if (!claim) {
      v.mat = null;
      return { mat: null, visitor: v };
    }
    if (v.mat === null && Array.isArray(order)) {
      const used = new Set();
      for (const peer of visitors.values()) {
        if (peer.mat !== null) used.add(peer.mat);
      }
      v.mat =
        order.find(
          (i) => Number.isInteger(i) && i >= 0 && i < HALL_CUSHIONS.length && !used.has(i),
        ) ?? null;
    }
    return { mat: v.mat, visitor: v };
  }

  function claimSeat(id, claim, preferred) {
    const v = visitors.get(id);
    if (!v) return { seat: null };
    if (!claim) {
      v.seat = null;
      return { seat: null, visitor: v };
    }
    if (v.seat === null) {
      const used = new Set();
      for (const peer of visitors.values()) {
        if (peer.seat !== null) used.add(peer.seat);
      }
      const pref = preferred === 1 ? 1 : 0;
      v.seat = [pref, 1 - pref].find((index) => !used.has(index)) ?? null;
    }
    return { seat: v.seat, visitor: v };
  }

  function move(id, rawState) {
    const v = visitors.get(id);
    if (!v) return { ok: false };
    const result = validateMoveState(rawState, v.mat, v.seat);
    if (!result.ok) return { ok: false };
    if (result.ignore) return { ok: true, ignore: true };
    v.state = result.state;
    return { ok: true, ignore: false, visitor: v, peer: toPeer(v) };
  }

  function snapshot(excludeId = null) {
    const list = [];
    for (const v of visitors.values()) {
      if (v.id !== excludeId) list.push(toPeer(v));
    }
    return list;
  }

  return {
    get size() {
      return visitors.size;
    },
    get roomName() {
      return roomName;
    },
    hydrate,
    canJoin,
    join,
    leave,
    claimMat,
    claimSeat,
    move,
    snapshot,
  };
}
