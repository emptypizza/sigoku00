import { fieldSeat } from './course.js';

export const MAX_ROOM_VISITORS = 24;
export const PRACTICES = new Set(['bow', 'pray', 'chant', 'meditate']);
export const ALLOWED_MODES = new Set([
  'idle',
  'walk',
  'sprint',
  'jump',
  'fall',
  'hang',
  'climb',
  'sit',
]);
const ALLOWED_AREAS = new Set(['island', 'courtyard', 'hall']);
const NUMERIC_STATE_KEYS = ['x', 'y', 'z', 'yaw', 'phase', 'breath', 'cycles', 'stage'];

export function validateMoveState(raw, currentMat, currentSeat) {
  if (!raw || typeof raw !== 'object') return { ok: false };
  const area = raw.area === undefined ? 'island' : raw.area;
  if (!ALLOWED_AREAS.has(area)) return { ok: false };
  if (!(ALLOWED_MODES.has(raw.mode) || (area === 'hall' && PRACTICES.has(raw.mode))))
    return { ok: false };
  if (!NUMERIC_STATE_KEYS.every((k) => Number.isFinite(raw[k]) && Math.abs(raw[k]) < 10000))
    return { ok: false };
  if (typeof raw.surfaceId !== 'string' || raw.surfaceId.length > 30) return { ok: false };

  // An in-flight sitting sample may arrive just after an explicit release.
  if (raw.mode === 'sit' && (currentSeat === null || raw.seat !== currentSeat))
    return { ok: true, ignore: true };
  if (raw.mode === 'sit') {
    const pad = fieldSeat(currentSeat);
    if (pad) {
      if (area !== pad.area || raw.surfaceId !== pad.surfaceId ||
          Math.hypot(raw.x - pad.x, raw.y - pad.y, raw.z - pad.z) > 0.12)
        return { ok: false };
    } else if (area !== 'island' || (currentSeat !== 0 && currentSeat !== 1)) return { ok: false };
  }
  if (PRACTICES.has(raw.mode) && (currentMat === null || raw.mat !== currentMat))
    return { ok: true, ignore: true };

  const seatedMeditation = raw.mode === 'meditate' || raw.mode === 'sit';
  const gesture = raw.gesture === undefined ? 0 : raw.gesture;
  if (seatedMeditation && (!Number.isInteger(gesture) || gesture < 0 || gesture > 4))
    return { ok: false };

  return {
    ok: true,
    ignore: false,
    state: {
      area,
      mat: area === 'hall' && raw.mat === currentMat ? currentMat : null,
      x: raw.x,
      y: raw.y,
      z: raw.z,
      yaw: raw.yaw,
      mode: raw.mode,
      phase: raw.phase,
      breath: raw.breath,
      cycles: raw.cycles,
      stage: raw.stage,
      surfaceId: raw.surfaceId,
      seat: raw.mode === 'sit' ? currentSeat : null,
      ...(seatedMeditation ? { gesture } : {}),
    },
  };
}
