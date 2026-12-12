export const HP_START = 60;
export const HP_MAX = 120;
export const HP_MINUTE = 60_000;

// While connected, each recovery extends the deadline by one full minute.
// Resuming shifts both timestamps equally, preserving partial minutes.
export function startRound(now) {
  return { startedAt: now, expiresAt: now + HP_START * HP_MINUTE };
}

export function resumeRound(round, pausedAt, now) {
  if (pausedAt == null || pausedAt >= round.expiresAt) return round;
  const gap = Math.max(0, now - pausedAt);
  return { startedAt: round.startedAt + gap, expiresAt: round.expiresAt + gap };
}

export function isRound(round) {
  return Number.isSafeInteger(round?.startedAt) && Number.isSafeInteger(round?.expiresAt) &&
    round.expiresAt - round.startedAt >= HP_START * HP_MINUTE &&
    (round.expiresAt - round.startedAt) % HP_MINUTE === 0;
}

export function hpAt(round, now) {
  return Math.min(HP_MAX, Math.max(0, Math.ceil((round.expiresAt - now) / HP_MINUTE)));
}

export function recover(round, now) {
  const value = hpAt(round, now);
  if (!value || value === HP_MAX) return round;
  return { ...round, expiresAt: round.expiresAt + HP_MINUTE };
}

export function timeLabel(remaining) {
  const seconds = Math.max(0, Math.ceil(remaining / 1000));
  const digits = (n) => String(n).padStart(2, '0');
  return digits(Math.floor(seconds / 60)) + ':' + digits(seconds % 60);
}
