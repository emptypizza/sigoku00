import { isMerit, MERIT_PROTOCOL, MERIT_START, meritChange } from '../../src/merit.js';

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
