import {
  EMOTES, EMOTE_MS, EMOTE_RANGE, QUIET_MS, emoteById, canEmote, emoteDistance, inPractice,
} from './emotes.js';
import { emoteGlyph, portrait } from './emote-icons.js';

const settingsKey = 'windknot.emotes.v1';
const modes = ['people', 'replies', 'all'];

function readOptions() {
  try {
    const prefs = JSON.parse(localStorage.getItem(settingsKey));
    if (prefs && typeof prefs.enabled === 'boolean' && modes.includes(prefs.mode)) return prefs;
  } catch {}
  return { enabled: true, mode: 'all' };
}

export function createEmoteUI({
  player, local, peers, appearance, canvas, sheet, selfId, canPlay, solo, send,
}) {
  const el = (id) => document.getElementById(id);
  const layer = el('emote-layer');
  const grid = el('emote-grid');
  const triggers = [...document.querySelectorAll('.emote-trigger')];
  const options = readOptions();
  const muted = new Set();
  const active = new Map();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let next = 0, selected = 0, lastDisabled, lastRemaining, announced;
  if (solo) el('emote-reach').textContent = '혼자 수련 중에는 나에게만 보여요';

  function close(refocus = true) {
    if (layer.hidden) return;
    layer.hidden = true;
    for (const b of triggers) b.setAttribute('aria-expanded', 'false');
    if (refocus) canvas.focus({ preventScroll: true });
  }
  function focus(index) {
    selected = index;
    for (const b of grid.children) b.tabIndex = -1;
    const b = grid.children[index];
    b.tabIndex = 0;
    b.focus({ preventScroll: true });
  }
  function canSend(now) {
    return options.enabled && canPlay() && !sheet.open && canEmote(player) &&
      !local.punch && !local.hit && now >= next;
  }
  function toggle() {
    if (!layer.hidden) return close();
    if (!canSend(performance.now())) return;
    layer.hidden = false;
    for (const b of triggers) b.setAttribute('aria-expanded', 'true');
    focus(selected);
  }
  function choose(index) {
    close();
    const now = performance.now();
    if (!canSend(now)) return;
    selected = index;
    const kind = EMOTES[index].id;
    if (solo) receive({ id: selfId(), kind });
    else if (!send(kind)) return;
    next = Math.max(next, now + EMOTE_MS);
    updateTriggers(now);
  }
  for (const trigger of triggers) {
    trigger.querySelector('.emote-glyph').innerHTML = emoteGlyph;
    trigger.onclick = toggle;
  }
  EMOTES.forEach(({ id, label, text }, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.emote = id;
    b.setAttribute('aria-label', label + ' · ' + text);
    b.innerHTML = portrait(id, appearance === 'girl') + '<span>' + label + '</span>';
    b.onclick = () => choose(i);
    b.onfocus = () => { selected = i; };
    grid.append(b);
  });
  el('emote-close').onclick = () => close();
  layer.onclick = (event) => { if (event.target === layer) close(); };
  window.addEventListener('blur', () => close(false));

  function key(code, event) {
    if (code === 'KeyC') {
      if (!event.repeat) toggle();
      return true;
    }
    if (layer.hidden) return false;
    if (code === 'Escape') close();
    else if (code === 'ArrowLeft') focus((selected + 7) % 8);
    else if (code === 'ArrowRight') focus((selected + 1) % 8);
    else if (code === 'ArrowUp' || code === 'ArrowDown') focus((selected + 4) % 8);
    else if (code === 'Tab') {
      if (grid.contains(document.activeElement)) el('emote-close').focus();
      else focus(selected);
    } else if (code === 'Enter' || code === 'Space') {
      if (!event.repeat) {
        if (document.activeElement === el('emote-close')) close();
        else choose(selected);
      }
    } else if (code === 'KeyM') {
      close();
      return false;
    } else if (!['KeyE', 'KeyJ', 'KeyF'].includes(code)) return false;
    return true;
  }

  // Keep transient speech off the authoritative pose and out of the character's name.
  function remove(rig) {
    if (announced === rig) {
      el('emote-status').textContent = '';
      announced = null;
    }
    rig.speech = rig.emote = null;
    active.delete(rig);
  }
  function clear() {
    close(false);
    for (const rig of active.keys()) remove(rig);
    el('emote-status').textContent = '';
  }
  function reset() {
    clear();
    muted.clear();
    next = 0;
    renderVisitors();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  function receive({ id, kind, bot }) {
    const item = emoteById(kind);
    if (!item || document.hidden || sheet.open || !options.enabled || muted.has(id)) return;
    const self = id === selfId();
    const peer = self ? null : peers.get(id);
    const rig = self ? local : peer?.rig;
    if (!rig || Boolean(bot) !== Boolean(peer?.target.bot)) return;
    if (bot && (options.mode === 'people' || (bot === 'greeting' && options.mode !== 'all'))) return;
    const distance = self ? 0 : emoteDistance(peer.target, player);
    if (distance > EMOTE_RANGE) return;
    const quiet = inPractice(player);
    if (self && quiet) return;
    const start = performance.now();
    if (self) next = start + EMOTE_MS;
    const entry = {
      kind, bot, quiet, distance, peer, start, girl: (self ? appearance : peer.target.appearance) === 'girl',
      end: start + (quiet ? QUIET_MS : EMOTE_MS),
    };
    active.set(rig, entry);
    rig.speech = entry;
    rig.emote = !quiet && !reduced.matches ? { kind, start: start / 1000 } : null;
    if (!quiet) {
      announced = rig;
      el('emote-status').textContent = (self ? '나' : peer.name) + ' · ' +
        (bot ? 'AI · ' + item.label : item.text);
    }
  }

  function updateTriggers(now) {
    const disabled = !canSend(now);
    const remaining = Math.max(0, Math.ceil((next - now) / 50));
    if (lastDisabled !== disabled || remaining !== lastRemaining) {
      for (const b of triggers) {
        b.disabled = disabled;
        b.style.setProperty('--wait', (remaining * 50 / EMOTE_MS * 360) + 'deg');
        b.classList.toggle('cooling', remaining > 0);
      }
      lastDisabled = disabled;
      lastRemaining = remaining;
    }
    if (disabled) close();
  }
  function tick(now) {
    updateTriggers(now);
    for (const [rig, entry] of active) {
      const target = entry.peer?.target;
      if (target) entry.distance = emoteDistance(player, target);
      if (now >= entry.end || entry.distance > EMOTE_RANGE || sheet.open ||
          (target && !peers.has(target.id)) || (!target && inPractice(player))) {
        remove(rig);
        continue;
      }
      if (!entry.quiet && inPractice(player)) {
        entry.quiet = true;
        entry.end = entry.start + QUIET_MS;
        if (announced === rig) el('emote-status').textContent = '';
      }
      if (entry.quiet || reduced.matches) rig.emote = null;
    }
  }

  function renderVisitors() {
    const ul = el('emote-people');
    if (!ul) return;
    ul.replaceChildren();
    for (const [id, peer] of peers) {
      if (peer.target.bot) continue;
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = muted.has(id);
      checkbox.onchange = () => {
        if (checkbox.checked) {
          muted.add(id);
          remove(peer.rig);
        } else muted.delete(id);
      };
      label.append(checkbox, peer.name);
      ul.append(label);
    }
    if (!ul.childElementCount) ul.textContent = '현재 함께하는 방문자가 없습니다.';
  }
  function rosterChanged() {
    for (const id of muted) if (!peers.has(id)) muted.delete(id);
    if (sheet.open) renderVisitors();
  }
  function settings(root) {
    root.innerHTML = `
      <label class="emote-switch"><strong>마음 전하기</strong>
        <input id="emote-enabled" type="checkbox" aria-label="이모션 사용"> 이모션 사용</label>
      <small>표현 버튼이나 C 키로 12m 안에 마음을 전하세요. 수행 중에는 그림만 보여요.</small>
      <label>동자승 반응
        <select id="emote-bots">
          <option value="people">사람끼리만</option>
          <option value="replies">동자승 응답</option>
          <option value="all">동자승 자율 표현</option>
        </select>
      </label>
      <details><summary>이번 접속에서 표현 숨기기</summary><div id="emote-people"></div></details>`;
    const enabled = el('emote-enabled'), mode = el('emote-bots');
    enabled.checked = options.enabled;
    mode.value = options.mode;
    mode.disabled = !options.enabled;
    enabled.onchange = mode.onchange = () => {
      options.enabled = enabled.checked;
      options.mode = mode.value;
      mode.disabled = !options.enabled;
      try { localStorage.setItem(settingsKey, JSON.stringify(options)); } catch {}
      clear();
    };
    renderVisitors();
  }

  return { key, receive, clear, reset, settings, rosterChanged, tick,
    get open() { return !layer.hidden; } };
}
