import { emoteById, EMOTE_NEAR } from './emotes.js';
import { portrait } from './emote-icons.js';

const intersects = (a, b) =>
  a.left < b.right + 4 && b.left < a.right + 4 && a.top < b.bottom + 6 && b.top < a.bottom + 6;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function fitBubble(x, y, w, h, width, height, reserved) {
  // Keep the pointer aimed at the sender when avoiding the central HP pendant.
  for (const rise of [0, h + 10]) {
    const top = Math.round(y - 30 - h - rise);
    if (top < 5 || top + h > height - 6) continue;
    for (const shift of [0, w * 0.5 + 24, -w * 0.5 - 24]) {
      const left = clamp(Math.round(x - w / 2 + shift), 6, width - w - 6);
      const rect = { left, top, right: left + w, bottom: top + h };
      if (reserved.some((other) => intersects(rect, other))) continue;
      return rect;
    }
  }
}

export function createBubbles(container) {
  const nodes = new Map();
  const small = matchMedia('(pointer: coarse), (max-width: 650px)');
  const hud = [...document.querySelectorAll(
    '#merit, .hp-caption, .hp-vessel, .topline nav, #action, .touch-actions, #meditation, .hall-panel',
  )];

  function clear() {
    for (const { el } of nodes.values()) el.remove();
    nodes.clear();
  }

  function update(anchors, width, height) {
    const candidates = anchors.filter((a) => a.speech &&
      a.x > 0 && a.x < width && a.y > 0 && a.y < height);
    candidates.sort((a, b) => Number(b.self) - Number(a.self) ||
      Number(Boolean(a.speech.bot)) - Number(Boolean(b.speech.bot)) ||
      a.speech.distance - b.speech.distance);
    const reserved = hud.map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height);
    const keep = new Set();
    for (const { key, speech, x, y, self } of candidates) {
      if (keep.size === (small.matches ? 3 : 5)) break;
      const { kind, bot, girl, quiet, distance } = speech;
      const item = emoteById(kind);
      let compact = quiet || Boolean(bot) || distance > EMOTE_NEAR;
      let w = 0, h = 0, rect;
      for (;;) {
        h = quiet ? 28 : compact ? 36 : small.matches ? 39 : 44;
        w = compact ? h + (bot ? 20 : 0) :
          (small.matches ? 53 : 61) + item.text.length * (small.matches ? 13 : 15);
        rect = fitBubble(x, y, w, h, width, height, reserved);
        if (rect || compact) break;
        compact = true;
      }
      if (!rect) continue;
      let entry = nodes.get(key);
      if (!entry) {
        const el = document.createElement('div');
        container.append(el);
        entry = { el };
        nodes.set(key, entry);
      }
      const { el } = entry;
      if (entry.speech !== speech || entry.compact !== compact || entry.w !== w) {
        entry.speech = speech;
        entry.compact = compact;
        entry.w = w;
        el.className = 'emote-bubble' + (compact ? ' compact' : '') + (quiet ? ' quiet' : '');
        el.dataset.kind = kind;
        el.dataset.sender = self ? 'self' : bot || 'visitor';
        el.innerHTML = portrait(kind, girl) + (bot ? '<b>AI</b>' : compact ? '' : '<span>' + item.text + '</span>');
        el.style.width = w + 'px';
        el.style.height = h + 'px';
      }
      // Individual transforms apply translation before the entrance scale.
      el.style.translate = rect.left + 'px ' + rect.top + 'px';
      el.style.setProperty('--tail', clamp(x - rect.left, 14, w - 14) + 'px');
      const remaining = speech.end - performance.now();
      el.style.opacity = String(clamp(remaining / 230, 0, 1));
      reserved.push(rect);
      keep.add(key);
    }
    for (const [key, entry] of nodes) {
      if (!keep.has(key)) {
        entry.el.remove();
        nodes.delete(key);
      }
    }
    // Prioritize speakers' labels. Avoid a stack of names if visitors share a spawn.
    anchors.sort((a, b) => Number(b.self) - Number(a.self) ||
      Number(keep.has(b.key)) - Number(keep.has(a.key)) || a.dist - b.dist);
    let count = 0;
    const limit = small.matches ? 5 : 12;
    for (const { x, y, label, halfWidth, alpha } of anchors) {
      const box = { left: x - halfWidth, right: x + halfWidth, top: y - 22, bottom: y };
      const hide = count >= limit || box.left < 0 || box.right > width || box.top < 0 ||
        y > height || reserved.some((rect) => intersects(box, rect));
      if (label.hidden !== hide) label.hidden = hide;
      if (hide) continue;
      label.style.opacity = alpha.toFixed(2);
      label.style.transform =
        'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) translate(-50%,-100%)';
      reserved.push(box);
      count++;
    }
  }
  return { clear, update };
}
