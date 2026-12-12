import { isMerit, MERIT_START, MERIT_PROTOCOL } from './merit.js?v=1.5.1';
import { isRound } from './time-attack.js';

const prefix = 'sigoku00.merit.v1.';

// The browser keeps an opaque lookup key. The online balance only lives on the server.
// Separate endpoints so a ?ws= override can never receive the production key.
export function createMeritSave(endpoint, browser = window) {
  let storage;
  let scope = 'memory';
  for (const name of ['localStorage', 'sessionStorage']) {
    try {
      const candidate = browser[name];
      candidate.setItem(prefix + 'probe', '1');
      candidate.removeItem(prefix + 'probe');
      storage = candidate;
      scope = name;
      break;
    } catch {
      // Storage may be blocked. Keep playing with a page-local key in that case.
    }
  }

  function read(key) {
    try { return storage?.getItem(prefix + key); } catch { return null; }
  }

  function write(key, value) {
    try { storage?.setItem(prefix + key, value); } catch { /* storage became unavailable */ }
  }

  const protocols = [];
  if (endpoint) {
    const slot = 'key.' + endpoint;
    let key = read(slot);
    if (!/^[a-f0-9]{64}$/.test(key)) {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      key = Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('');
      write(slot, key);
    }
    protocols.push(MERIT_PROTOCOL, 'key.' + key);
  }

  return {
    protocols,
    scope,
    readLocal(mode) {
      const value = Number(read(mode));
      return isMerit(value) ? value : MERIT_START;
    },
    writeLocal(mode, value) {
      if ((mode === 'solo' || mode === 'p2p') && isMerit(value)) write(mode, String(value));
    },
    readRound(mode) {
      if (mode !== 'solo' && mode !== 'p2p') return null;
      try {
        const round = JSON.parse(read('time-attack.' + mode));
        return isRound(round) ? round : null;
      } catch { return null; }
    },
    writeRound(mode, round) {
      if ((mode === 'solo' || mode === 'p2p') && isRound(round))
        write('time-attack.' + mode, JSON.stringify(round));
    },
  };
}
