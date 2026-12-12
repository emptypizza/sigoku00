// Shared by the room authority and by solo / direct peer play.
export const MERIT_START = 0;
export const MERIT_PROTOCOL = 'sigoku00-merit-v1';
export const MERIT_MIN = -1000;
export const MERIT_MAX = 1000;
const amounts = Object.freeze({ strike: -10, patience: 5, breath: 5 });

export function isMerit(value) {
  return Number.isInteger(value) && value >= MERIT_MIN && value <= MERIT_MAX;
}

export function formatMerit(value) {
  return value === 0 ? '0' : (value > 0 ? '+' : '−') + Math.abs(value);
}

export function meritChange(current, reason) {
  const value = Math.min(MERIT_MAX, Math.max(MERIT_MIN, current + amounts[reason]));
  return { value, delta: value - current, reason };
}
