import { HALL_ORIGIN, WORLD_CUSHIONS, hallFloorHeight } from './art/hall-layout.js';
import { PRACTICES, createPractice } from './practice.js';

export function createTemple({ state, reserve, emit, announce }) {
  const practice = createPractice();
  let desired = null,
    aisle = null,
    revision = 0,
    queue = Promise.resolve();

  // A release queued while a network claim is in flight must reach the server after the claim.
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
    state.meditationStage = practice.meditation.state.stage;
    state.gesture = practice.meditation.state.gesture;
  }

  function stop() {
    if (!desired && !practice.state.kind && state.mat === null) return;
    revision++;
    reservation(false, []);
    desired = aisle = null;
    emit(practice.stop());
    Object.assign(state, {
      mode: 'idle',
      phase: 0,
      breath: 0,
      cycles: 0,
      mat: null,
      meditationStage: null,
      gesture: 0,
    });
  }

  async function select(kind) {
    if (!Object.hasOwn(PRACTICES, kind) || state.area !== 'hall') return;
    if (!practice.state.kind && !['idle', 'walk', 'sprint'].includes(state.mode)) return;
    if (desired === kind || practice.state.kind === kind) return;
    emit(practice.stop());
    desired = kind;
    state.mode = 'idle';
    const request = ++revision;
    if (state.mat === null) {
      const order = WORLD_CUSHIONS.slice().sort(
        (a, b) =>
          Math.hypot(a.x - state.x, a.z - state.z) - Math.hypot(b.x - state.x, b.z - state.z),
      );
      const id = await reservation(
        true,
        order.map((m) => m.id),
      );
      if (request !== revision) return;
      if (id === null || !WORLD_CUSHIONS[id]) {
        desired = null;
        announce('방석을 잡지 못했어요. 잠시 뒤 다시 골라 주세요.');
        return;
      }
      state.mat = id;
      // Clear the entrance posts or the offering table before crossing the cushion rows.
      const clearZ = Math.min(HALL_ORIGIN.z + 4.5, Math.max(HALL_ORIGIN.z - 3.3, state.z));
      if (clearZ !== state.z) aisle = { x: state.x, z: clearZ };
    }
  }

  function step(dt) {
    if (desired && state.mat !== null) {
      const mat = WORLD_CUSHIONS[state.mat];
      const target = aisle || mat;
      const dx = target.x - state.x,
        dz = target.z - state.z;
      const distance = Math.hypot(dx, dz);
      const stride = Math.min(distance, dt * 2.5);
      if (distance > 0) {
        state.x += (dx / distance) * stride;
        state.z += (dz / distance) * stride;
        state.yaw = Math.atan2(-dx, -dz);
        state.mode = 'walk';
        state.y = hallFloorHeight(state.x, state.z);
      }
      if (stride < distance) return [];
      if (aisle) {
        aisle = null;
        return [];
      }
      state.yaw = Math.PI;
      const events = practice.start(desired);
      desired = null;
      settle();
      return events;
    }
    if (practice.state.kind) {
      const events = practice.step(dt);
      settle();
      return events;
    }
    return [];
  }

  function act() {
    if (practice.state.kind) {
      emit(practice.act());
      settle();
    }
  }
  return {
    state,
    practice,
    stop,
    select,
    act,
    step,
    get active() {
      return Boolean(desired || practice.state.kind);
    },
    get desired() {
      return desired;
    },
  };
}
