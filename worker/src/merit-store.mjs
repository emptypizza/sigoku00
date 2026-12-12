import { isMerit, MERIT_PROTOCOL, MERIT_START, meritChange } from '../../src/merit.js';
import { startRound, isRound, recover, resumeRound } from '../../src/time-attack.js';

const ROUND_KEY = 'time-attack:v1';

// Only the fixed protocol name is echoed. Never put a returning player's key in
// the URL, a public peer record, a room name, or a WebSocket attachment.
export function parseMeritKey(header) {
  const protocols = (header || '').split(',').map((p) => p.trim());
  if (!protocols.includes(MERIT_PROTOCOL)) return null;
  const key = protocols.find((p) => /^key\.[a-f0-9]{64}$/.test(p));
  if (!key) throw new Error('Invalid merit key');
  return key.slice(4);
}

export function readMerit(kv) {
  const current = kv.get('balance');
  return isMerit(current) ? current : MERIT_START;
}

// The SQLite-backed Durable Object's synchronous KV API keeps this read and
// update in one turn. Only a room can call this with a validated game action.
export function applyMerit(kv, reason) {
  if (!['strike', 'patience', 'breath'].includes(reason)) throw new Error('Invalid merit action');
  const change = meritChange(readMerit(kv), reason);
  if (change.delta) kv.put('balance', change.value);
  return change;
}

// One clock for all sockets sharing a browser profile. A normal close pauses
// the last session immediately. If the room disappeared without a close event,
// recover from the last server checkpoint instead of charging hours offline.
// Clients send a pulse every 25s. Allow for throttled background tabs, but
// don't let a half-open transport bill a sleeping device until TCP times out.
export const LOST_SESSION_MS = 100_000;

export function openProfile(kv, id, now, retry = false) {
  let data = kv.get(ROUND_KEY);
  if (!isRound(data?.round)) data = { round: startRound(now), sessions: {}, pausedAt: null };
  const active = Object.entries(data.sessions);
  if (active.length) {
    for (const [key, seen] of active) {
      if (now - seen > LOST_SESSION_MS) delete data.sessions[key];
    }
    if (!Object.keys(data.sessions).length) {
      // A stale socket can outlive another tab whose close we did receive.
      // Its old heartbeat must never roll back the time that tab played.
      data.pausedAt = Math.max(data.lastExit ?? 0, ...active.map(([, seen]) => seen));
    }
  }
  data.round = resumeRound(data.round, data.pausedAt, now);
  data.pausedAt = null;
  if (now >= data.round.expiresAt && retry) {
    data.round = startRound(now);
    data.sessions = {};
    delete data.lastExit;
  }
  if (now < data.round.expiresAt) data.sessions[id] = now;
  kv.put(ROUND_KEY, data);
  return { merit: readMerit(kv), round: data.round };
}

export function closeProfile(kv, id, now) {
  const data = kv.get(ROUND_KEY);
  if (!data?.sessions || !Object.hasOwn(data.sessions, id)) return;
  const seen = data.sessions[id];
  const exit = now - seen > LOST_SESSION_MS ? seen : now;
  delete data.sessions[id];
  data.lastExit = Math.max(exit, data.lastExit ?? 0);
  if (!Object.keys(data.sessions).length) data.pausedAt = data.lastExit;
  kv.put(ROUND_KEY, data);
}

function activeProfile(kv, id, now) {
  const data = kv.get(ROUND_KEY);
  if (!data?.sessions || !Object.hasOwn(data.sessions, id)) return null;
  if (now - data.sessions[id] <= LOST_SESSION_MS) return data;
  closeProfile(kv, id, now);
  return null;
}

export function checkpoint(kv, id, now) {
  const data = activeProfile(kv, id, now);
  if (!data) return null;
  data.sessions[id] = now;
  kv.put(ROUND_KEY, data);
  return { merit: readMerit(kv), round: data.round };
}

// The room supplies both the authenticated connection and acceptance time.
// One synchronous ledger turn applies both rewards, including at a merit cap.
export function recordAction(kv, reason, id, acceptedAt) {
  const data = activeProfile(kv, id, acceptedAt);
  if (!data) return null;
  const { round } = data;
  if (acceptedAt < round.startedAt || acceptedAt >= round.expiresAt) return null;
  const change = applyMerit(kv, reason);
  data.round = recover(round, acceptedAt);
  data.sessions[id] = Math.max(data.sessions[id], acceptedAt);
  kv.put(ROUND_KEY, data);
  return { change, round: data.round, healed: data.round !== round };
}
