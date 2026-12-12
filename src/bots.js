import { createRunner, LANDMARKS } from './course.js';
import { createPractice } from './practice.js';
import { directions } from './meditation.js';
import { canEmote, emoteDistance, EMOTE_RANGE } from './emotes.js';
import { WORLD_CUSHIONS, HALL_ORIGIN, hallFloorHeight } from './art/hall-layout.js';
import { isValidNoviceName, noviceNameFromId, uniqueNoviceName } from './names.js';

const HARBOR_Z1 = 1;
const HARBOR_Z2 = -38;
const harborHeightAt = (z) =>
  1 + (2.35 - 1) * Math.max(0, Math.min(1, (z - HARBOR_Z1) / (HARBOR_Z2 - HARBOR_Z1)));
const courtyardHeightAt = (z) =>
  1.0 + (1.45 - 1.0) * Math.max(0, Math.min(1, (z - 14) / (23 - 14)));

const PERSONAS = Object.freeze([
  {
    id: 'bot-1',
    persona: 'devoted',
    appearance: 'girl',
    feisty: 0,
    preferredRites: ['pray', 'bow', 'chant'],
    start: { area: 'hall', surfaceId: 'temple-floor', cushionId: 10, rite: 'pray' },
  },
  {
    id: 'bot-2',
    persona: 'mountaineer',
    appearance: 'boy',
    feisty: 0,
    preferredRites: ['bow', 'meditate'],
    start: {
      area: 'island',
      surfaceId: 'harbor',
      x: 0.45,
      z: -14,
      y: harborHeightAt(-14),
      yaw: 0,
    },
  },
  {
    id: 'bot-3',
    persona: 'martial',
    appearance: 'boy',
    feisty: 0.78,
    preferredRites: ['bow'],
    start: {
      area: 'courtyard',
      surfaceId: 'courtyard',
      x: -1.1,
      z: 20.4,
      y: courtyardHeightAt(20.4),
      yaw: Math.PI,
    },
  },
  {
    id: 'bot-4',
    persona: 'pilgrim',
    appearance: 'girl',
    feisty: 0,
    preferredRites: ['pray', 'meditate', 'bow'],
    start: {
      area: 'courtyard',
      surfaceId: 'temple-stage',
      x: 4.6,
      z: 34.8,
      y: HALL_ORIGIN.y,
      yaw: 0.15,
    },
  },
  {
    id: 'bot-5',
    persona: 'contemplative',
    appearance: 'girl',
    feisty: 0.65,
    preferredRites: ['meditate', 'chant', 'pray'],
    start: { area: 'hall', surfaceId: 'temple-floor', cushionId: 3, rite: 'meditate' },
  },
]);

const WAYPOINTS = Object.freeze({
  overlookCenter: { x: 0.2, z: 18.2, label: '전망길' },
  overlookEast: { x: 4.5, z: 19.6, label: '전망길 동쪽', lookYaw: 0.6 },
  overlookWest: { x: -4.5, z: 19.6, label: '전망길 서쪽', lookYaw: -0.6 },
  harborPier: { x: 0.2, z: 8.8, label: '검은돌 포구' },
  harborMentor: { x: -0.45, z: -3.2, label: '포구의 선배 앞', lookYaw: 0.9 },
  stageCenter: { x: 1.4, z: 36.2, label: '구름무대 중앙' },
  stageEastRim: { x: 6.4, z: 34.2, label: '구름무대 동쪽 난간', lookYaw: 0.12 },
  stageWestRim: { x: -6.4, z: 34.2, label: '구름무대 서쪽 난간', lookYaw: -0.18 },
  wingEast: { x: 12.6, z: 37.8, label: '구름무대 동측 익랑', lookYaw: -0.75 },
  wingWest: { x: -12.6, z: 37.8, label: '구름무대 서측 익랑', lookYaw: 0.75 },
  hallVestibule: { x: 0, z: 43.2, label: '운림당 입구' },
  summitCenter: { x: 0, z: -175.0, label: '바람마루 정상', lookYaw: 0.1 },
});

