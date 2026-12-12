import { HP_MAX, HP_START, HP_MINUTE, startRound, resumeRound, isRound, hpAt, recover, timeLabel } from './time-attack.js';

export function createTimeAttackView({ save, onEnd, onRetry, onLow, requestTime }) {
  const el = (id) => document.getElementById(id);
  const root = el('hp'), meter = el('hp-meter'), counter = el('hp-value'), timer = el('hp-time');
  const status = el('hp-status'), delta = el('hp-delta');
  const over = el('game-over'), retry = el('hp-retry'), error = el('retry-error');
  let round = null, localMode = null, paused = true, offset = 0;
  let lastSeconds = -1, lastSave = 0, deltaTimer;
  const now = () => localMode ? Date.now() : Math.floor(performance.now() + offset);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function flash(amount) {
    root.dataset.change = amount > 0 ? 'heal' : 'loss';
    delta.textContent = (amount > 0 ? '+' : '−') + Math.abs(amount) + ' HP';
    if (!reduced.matches) {
      delta.getAnimations().forEach((a) => a.cancel());
      delta.animate([{ opacity: 0, transform: 'translateY(7px)' }, { opacity: 1, transform: 'none' }],
        { duration: 220, easing: 'ease-out' });
    }
    clearTimeout(deltaTimer);
    deltaTimer = setTimeout(() => {
      delta.textContent = '';
      delete root.dataset.change;
    }, 1700);
  }

  function paint(at, reset = false, healed = false) {
    const remaining = Math.max(0, round.expiresAt - at);
    const seconds = Math.ceil(remaining / 1000);
    if (!reset && !healed && seconds === lastSeconds) return;
    lastSeconds = seconds;
    const hp = hpAt(round, at);
    const previous = meter.value;
    const band = hp <= 12 ? 'critical' : hp <= 30 ? 'low' : 'normal';
    if (reset || hp !== previous) {
      root.hidden = false;
      root.dataset.band = band;
      root.style.setProperty('--hp-level', (100 * hp / HP_MAX) + '%');
      meter.value = hp;
      meter.setAttribute('aria-valuetext', hp + ' / ' + HP_MAX + (hp <= 12 ? ' · 위험' : hp <= 30 ? ' · 주의' : ''));
      counter.textContent = String(hp);
      if (!reset && hp > 0 && hp < previous && !healed) {
        flash(hp - previous);
        if ([30, 12, 5, 1].includes(hp)) {
          status.textContent = 'HP ' + hp + ' 남았습니다. 명상 한 호흡으로 1을 회복할 수 있습니다.';
          onLow();
        }
      }
    }
    if (healed) flash(1);
    timer.textContent = timeLabel(remaining);
    const journal = el('journal-hp');
    if (journal) journal.textContent = hp + ' / ' + HP_MAX + ' · ' + timer.textContent;
  }

  function begin(next) {
    round = next;
    paused = false;
    delete root.dataset.paused;
    clearTimeout(deltaTimer);
    delta.textContent = status.textContent = '';
    delete root.dataset.change;
    if (over.open) over.close();
    paint(now(), true);
  }

  // Project a server timestamp using a monotonic clock. Only the server can
  // end an online round or grant a recovery. Each sync also corrects sleep drift.
  function online({ round: next, serverNow, healed }, welcome = false) {
    if (!isRound(next) || !Number.isSafeInteger(serverNow)) return;
    localMode = null;
    offset = serverNow - performance.now();
    if (welcome || !round) begin(next);
    else {
      paused = false;
      round = next;
      paint(serverNow, false, healed);
    }
  }

  function saveLocal(at) {
    if (!localMode || !round) return;
    lastSave = at;
    save.writeRound(localMode, { ...round, pausedAt: at });
  }

  function startLocal(mode, restart = false) {
    localMode = mode;
    const at = Date.now();
    const stored = save.readRound(mode);
    const previous = stored ? resumeRound(stored, stored.pausedAt, at) : null;
    begin(!previous || (restart && at >= previous.expiresAt) ? startRound(at) : previous);
    saveLocal(at);
    if (at >= round.expiresAt) onEnd();
  }

  function healLocal() {
    if (!localMode || paused) return false;
    const at = Date.now();
    if (at >= round.expiresAt) return false;
    const next = recover(round, at);
    const healed = next !== round;
    round = next;
    saveLocal(at);
    paint(at, false, healed);
    return true;
  }

  function pause() {
    if (!paused) saveLocal(Date.now());
    paused = true;
    root.dataset.paused = '';
  }

  function update() {
    if (!round || paused) return;
    const at = now();
    if (localMode && at - lastSave >= 5000) saveLocal(at);
    paint(at);
    if (at >= round.expiresAt) {
      if (localMode) onEnd();
      else {
        paused = true;
        requestTime();
      }
    }
  }

  function gameOver(merit) {
    pause();
    delete root.dataset.paused;
    paint(round.expiresAt, true);
    const duration = round.expiresAt - round.startedAt;
    el('over-time').textContent = timeLabel(duration);
    el('over-heals').textContent = '+' + (duration / HP_MINUTE - HP_START);
    el('over-merit').textContent = merit;
    retry.disabled = false;
    error.hidden = true;
    if (!over.open) over.showModal();
    retry.focus({ preventScroll: true });
  }

  over.addEventListener('cancel', (e) => e.preventDefault());
  retry.onclick = () => {
    if (retry.disabled) return;
    retry.disabled = true;
    error.hidden = true;
    onRetry();
  };
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && localMode && !over.open) startLocal(localMode);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !paused && !localMode) requestTime();
  });
  return {
    online, startLocal, healLocal, pause, update, gameOver,
    retryFailed() {
      retry.disabled = false;
      error.hidden = false;
      retry.focus();
    },
    get hp() { return root.hidden ? null : meter.value; },
    get time() { return timer.textContent; },
    get over() { return over.open; },
  };
}
