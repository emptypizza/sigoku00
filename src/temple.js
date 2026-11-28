import { HALL_CUSHIONS, HALL_LAYOUT } from './art/hall-layout.js';
import { createPractice } from './practice.js';

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

export function createTemple({ reserve, emit, announce }) {
  const practice = createPractice();
  const { spawn, bounds } = HALL_LAYOUT;
  const state = {
    ...spawn,
    area: 'hall',
    yaw: 0,
    mode: 'idle',
    mat: null,
    seat: null,
    stage: 0,
    phase: 0,
    breath: 0,
    cycles: 0,
    surfaceId: 'temple-floor',
    material: 'wood',
  };
  let desired = null,
    revision = 0,
    queue = Promise.resolve();
  // Serialize claims and releases so that leaving during a slow claim cannot strand a mat.
  function reservation(claim, order) {
    queue = queue.catch(() => null).then(() => reserve(claim, order));
    return queue;
  }
  function settle() {
    const p = practice.state;
    state.mode = p.kind || 'idle';
    state.phase = p.phase;
    state.breath = p.breath;
    state.cycles = p.count;
  }
  function footHeight() {
    const mat = HALL_CUSHIONS.find(
      (m) => Math.abs(m.x - state.x) < 0.67 && Math.abs(m.z - state.z) < 0.51,
    );
    if (!mat) return 0;
    const edge = Math.min(0.67 - Math.abs(mat.x - state.x), 0.51 - Math.abs(mat.z - state.z));
    return mat.y * Math.min(1, edge / 0.13);
  }
  function stop() {
    revision++;
    if (desired || state.mat !== null) reservation(false, []);
    desired = null;
    emit(practice.stop());
    Object.assign(state, {
      mode: 'idle',
      phase: 0,
      breath: 0,
      cycles: 0,
      mat: null,
      y: footHeight(),
    });
  }
  function reset() {
    stop();
    Object.assign(state, spawn, { yaw: 0 });
  }
  async function select(kind) {
    if (desired === kind || practice.state.kind === kind) return;
    emit(practice.stop());
    desired = kind;
    const request = ++revision;
    if (state.mat === null) {
      const order = HALL_CUSHIONS.slice().sort(
        (a, b) =>
          Math.hypot(a.x - state.x, a.z - state.z) - Math.hypot(b.x - state.x, b.z - state.z),
      );
      const id = await reservation(
        true,
        order.map((m) => m.id),
      );
      if (request !== revision) return;
      if (id === null || !HALL_CUSHIONS[id]) {
        desired = null;
        state.mode = 'idle';
        announce('방석을 잡지 못했어요. 잠시 뒤 다시 골라 주세요.');
        return;
      }
      state.mat = id;
    }
    state.mode = 'idle';
  }
  function move(x, z, dt, speed) {
    const nextX = clamp(state.x + x * dt * speed, bounds.minX, bounds.maxX);
    if (state.z < 3.48 || Math.abs(nextX) < 3.09) state.x = nextX;
    const front = Math.abs(state.x) < 3.09 ? bounds.maxZ : 3.48;
    const back = Math.abs(state.x) < 1.75 ? -5.55 : bounds.minZ;
    state.z = clamp(state.z + z * dt * speed, back, front);
    state.y = footHeight();
    state.yaw = Math.atan2(-x, -z);
    state.mode = 'walk';
  }
  function step(dt, controls) {
    if (desired && state.mat !== null) {
      const mat = HALL_CUSHIONS[state.mat];
      const x = mat.x - state.x,
        z = mat.z - state.z,
        d = Math.hypot(x, z);
      if (d > 2.5 * dt) move(x / d, z / d, dt, 2.5);
      else {
        Object.assign(state, { x: mat.x, y: mat.y, z: mat.z, yaw: 0 });
        const events = practice.start(desired);
        desired = null;
        settle();
        return events;
      }
    } else if (practice.state.kind) {
      const events = practice.step(dt);
      settle();
      return events;
    } else if (!desired) {
      const x = controls.x || 0,
        z = controls.z || 0,
        size = Math.hypot(x, z);
      if (size > 0.02) move(x / Math.max(1, size), z / Math.max(1, size), dt, 2.6);
      else state.mode = 'idle';
    }
    return [];
  }
  function act() {
    if (practice.state.kind) {
      emit(practice.act());
      settle();
    }
  }
  const atDoor = () =>
    Math.abs(state.x - HALL_LAYOUT.exit.x) < 1.7 && state.z >= HALL_LAYOUT.exit.z - 0.35;
  return {
    state,
    practice,
    reset,
    stop,
    select,
    act,
    step,
    atDoor,
    get desired() {
      return desired;
    },
  };
}
