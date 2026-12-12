import { fieldSeat, nearestCushion } from '../../src/course.js';
import { HALL_CUSHIONS, COURTYARD_SPAWN } from '../../src/art/hall-layout.js';
import { uniqueNoviceName, isValidNoviceName, noviceNameFromId } from '../../src/names.js';
import { MAX_ROOM_VISITORS, validateMoveState } from '../../src/sanctuary-protocol.js';
import { createBotManager } from '../../src/bots.js';
import { MERIT_START, isMerit, meritChange } from '../../src/merit.js';
import { LOST_SESSION_MS } from './merit-store.mjs';
import { startRound, isRound, recover } from '../../src/time-attack.js';
import { createRoomEmotes } from './room-emotes.mjs';

export { MAX_ROOM_VISITORS, validateMoveState };

function toPeer(visitor) {
  return {
    id: visitor.id,
    name: visitor.name,
    appearance: visitor.appearance,
    ...visitor.state,
    aura: Math.sign(visitor.merit),
  };
}

// Only the visitor's own socket receives their total. Never take a total or a
// delta from a pose. Keep the credit clock in the hibernation attachment too.
function credit(visitor, reason, acceptedAt) {
  // A persistent visitor may also be playing in another room. Apply the action
  // to the latest stored balance instead of overwriting it with this room's copy.
  if (visitor.ledgerId) return { visitor, reason, acceptedAt };
  const change = meritChange(visitor.merit, reason);
  visitor.merit = change.value;
  const previous = visitor.round;
  visitor.round = recover(previous, acceptedAt);
  return { visitor, change, healed: visitor.round !== previous };
}

