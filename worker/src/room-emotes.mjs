import {
  EMOTE_MS, EMOTE_NEAR, EMOTE_RANGE, canEmote, emoteById, emoteDistance,
} from '../../src/emotes.js';

const greetings = {
  devoted: 'thanks', mountaineer: 'wave', martial: 'wave', pilgrim: 'wow', contemplative: 'laugh',
};

function response(persona, kind) {
  if (kind === 'sorry') return 'shy';
  if (kind === 'cry') return 'sorry';
  if (persona === 'martial' && (kind === 'laugh' || kind === 'pout')) return 'pout';
  if (kind === 'laugh') return 'laugh';
  if (kind === 'thanks') return persona === 'devoted' ? 'thanks' : 'shy';
  return greetings[persona];
}

function available(bot, now) {
  return canEmote(bot.runner.state) && bot.mat === null &&
    !['duel', 'react_look'].includes(bot.behavior) &&
    !(bot.behavior === 'kata_punch' && bot.kataLeft > 0) &&
    now - bot.lastHitAt >= 900 && now - bot.lastPunchAt >= 600 &&
    now - (bot.lastEmoteAt ?? -Infinity) >= 15000;
}

// Ephemeral room events never enter a pose, a welcome snapshot or the merit ledger.
export function createRoomEmotes(visitors, bots) {
  const pending = new Map();
  let nextGreeting = 0;

  function audience(state, now) {
    const ids = new Set();
    for (const visitor of visitors.values()) {
      if (now < visitor.round.expiresAt && emoteDistance(state, visitor.state) <= EMOTE_RANGE)
        ids.add(visitor.id);
    }
    return ids;
  }

  function send(id, msg, now = Date.now()) {
    const visitor = visitors.get(id);
    if (!visitor || now >= visitor.round.expiresAt || !canEmote(visitor.state) ||
        now - (visitor.lastEmoteAt ?? -Infinity) < EMOTE_MS ||
        msg?.t !== 'emote' || !emoteById(msg.kind) || Object.keys(msg).length !== 2) return null;

    visitor.lastEmoteAt = now;
    let closest = null;
    let best = EMOTE_NEAR;
    for (const bot of bots) {
      if (!available(bot, now) || pending.has(bot)) continue;
      const distance = emoteDistance(visitor.state, bot.runner.state);
      if (distance <= best) {
        best = distance;
        closest = bot;
      }
    }
    if (closest) {
      const due = now + 600 + Math.random() * 750;
      closest.lookAtVisitor = { id, until: due + 1500 };
      pending.set(closest, { id, kind: response(closest.persona, msg.kind), due });
    }
    // Echoing the accepted event keeps the sender and observers on the same path.
    return { visitor, ids: audience(visitor.state, now), event: { t: 'emote', id, kind: msg.kind } };
  }

  function tick(now) {
    const deliveries = [];
    for (const [bot, reply] of pending) {
      if (now < reply.due) continue;
      pending.delete(bot);
      const visitor = visitors.get(reply.id);
      if (!visitor || now >= visitor.round.expiresAt || now - reply.due > 500 ||
          !available(bot, now) || emoteDistance(visitor.state, bot.runner.state) > EMOTE_NEAR) {
        bot.lookAtVisitor = null;
        continue;
      }
      bot.lastEmoteAt = now;
      deliveries.push({
        ids: audience(bot.runner.state, now),
        event: { t: 'emote', id: bot.id, kind: reply.kind, bot: 'reply' },
      });
    }
    // At most one spontaneous greeting per room per minute. Never address a crowd.
    if (!nextGreeting) nextGreeting = now + 3500;
    if (now < nextGreeting || !visitors.size || deliveries.length || pending.size) return deliveries;
    nextGreeting = now + 1000;
    let nearest = null;
    let best = EMOTE_RANGE;
    for (const bot of bots) {
      if (!available(bot, now)) continue;
      const ids = audience(bot.runner.state, now);
      if (ids.size !== 1) continue;
      const human = visitors.get(ids.values().next().value);
      if (!canEmote(human.state) || now - (human.lastEmoteAt ?? -Infinity) < EMOTE_MS ||
          audience(human.state, now).size !== 1) continue;
      const distance = emoteDistance(bot.runner.state, human.state);
      if (distance <= best) {
        best = distance;
        nearest = { bot, ids };
      }
    }
    if (nearest) {
      const { bot, ids } = nearest;
      bot.lookAtVisitor = { id: ids.values().next().value, until: now + 1500 };
      bot.lastEmoteAt = now;
      bot.lastGreetingAt = now;
      nextGreeting = now + 60000;
      deliveries.push({
        ids, event: { t: 'emote', id: bot.id, kind: greetings[bot.persona], bot: 'greeting' },
      });
    }
    return deliveries;
  }

  function restore() {
    pending.clear();
    nextGreeting = 0;
    for (const bot of bots) {
      if (bot.lastGreetingAt) nextGreeting = Math.max(nextGreeting, bot.lastGreetingAt + 60000);
    }
  }
  return { send, tick, restore };
}