function createRng(seedText) {
  let h = 2166136261;
  const s = String(seedText || 'sanctuary');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0 || 0x9e3779b9;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function poseSnapshot(state) {
  const pose = {
    area: state.area,
    mat: state.mat ?? null,
    x: Number(state.x.toFixed(3)),
    y: Number(state.y.toFixed(3)),
    z: Number(state.z.toFixed(3)),
    yaw: Number((state.yaw || 0).toFixed(3)),
    mode: state.mode,
    phase: Number((state.phase || 0).toFixed(3)),
    stage: state.stage || 0,
    breath: Number((state.breath || 0).toFixed(3)),
    cycles: state.cycles || 0,
    seat: state.seat ?? null,
    surfaceId: state.surfaceId || 'courtyard',
  };
  if (state.mode === 'meditate' || state.mode === 'sit') {
    const g = state.gesture ?? 0;
    pose.gesture = Number.isInteger(g) ? clamp(g, 0, 4) : 0;
  }
  return pose;
}

export function createBotManager({ roomName = 'sanctuary-1', count = 5 } = {}) {
  const rng = createRng(roomName + '#bots');
  const bots = [];
  let lastTickMs = null;

  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const randRange = (lo, hi) => lo + (hi - lo) * rng();

  function makeInitialNames(total) {
    const used = new Set();
    const result = [];
    for (let i = 0; i < total; i++) {
      const candidate = noviceNameFromId(`${roomName}:resident:${i + 1}`);
      const name = uniqueNoviceName(candidate, used, `${roomName}:${i + 1}`);
      used.add(name);
      result.push(name);
    }
    return result;
  }

  function syncFromPractice(bot) {
    const p = bot.practice.state;
    const st = bot.runner.state;
    st.mode = p.kind || 'idle';
    st.phase = p.phase;
    st.breath = p.breath;
    st.cycles = p.count;
    st.meditationStage = bot.practice.meditation.state.stage;
    st.gesture = clamp(Math.round(bot.practice.meditation.state.gesture || 0), 0, 4);
  }

  function stopCultivation(bot) {
    bot.practice.stop();
    if (bot.runner.state.mode === 'sit') bot.runner.stand();
    bot.mat = null;
    bot.aisle = null;
    bot.desiredRite = null;
    bot.practiceTarget = null;
    Object.assign(bot.runner.state, {
      mat: null,
      seat: null,
      mode: 'idle',
      phase: 0,
      breath: 0,
      cycles: 0,
      meditationStage: null,
      gesture: 0,
    });
  }

  function beginPractice(bot, kind, matId) {
    const mat = WORLD_CUSHIONS[matId];
    if (!mat) return false;
    bot.mat = matId;
    bot.runner.state.mat = matId;
    bot.runner.state.x = mat.x;
    bot.runner.state.z = mat.z;
    bot.runner.state.y = hallFloorHeight(mat.x, mat.z);
    bot.runner.state.area = 'hall';
    bot.runner.state.surfaceId = 'temple-floor';
    bot.runner.state.yaw = Math.PI;
    bot.practice.start(kind);
    if (kind === 'meditate') {
      bot.practice.meditation.choose('rhythm');
    }
    syncFromPractice(bot);
    bot.behavior = 'hall_practice';
    bot.behaviorUntil = bot.simTime + randRange(14, 24);
    bot.nextActAt = bot.simTime + (kind === 'bow' ? 0.2 : randRange(0.7, 1.5));
    bot.desiredRite = null;
    bot.aisle = null;
    return true;
  }

  const initialNames = makeInitialNames(Math.min(count, PERSONAS.length));
  for (let i = 0; i < Math.min(count, PERSONAS.length); i++) {
    const spec = PERSONAS[i];
    const runner = createRunner();
    const practice = createPractice();
    const bot = {
      id: spec.id,
      index: i,
      persona: spec.persona,
      appearance: spec.appearance,
      feisty: spec.feisty,
      preferredRites: spec.preferredRites,
      name: initialNames[i],
      runner,
      practice,
      mat: null,
      desiredRite: null,
      aisle: null,
      behavior: 'idle_pause',
      behaviorUntil: 0,
      goal: null,
      queue: [],
      expeditionStep: 0,
      simTime: 0,
      nextActAt: 0,
      punchArm: -1,
      lastPunchAt: -Infinity,
      hitStreak: 0,
      lastHitAt: -Infinity,
      duelTargetId: null,
      duelUntil: 0,
      duelCooldownUntil: 0,
      duelStrikesLeft: 0,
      kataLeft: 0,
      lookYaw: null,
      anchorX: 0,
      anchorZ: 0,
      anchorTime: 0,
      dirty: true,
      lastPoseKey: '',
    };

    const st = runner.state;
    if (spec.start.cushionId !== undefined) {
      beginPractice(bot, spec.start.rite, spec.start.cushionId);
    } else {
      Object.assign(st, {
        area: spec.start.area,
        surfaceId: spec.start.surfaceId,
        x: spec.start.x,
        y: spec.start.y,
        z: spec.start.z,
        yaw: spec.start.yaw,
        mode: 'idle',
      });
      runner.step(0.02, {});
    }
    bot.anchorX = st.x;
    bot.anchorZ = st.z;
    bots.push(bot);
  }

  function usedNames() {
    return new Set(bots.map((b) => b.name));
  }

  function usedMats() {
    const set = new Set();
    for (const b of bots) if (b.mat !== null) set.add(b.mat);
    return set;
  }

  function usedSeats() {
    const set = new Set();
    for (const b of bots) if (b.runner.state.seat !== null) set.add(b.runner.state.seat);
    return set;
  }

  function ensureUniqueNames(externalUsed) {
    const used = new Set(externalUsed || []);
    for (const b of bots) {
      if (used.has(b.name) || !isValidNoviceName(b.name)) {
        b.name = uniqueNoviceName(noviceNameFromId(`${roomName}:${b.id}`), used, b.id);
      }
      used.add(b.name);
    }
  }

  function yieldMat(order, humanUsedMats) {
    const blocked = new Set(humanUsedMats || []);
    for (const matId of order || []) {
      if (blocked.has(matId)) continue;
      const holder = bots.find((b) => b.mat === matId);
      if (holder) {
        stopCultivation(holder);
        holder.behavior = 'idle_pause';
        holder.behaviorUntil = holder.simTime + 1.2;
        holder.dirty = true;
        return matId;
      }
    }
    return null;
  }

  function yieldSeat(preferred, humanUsedSeats) {
    const blocked = new Set(humanUsedSeats || []);
    const pref = preferred === 1 ? 1 : 0;
    for (const seatIdx of [pref, 1 - pref]) {
      if (blocked.has(seatIdx)) continue;
      const holder = bots.find((b) => b.runner.state.seat === seatIdx);
      if (holder) {
        holder.runner.stand();
        holder.behavior = 'travel';
        holder.goal = { ...WAYPOINTS.hallVestibule, sprint: true };
        holder.dirty = true;
        return seatIdx;
      }
    }
    return null;
  }

  function pickFreeMat(excludeMats = new Set()) {
    const taken = new Set(excludeMats);
    for (const b of bots) if (b.mat !== null) taken.add(b.mat);
    const frontPreferred = WORLD_CUSHIONS.filter((m) => !taken.has(m.id) && m.z >= 45.2);
    const pool =
      frontPreferred.length > 0 ? frontPreferred : WORLD_CUSHIONS.filter((m) => !taken.has(m.id));
    return pool.length ? pick(pool) : null;
  }

  function assignNextTask(bot, extraOccupiedMats, extraOccupiedSeats) {
    const st = bot.runner.state;
    // Mountaineer runs a continuous round-trip expedition between temple and summit
    if (bot.persona === 'mountaineer') {
      if (bot.expeditionStep === 0) {
        bot.goal = { ...WAYPOINTS.summitCenter, sprint: true, action: 'sit' };
        bot.behavior = 'travel';
        bot.expeditionStep = 1;
      } else if (bot.expeditionStep === 1) {
        bot.goal = { ...WAYPOINTS.harborMentor, sprint: false, pauseSec: 2.6 };
        bot.behavior = 'travel';
        bot.expeditionStep = 2;
      } else {
        bot.goal = { ...WAYPOINTS.stageCenter, sprint: true, pauseSec: 2.2 };
        bot.behavior = 'travel';
        bot.expeditionStep = 0;
      }
      return;
    }

    if (bot.persona === 'devoted') {
      const r = rng();
      if (r < 0.72) {
        const free = pickFreeMat(extraOccupiedMats);
        if (free) {
          bot.desiredRite = pick(bot.preferredRites);
          bot.goal = { x: free.x, z: free.z, matId: free.id, action: 'practice', sprint: false };
          bot.behavior = 'travel';
          return;
        }
      }
      const spot = pick([WAYPOINTS.hallVestibule, WAYPOINTS.stageCenter, WAYPOINTS.overlookCenter]);
      bot.goal = { ...spot, sprint: false, pauseSec: randRange(3.2, 5.5) };
      bot.behavior = 'travel';
      return;
    }

    if (bot.persona === 'pilgrim') {
      const r = rng();
      if (r < 0.35) {
        const free = pickFreeMat(extraOccupiedMats);
        if (free) {
          bot.desiredRite = pick(bot.preferredRites);
          bot.goal = { x: free.x, z: free.z, matId: free.id, action: 'practice', sprint: false };
          bot.behavior = 'travel';
          return;
        }
      }
      const spot = pick([
        WAYPOINTS.stageEastRim,
        WAYPOINTS.stageWestRim,
        WAYPOINTS.wingEast,
        WAYPOINTS.wingWest,
        WAYPOINTS.overlookEast,
        WAYPOINTS.overlookWest,
      ]);
      bot.goal = { ...spot, sprint: false, pauseSec: randRange(4.0, 6.8) };
      bot.behavior = 'travel';
      return;
    }

    if (bot.persona === 'martial') {
      const r = rng();
      if (r < 0.25 && st.area !== 'hall') {
        bot.behavior = 'kata_punch';
        bot.kataLeft = rng() < 0.5 ? 2 : 1;
        bot.nextActAt = bot.simTime + 0.35;
        bot.behaviorUntil = bot.simTime + 2.2;
        return;
      }
      const spot = pick([
        WAYPOINTS.overlookCenter,
        WAYPOINTS.harborPier,
        WAYPOINTS.harborMentor,
        WAYPOINTS.stageCenter,
        WAYPOINTS.stageEastRim,
        WAYPOINTS.stageWestRim,
      ]);
      bot.goal = {
        ...spot,
        sprint: rng() < 0.68,
        hopOnArrive: rng() < 0.3,
        kataOnArrive: rng() < 0.45,
        pauseSec: randRange(2.0, 3.8),
      };
      bot.behavior = 'travel';
      return;
    }

    // contemplative (bot-5)
    const r = rng();
    if (r < 0.6) {
      const free = pickFreeMat(extraOccupiedMats);
      if (free) {
        bot.desiredRite = pick(bot.preferredRites);
        bot.goal = { x: free.x, z: free.z, matId: free.id, action: 'practice', sprint: false };
        bot.behavior = 'travel';
        return;
      }
    }
    const spot = pick([
      WAYPOINTS.overlookCenter,
      WAYPOINTS.stageCenter,
      WAYPOINTS.harborPier,
      WAYPOINTS.hallVestibule,
    ]);
    bot.goal = {
      ...spot,
      sprint: rng() < 0.45,
      kataOnArrive: spot.z < 30 && rng() < 0.35,
      pauseSec: randRange(2.5, 4.5),
    };
    bot.behavior = 'travel';
  }

  function intermediateWaypoint(st, tx, tz) {
    const z = st.z;
    const x = st.x;
    // Keep out of the bronze censer (x in [-3.25,-1.95], z in [39.45,40.75]) when crossing stage
    const goingInHall = tz > 42.3 && z < 42.3;
    const leavingHall = tz < 41.8 && z >= 42.0;

    if (goingInHall) {
      if (z < 22.8 && Math.abs(x) > 1.8) return { x: 0, z: 21.8, sprint: false };
      if (z < 33.4 && Math.abs(x) > 1.7) return { x: 0, z: 22.8, sprint: false };
      if (z < 41.2 && (Math.abs(x) > 2.2 || (x < -1.1 && z < 40.9))) {
        return { x: 0.55, z: 40.7, sprint: false };
      }
      if (z < 42.5) return { x: clamp(tx, -2.0, 2.0), z: 42.9, sprint: false };
    }

    if (leavingHall) {
      if (z > 42.8 && Math.abs(x) > 2.2) return { x: clamp(x, -1.6, 1.6), z: 42.8, sprint: false };
      if (z >= 41.6) return { x: 0.65, z: 40.6, sprint: false };
    }

    // Inside hall navigating to a distant cushion
    if (z >= 42.0 && tz >= 42.0) {
      if (Math.abs(x - tx) > 1.35 && Math.abs(z - tz) > 1.1) {
        return { x: Math.abs(x) > 0.6 ? 0 : tx, z: Math.abs(x) > 0.6 ? clamp(z, 42.7, 50.2) : tz };
      }
    }

    // Wings vs central stage (x = +-10 opening requires z in [36.2, 41.2])
    if (z >= 33 && tz >= 33 && z < 42.1 && tz < 42.1) {
      const crossingEast = (x < 9.8 && tx >= 9.8) || (x >= 9.8 && tx < 9.8);
      const crossingWest = (x > -9.8 && tx <= -9.8) || (x <= -9.8 && tx > -9.8);
      if ((crossingEast || crossingWest) && (z < 36.4 || z > 41.0)) {
        return { x: x > 0 ? 8.8 : -8.8, z: 37.8 };
      }
    }

    // Crossing between overlook/harbor (z < 23) and stage/hall (z >= 33) via stair-bridge
    if (z < 33.4 && tz >= 33.4) {
      if (z < 14.0 && st.surfaceId === 'harbor' && z < 0.6 && Math.abs(x) > 2.0) {
        return { x: 0, z: 0.8 };
      }
      if (z < 22.8) return { x: 0, z: 23.1 };
      return { x: 0, z: 33.8 };
    }
    if (z >= 22.8 && tz < 22.8) {
      if (z > 33.2) return { x: 0, z: 32.8 };
      return { x: 0, z: 22.4 };
    }

    // Moving outbound (temple -> summit: tz < z)
    if (tz < z && z <= 14.5) {
      const sid = st.surfaceId;
      if (sid === 'pier' && z > 1.5 && Math.abs(x) > 1.8) return { x: 0, z: 1.0 };
      if (sid === 'harbor' && z > -38) return { x: 0, z: -47.9, sprint: tz < -39 };
      if (sid === 'takeoff') {
        return { x: 0, z: -53.0, sprint: true, jumpAtZ: -47.25, dir: 'out' };
      }
      if (sid === 'steppingStone') {
        return { x: 0, z: -66.0, sprint: true, jumpAtZ: -60.35, dir: 'out' };
      }
      if (sid === 'farBank' || sid === 'cedarTrail') {
        return { x: 0, z: -102.0, sprint: true };
      }
      if (sid === 'wallRun') {
        return { x: 0, z: -112.0, sprint: true, jumpAtZ: -109.1, dir: 'out' };
      }
    }

    // Moving inbound (summit -> temple: tz > z)
    if (tz > z && z < 1.0) {
      const sid = st.surfaceId;
      if (sid === 'summit' || sid === 'ridge') return { x: 0, z: -111.0, sprint: true };
      if (sid === 'ledge') return { x: 0, z: -108.0, sprint: true };
      if (sid === 'wallRun' || sid === 'cedarTrail') return { x: 0, z: -63.5, sprint: true };
      if (sid === 'farBank') {
        return { x: 0, z: -57.0, sprint: true, jumpAtZ: -64.4, dir: 'in' };
      }
      if (sid === 'steppingStone') {
        return { x: 0, z: -44.0, sprint: true, jumpAtZ: -49.6, dir: 'in' };
      }
      if (sid === 'takeoff' || sid === 'harbor') return { x: 0, z: 2.0, sprint: false };
    }

    return { x: tx, z: tz };
  }

  function stepTravel(bot, dt, extraOccupiedMats, extraOccupiedSeats) {
    const st = bot.runner.state;
    if (st.mode === 'hang' || st.mode === 'climb') {
      bot.runner.step(dt, {});
      bot.anchorX = st.x;
      bot.anchorZ = st.z;
      bot.anchorTime = bot.simTime;
      return;
    }

    if (!bot.goal) assignNextTask(bot, extraOccupiedMats, extraOccupiedSeats);
    const goal = bot.goal;
    if (!goal) {
      bot.runner.step(dt, {});
      return;
    }

    // Reassign if target mat became taken by a human
    if (goal.action === 'practice' && extraOccupiedMats?.has(goal.matId)) {
      const alt = pickFreeMat(extraOccupiedMats);
      if (alt) {
        goal.x = alt.x;
        goal.z = alt.z;
        goal.matId = alt.id;
      } else {
        bot.goal = null;
        bot.behavior = 'idle_pause';
        bot.behaviorUntil = bot.simTime + 2.0;
        return;
      }
    }

    const wp = intermediateWaypoint(st, goal.x, goal.z);
    const dx = wp.x - st.x;
    const dz = wp.z - st.z;
    const wpDist = Math.hypot(dx, dz);
    const goalDist = Math.hypot(goal.x - st.x, goal.z - st.z);

    let jump = false;
    if (wp.dir === 'out' && st.z <= wp.jumpAtZ && Math.abs(st.x) < 0.75) jump = true;
    else if (wp.dir === 'in' && st.z >= wp.jumpAtZ && Math.abs(st.x) < 0.75) jump = true;

    const finalWp = wp.x === goal.x && wp.z === goal.z;
    const arrivedThreshold = goal.action ? 0.35 : 0.65;
    if (finalWp && goalDist <= arrivedThreshold && !jump) {
      bot.runner.step(dt, {});
      if (goal.action === 'practice') {
        const rite = bot.desiredRite || pick(bot.preferredRites);
        if (
          !extraOccupiedMats?.has(goal.matId) &&
          !usedMats().has(goal.matId) &&
          beginPractice(bot, rite, goal.matId)
        ) {
          return;
        }
      } else if (goal.action === 'sit') {
        const usedS = new Set([...(extraOccupiedSeats || []), ...usedSeats()]);
        const freeSeat = [0, 1].find((s) => !usedS.has(s));
        if (freeSeat !== undefined && st.stage >= 3 && bot.runner.sit(freeSeat)) {
          bot.runner.meditation.choose('rhythm');
          bot.behavior = 'summit_sit';
          bot.behaviorUntil = bot.simTime + randRange(12, 18);
          bot.nextActAt = bot.simTime + 0.5;
          bot.goal = null;
          return;
        }
      } else if (goal.kataOnArrive && st.area !== 'hall') {
        bot.behavior = 'kata_punch';
        bot.kataLeft = 1 + (rng() < 0.45 ? 1 : 0);
        bot.nextActAt = bot.simTime + 0.25;
        bot.behaviorUntil = bot.simTime + 2.0;
        bot.goal = null;
        return;
      }

      if (goal.lookYaw !== undefined) st.yaw = goal.lookYaw;
      if (goal.hopOnArrive) bot.runner.step(dt, { jump: true });
      bot.lookYaw = goal.lookYaw ?? null;
      bot.behavior = 'admire';
      bot.behaviorUntil = bot.simTime + (goal.pauseSec || randRange(2.2, 4.5));
      bot.goal = null;
      return;
    }

    const useSprint =
      wp.sprint !== undefined ? wp.sprint : Boolean(goal.sprint) && wpDist > 1.8 && st.area !== 'hall';
    const inv = wpDist > 1e-4 ? 1 / wpDist : 0;
    bot.runner.step(dt, {
      x: dx * inv,
      z: dz * inv,
      sprint: useSprint,
      jump,
    });

    // Stuck watchdog
    if (bot.simTime - bot.anchorTime >= 3.4) {
      const moved = Math.hypot(st.x - bot.anchorX, st.z - bot.anchorZ);
      bot.anchorX = st.x;
      bot.anchorZ = st.z;
      bot.anchorTime = bot.simTime;
      if (moved < 0.22) {
        bot.goal = null;
        bot.behavior = 'idle_pause';
        bot.behaviorUntil = bot.simTime + 0.8;
      }
    }
  }

  function stepPracticeBehavior(bot, dt) {
    const events = bot.practice.step(dt);
    syncFromPractice(bot);
    const kind = bot.practice.state.kind;
    if (!kind) {
      stopCultivation(bot);
      bot.behavior = 'idle_pause';
      bot.behaviorUntil = bot.simTime + 1.2;
      return;
    }

    if (kind === 'meditate') {
      const med = bot.practice.meditation;
      if (med.state.stage === 'play' && Math.abs(med.state.untilBeat) <= 0.14 && !med.state.feedback) {
        const dir = rng() < 0.9 ? directions[med.state.beat] : directions[(med.state.beat + 1) % 4];
        med.press(dir);
        syncFromPractice(bot);
      } else if (med.state.stage === 'rest' && bot.simTime < bot.behaviorUntil - 2) {
        med.choose(rng() < 0.75 ? 'rhythm' : 'free');
        syncFromPractice(bot);
      }
    } else if (
      events.includes('bow-end') ||
      events.includes('chant-end') ||
      (!bot.practice.state.busy && bot.simTime >= bot.nextActAt)
    ) {
      if (bot.simTime >= bot.nextActAt && !bot.practice.state.busy) {
        bot.practice.act();
        syncFromPractice(bot);
        const wait = kind === 'pray' ? randRange(0.75, 1.45) : randRange(1.2, 2.3);
        bot.nextActAt = bot.simTime + wait;
      } else if (events.length) {
        bot.nextActAt = bot.simTime + randRange(1.0, 2.1);
      }
    }

    if (bot.simTime >= bot.behaviorUntil && !bot.practice.state.busy) {
      stopCultivation(bot);
      bot.goal = null;
      bot.behavior = 'idle_pause';
      bot.behaviorUntil = bot.simTime + randRange(1.0, 2.0);
    }
  }

  function stepSummitSit(bot, dt) {
    const events = bot.runner.step(dt, {});
    const med = bot.runner.meditation;
    if (med.state.stage === 'play' && Math.abs(med.state.untilBeat) <= 0.14 && !med.state.feedback) {
      med.press(directions[med.state.beat]);
    }
    if (
      (events.includes('meditation-round') || bot.simTime >= bot.behaviorUntil) &&
      med.state.stage !== 'lead'
    ) {
      bot.runner.stand();
      bot.behavior = 'travel';
      bot.goal = { ...WAYPOINTS.harborMentor, sprint: false, pauseSec: 2.5 };
    }
  }

  function stepDuel(bot, dt, humansMap, punches, nowMs) {
    const st = bot.runner.state;
    const target = bot.duelTargetId ? humansMap?.get(bot.duelTargetId) : null;
    if (
      !target ||
      bot.duelStrikesLeft <= 0 ||
      bot.simTime >= bot.duelUntil ||
      st.mode === 'hang' ||
      st.mode === 'climb' ||
      target.state.area !== st.area && Math.abs(target.state.z - st.z) > 8
    ) {
      bot.duelTargetId = null;
      bot.duelCooldownUntil = bot.simTime + 6.0;
      bot.behavior = 'idle_pause';
      bot.behaviorUntil = bot.simTime + 1.0;
      return;
    }

    const tx = target.state.x;
    const tz = target.state.z;
    const dx = tx - st.x;
    const dz = tz - st.z;
    const dist = Math.hypot(dx, dz);
    const dy = Math.abs(target.state.y - st.y);

    if (dist <= 1.38 && dy <= 1.35) {
      bot.runner.step(dt, {});
      if (dist > 0.05) st.yaw = Math.atan2(-dx, -dz);
      if (nowMs - bot.lastPunchAt >= 680) {
        bot.lastPunchAt = nowMs;
        bot.punchArm = -bot.punchArm;
        bot.duelStrikesLeft--;
        const dirX = dist > 0.05 ? dx / dist : -Math.sin(st.yaw);
        const dirZ = dist > 0.05 ? dz / dist : -Math.cos(st.yaw);
        punches.push({ t: 'punch', id: bot.id, arm: bot.punchArm, targetId: bot.duelTargetId, dirX, dirZ });
        bot.dirty = true;
        if (bot.duelStrikesLeft <= 0) {
          bot.duelTargetId = null;
          bot.duelCooldownUntil = bot.simTime + 6.5;
          bot.behavior = 'idle_pause';
          bot.behaviorUntil = bot.simTime + 1.3;
        }
      }
      return;
    }

    const inv = dist > 1e-4 ? 1 / dist : 0;
    bot.runner.step(dt, {
      x: dx * inv,
      z: dz * inv,
      sprint: dist > 2.2 && st.area !== 'hall',
    });
  }

  function stepOneBot(bot, dt, humansMap, extraOccupiedMats, extraOccupiedSeats, punches, nowMs) {
    const st = bot.runner.state;
    // Brief eye contact with the speaker, then resume the same route and timers.
    if (bot.lookAtVisitor) {
      const visitor = humansMap?.get(bot.lookAtVisitor.id);
      if (visitor && nowMs < bot.lookAtVisitor.until && canEmote(st) &&
          emoteDistance(st, visitor.state) <= EMOTE_RANGE) {
        const dx = st.x - visitor.state.x, dz = st.z - visitor.state.z;
        bot.runner.step(dt, {});
        const delta = Math.atan2(dx, dz) - st.yaw;
        st.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 7));
        return;
      }
      bot.lookAtVisitor = null;
    }
    bot.simTime += dt;

    if (bot.behavior === 'duel') {
      stepDuel(bot, dt, humansMap, punches, nowMs);
      return;
    }

    if (bot.behavior === 'react_look') {
      bot.runner.step(dt, {});
      if (bot.lookYaw !== null) st.yaw = bot.lookYaw;
      if (bot.simTime >= bot.behaviorUntil) {
        bot.lookYaw = null;
        bot.goal = null;
        bot.behavior = 'travel';
      }
      return;
    }

    if (bot.behavior === 'hall_practice') {
      stepPracticeBehavior(bot, dt);
      return;
    }

    if (bot.behavior === 'summit_sit') {
      stepSummitSit(bot, dt);
      return;
    }

    if (bot.behavior === 'kata_punch') {
      bot.runner.step(dt, {});
      if (bot.kataLeft > 0 && bot.simTime >= bot.nextActAt && nowMs - bot.lastPunchAt >= 520) {
        bot.lastPunchAt = nowMs;
        bot.punchArm = -bot.punchArm;
        bot.kataLeft--;
        bot.nextActAt = bot.simTime + randRange(0.45, 0.72);
        punches.push({
          t: 'punch',
          id: bot.id,
          arm: bot.punchArm,
          targetId: null,
          dirX: -Math.sin(st.yaw || 0),
          dirZ: -Math.cos(st.yaw || 0),
        });
        bot.dirty = true;
      }
      if (bot.kataLeft <= 0 && bot.simTime >= bot.behaviorUntil) {
        bot.behavior = 'idle_pause';
        bot.behaviorUntil = bot.simTime + 0.9;
      }
      return;
    }

    if (bot.behavior === 'admire' || bot.behavior === 'idle_pause') {
      bot.runner.step(dt, {});
      if (bot.behavior === 'admire' && bot.lookYaw === null) {
        st.yaw += Math.sin(bot.simTime * 0.7 + bot.index) * 0.28 * dt;
      }
      if (bot.simTime >= bot.behaviorUntil) {
        bot.lookYaw = null;
        assignNextTask(bot, extraOccupiedMats, extraOccupiedSeats);
      }
      return;
    }

    stepTravel(bot, dt, extraOccupiedMats, extraOccupiedSeats);
  }

  function toPeer(bot) {
    return {
      id: bot.id,
      name: bot.name,
      appearance: bot.appearance,
      bot: true,
      ...poseSnapshot(bot.runner.state),
    };
  }

  function onHit(botId, { attackerId, dirX, dirZ, nowMs = Date.now(), forceCounter = null } = {}) {
    const bot = bots.find((b) => b.id === botId);
    if (!bot) return { brokeCultivation: false, dirty: false, peer: null };

    const st = bot.runner.state;
    const dx = Number.isFinite(dirX) ? dirX : -Math.sin(st.yaw || 0);
    const dz = Number.isFinite(dirZ) ? dirZ : -Math.cos(st.yaw || 0);

    bot.hitStreak = nowMs - bot.lastHitAt <= 2500 ? bot.hitStreak + 1 : 1;
    bot.lastHitAt = nowMs;
    bot.lookAtVisitor = null;

    const cultivating = Boolean(bot.mat !== null || st.mode === 'sit');
    let brokeCultivation = false;
    let pushed = false;

    if (cultivating && bot.hitStreak >= 2) {
      stopCultivation(bot);
      bot.hitStreak = 0;
      brokeCultivation = true;
      pushed = bot.runner.impulse(dx, dz, 5.8);
    } else if (!cultivating) {
      pushed = bot.runner.impulse(dx, dz, 4.8);
    }

    const canReact = !cultivating || brokeCultivation;
    if (canReact) {
      const shouldCounter =
        forceCounter !== null
          ? Boolean(forceCounter)
          : bot.feisty > 0 && bot.simTime >= bot.duelCooldownUntil && rng() < bot.feisty;
      if (shouldCounter && attackerId) {
        bot.duelTargetId = attackerId;
        bot.duelStrikesLeft = bot.persona === 'martial' ? (rng() < 0.6 ? 2 : 1) : 1;
        bot.duelUntil = bot.simTime + 4.0;
        bot.behavior = 'duel';
      } else {
        bot.lookYaw = Math.atan2(dx, dz);
        bot.behavior = 'react_look';
        bot.behaviorUntil = bot.simTime + 1.05;
        bot.goal = null;
      }
    }

    bot.dirty = true;
    const peer = toPeer(bot);
    bot.lastPoseKey = JSON.stringify(peer);
    return { brokeCultivation, pushed, dirty: true, peer };
  }

  function tick(nowMs = Date.now(), humansMap = null, occupiedMats = null, occupiedSeats = null) {
    if (lastTickMs === null) {
      lastTickMs = nowMs;
      return { peers: [], punches: [] };
    }
    const totalDt = Math.min(0.25, Math.max(0.01, (nowMs - lastTickMs) / 1000));
    lastTickMs = nowMs;

    const slices = Math.max(1, Math.ceil(totalDt / 0.05));
    const dt = totalDt / slices;
    const punches = [];

    for (let s = 0; s < slices; s++) {
      for (const bot of bots) {
        stepOneBot(bot, dt, humansMap, occupiedMats, occupiedSeats, punches, nowMs);
      }
    }

    const changedPeers = [];
    for (const bot of bots) {
      const peer = toPeer(bot);
      const key = JSON.stringify(peer);
      if (bot.dirty || key !== bot.lastPoseKey) {
        bot.lastPoseKey = key;
        bot.dirty = false;
        changedPeers.push(peer);
      }
    }

    return { peers: changedPeers, punches };
  }

  function serialize() {
    return bots.map((b) => ({
      id: b.id,
      lastEmoteAt: b.lastEmoteAt,
      lastGreetingAt: b.lastGreetingAt,
      name: b.name,
      appearance: b.appearance,
      mat: b.mat,
      seat: b.runner.state.seat,
      rite: b.practice.state.kind,
      x: b.runner.state.x,
      y: b.runner.state.y,
      z: b.runner.state.z,
      yaw: b.runner.state.yaw,
      area: b.runner.state.area,
      stage: b.runner.state.stage,
      surfaceId: b.runner.state.surfaceId,
    }));
  }

  function hydrate(records) {
    if (!Array.isArray(records)) return;
    for (const rec of records) {
      const bot = bots.find((b) => b.id === rec?.id);
      if (!bot) continue;
      if (Number.isFinite(rec.lastEmoteAt)) bot.lastEmoteAt = rec.lastEmoteAt;
      if (Number.isFinite(rec.lastGreetingAt)) bot.lastGreetingAt = rec.lastGreetingAt;
      if (isValidNoviceName(rec.name)) bot.name = rec.name;
      if (rec.appearance === 'girl' || rec.appearance === 'boy') bot.appearance = rec.appearance;
      stopCultivation(bot);
      const st = bot.runner.state;
      if (Number.isInteger(rec.mat) && WORLD_CUSHIONS[rec.mat] && rec.rite) {
        beginPractice(bot, rec.rite, rec.mat);
      } else if (Number.isFinite(rec.x) && Number.isFinite(rec.y) && Number.isFinite(rec.z)) {
        Object.assign(st, {
          x: rec.x,
          y: rec.y,
          z: rec.z,
          yaw: Number.isFinite(rec.yaw) ? rec.yaw : 0,
          stage: Number.isInteger(rec.stage) ? rec.stage : 0,
          area: rec.area || 'courtyard',
          surfaceId: rec.surfaceId || 'courtyard',
          mode: 'idle',
        });
        bot.runner.step(0.02, {});
      }
      bot.anchorX = st.x;
      bot.anchorZ = st.z;
      bot.dirty = true;
    }
  }

  return {
    [Symbol.iterator]: () => bots.values(),
    get count() {
      return bots.length;
    },
    getBot: (id) => bots.find((b) => b.id === id) || null,
    toPeers: () => bots.map(toPeer),
    usedNames,
    usedMats,
    usedSeats,
    ensureUniqueNames,
    yieldMat,
    yieldSeat,
    onHit,
    tick,
    serialize,
    hydrate,
  };
}