function observeBreath(visitor, state, now) {
  const previous = visitor.state;
  const isSeated = state.mode === 'meditate' || state.mode === 'sit';
  if (!isSeated || !Number.isInteger(state.cycles) || state.cycles < 0) {
    visitor.breathSince = null;
    return;
  }
  const sameSeat = previous.mode === state.mode &&
    previous.mat === state.mat && previous.seat === state.seat;
  if (!sameSeat || visitor.breathSince == null || state.cycles < previous.cycles) {
    visitor.breathSince = now;
    return;
  }
  if (state.cycles === previous.cycles) return;
  // Allow network jitter around the 5.6s outdoor and 6s hall cycles.
  const elapsed = now - visitor.breathSince;
  visitor.breathSince = now;
  if (state.cycles === previous.cycles + 1 && elapsed >= 5000)
    return credit(visitor, 'breath', now);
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

export function createRoomCore({
  roomName = 'sanctuary-1',
  maxVisitors = MAX_ROOM_VISITORS,
  botCount = 5,
} = {}) {
  const visitors = new Map();
  const bots = createBotManager({ roomName, count: botCount });
  const emotes = createRoomEmotes(visitors, bots);

  function hydrate(records) {
    visitors.clear();
    const used = new Set();
    for (const rec of records || []) {
      if (!rec || typeof rec.id !== 'string' || !rec.state) continue;
      const name = isValidNoviceName(rec.name) ? rec.name : noviceNameFromId(rec.id);
      used.add(name);
      visitors.set(rec.id, {
        id: rec.id,
        name,
        appearance: rec.appearance === 'girl' ? 'girl' : 'boy',
        mat: Number.isInteger(rec.mat) ? rec.mat : null,
        seat: Number.isInteger(rec.seat) ? rec.seat : null,
        merit: isMerit(rec.merit) ? rec.merit : MERIT_START,
        round: isRound(rec.round) ? rec.round : startRound(Date.now()),
        ledgerId: rec.ledgerId ?? null,
        breathSince: rec.breathSince ?? null,
        lastPunchAt: rec.lastPunchAt,
        lastEmoteAt: rec.lastEmoteAt,
        lastTimeSync: rec.lastTimeSync ?? Date.now(),
        state: rec.state,
      });
    }
    bots.ensureUniqueNames(used);
  }

  function canJoin(forceRoom = false) {
    return forceRoom || visitors.size < maxVisitors;
  }

  function join({ id, appearance, name, ledgerId = null, merit = MERIT_START, round = startRound(Date.now()) }) {
    const usedNames = bots.usedNames();
    for (const peer of visitors.values()) usedNames.add(peer.name);
    const visitor = {
      id,
      name: uniqueNoviceName(name, usedNames, id),
      ledgerId,
      lastTimeSync: Date.now(),
      round,
      merit: isMerit(merit) ? merit : MERIT_START,
      breathSince: null,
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

  function claimMat(id, claim, order, now = Date.now()) {
    const v = visitors.get(id);
    if (!v || (claim && now >= v.round.expiresAt)) return { mat: null };
    if (!claim) {
      v.mat = null;
      v.breathSince = null;
      return { mat: null, visitor: v };
    }
    if (v.mat === null && Array.isArray(order)) {
      const humanUsed = new Set();
      for (const peer of visitors.values()) {
        if (peer.mat !== null) humanUsed.add(peer.mat);
      }
      const allUsed = new Set([...humanUsed, ...bots.usedMats()]);
      let choice =
        order.find(
          (i) => Number.isInteger(i) && i >= 0 && i < HALL_CUSHIONS.length && !allUsed.has(i),
        ) ?? null;
      if (choice === null) {
        choice = bots.yieldMat(order, humanUsed);
      }
      v.mat = choice;
    }
    return { mat: v.mat, visitor: v };
  }

  function claimSeat(id, claim, preferred, now = Date.now()) {
    const v = visitors.get(id);
    if (!v || (claim && now >= v.round.expiresAt)) return { seat: null };
    if (!claim) {
      v.seat = null;
      v.breathSince = null;
      return { seat: null, visitor: v };
    }
    if (v.seat === null) {
      const humanUsed = new Set();
      for (const peer of visitors.values()) {
        if (peer.seat !== null) humanUsed.add(peer.seat);
      }
      const allUsed = new Set([...humanUsed, ...bots.usedSeats()]);
      if (fieldSeat(preferred)) {
        if (!allUsed.has(preferred) && nearestCushion(v.state)?.id === preferred)
          v.seat = preferred;
      } else if (preferred === 0 || preferred === 1) {
        v.seat = [preferred, 1 - preferred].find((index) => !allUsed.has(index))
          ?? bots.yieldSeat(preferred, humanUsed);
      }
    }
    return { seat: v.seat, visitor: v };
  }

  function move(id, rawState, nowMs = Date.now()) {
    const v = visitors.get(id);
    if (!v || nowMs >= v.round.expiresAt) return { ok: false };
    const result = validateMoveState(rawState, v.mat, v.seat);
    if (!result.ok) return { ok: false };
    if (result.ignore) return { ok: true, ignore: true };
    const meritUpdate = observeBreath(v, result.state, nowMs);
    v.state = result.state;
    return { ok: true, ignore: false, visitor: v, peer: toPeer(v), meritUpdate };
  }

  function punch(id, raw, nowMs = Date.now()) {
    const v = visitors.get(id);
    if (!v || nowMs >= v.round.expiresAt || !raw || typeof raw !== 'object') return { ok: false };
    if (nowMs - (v.lastPunchAt || 0) < 220) return { ok: false };
    v.lastPunchAt = nowMs;

    const useRawPos =
      Number.isFinite(raw.x) &&
      Number.isFinite(raw.y) &&
      Number.isFinite(raw.z) &&
      Math.hypot(raw.x - v.state.x, raw.z - v.state.z) <= 4 &&
      Math.abs(raw.y - v.state.y) <= 2.5;
    const ax = useRawPos ? raw.x : v.state.x;
    const ay = useRawPos ? raw.y : v.state.y;
    const az = useRawPos ? raw.z : v.state.z;
    const ayaw = Number.isFinite(raw.yaw) && Math.abs(raw.yaw) < 1000 ? raw.yaw : v.state.yaw;
    const arm = raw.arm === -1 ? -1 : 1;

    let fx = -Math.sin(ayaw),
      fz = -Math.cos(ayaw);
    const flen = Math.hypot(fx, fz);
    if (flen > 1e-5) {
      fx /= flen;
      fz /= flen;
    } else {
      fx = 0;
      fz = -1;
    }

    let targetId = null;
    let dirX = fx;
    let dirZ = fz;
    let dirtyPeers = [];
    if (typeof raw.targetId === 'string' && raw.targetId !== id) {
      const humanTarget = visitors.get(raw.targetId);
      const botTarget = humanTarget ? null : bots.getBot(raw.targetId);
      const tState = humanTarget?.state || botTarget?.runner.state;
      if (tState && (!humanTarget || nowMs < humanTarget.round.expiresAt)) {
        const dx = tState.x - ax;
        const dz = tState.z - az;
        const dy = Math.abs(tState.y - ay);
        const dist = Math.hypot(dx, dz);
        if (dist <= 3.1 && dy <= 1.9) {
          targetId = raw.targetId;
          if (dist > 0.05) {
            dirX = dx / dist;
            dirZ = dz / dist;
          }
          if (botTarget) {
            const hitRes = bots.onHit(botTarget.id, { attackerId: id, dirX, dirZ, nowMs });
            if (hitRes.dirty && hitRes.peer) dirtyPeers = [hitRes.peer];
          }
        }
      }
    }

    const meritUpdates = [];
    if (targetId !== null) {
      meritUpdates.push(credit(v, 'strike', nowMs));
      const target = visitors.get(targetId);
      if (target) meritUpdates.push(credit(target, 'patience', nowMs));
    }
    return {
      ok: true,
      event: { t: 'punch', id, arm, targetId, dirX, dirZ },
      meritUpdates,
      dirtyPeers,
    };
  }

  function tickBots(nowMs = Date.now()) {
    const humanMats = new Set();
    const humanSeats = new Set();
    for (const peer of visitors.values()) {
      if (peer.mat !== null) humanMats.add(peer.mat);
      if (peer.seat !== null) humanSeats.add(peer.seat);
    }
    const tick = bots.tick(nowMs, visitors, humanMats, humanSeats);
    const meritUpdates = [];
    for (const punch of tick.punches) {
      const target = visitors.get(punch.targetId);
      if (target && nowMs < target.round.expiresAt) meritUpdates.push(credit(target, 'patience', nowMs));
    }
    return { ...tick, meritUpdates, emotes: emotes.tick(nowMs) };
  }

  function serializeBots() {
    return bots.serialize();
  }

  function hydrateBots(saved) {
    bots.hydrate(saved);
    emotes.restore();
    bots.ensureUniqueNames(new Set([...visitors.values()].map((v) => v.name)));
  }

  function snapshot(excludeId = null) {
    const list = [];
    for (const v of visitors.values()) {
      if (v.id !== excludeId) list.push(toPeer(v));
    }
    list.push(...bots.toPeers());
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
    visitor: (id) => visitors.get(id),
    expired: (now) => Array.from(visitors.values()).filter((v) =>
      now >= v.round.expiresAt || (v.ledgerId && now - v.lastTimeSync > LOST_SESSION_MS)),
    join,
    leave,
    claimMat,
    claimSeat,
    move,
    emote: emotes.send,
    punch,
    tickBots,
    serializeBots,
    hydrateBots,
    snapshot,
  };
}
