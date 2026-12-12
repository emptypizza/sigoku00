import { createMeditation } from './meditation.js';
import {
  COURTYARD_SPAWN,
  COURTYARD_POLYGON,
  HALL_ORIGIN,
  hallFloorHeight,
} from './art/hall-layout.js';

// Distances are metres. The character position is the midpoint between their soles.
// The ordered outlines are also consumed by the renderer to build the visible tops.
export const MOTION = Object.freeze({
  walk: 1.65,
  sprint: 4.05,
  jump: 6.25,
  gravity: 13,
  radius: 0.24,
  height: 1.75,
  handHeight: 1.65,
  hangSeconds: 0.98,
  climbSeconds: 1.06,
  breathSeconds: 5.6,
  stepSeconds: 1 / 120,
});

function surface(id, material, back, front, backHeight, frontHeight, polygon, safeZ) {
  const heightAt = (_x, z) =>
    backHeight + (frontHeight - backHeight) * Math.max(0, Math.min(1, (z - back) / (front - back)));
  return { id, material, polygon, heightAt, bottom: -3, safeZ };
}

export const SURFACES = [
  surface(
    'pier',
    'wood',
    14,
    1,
    1,
    1,
    [
      [-2.8, 14],
      [2.8, 14],
      [2.8, 1],
      [-2.8, 1],
    ],
    9,
  ),
  surface(
    'harbor',
    'earth',
    1,
    -38,
    1,
    2.35,
    [
      [-7, 1],
      [5.6, 1],
      [8, -24],
      [6, -38],
      [-4.9, -38],
      [-7.6, -20],
    ],
    -3,
  ),
  surface(
    'takeoff',
    'stone',
    -38,
    -48,
    2.35,
    2.4,
    [
      [-4.9, -38],
      [6, -38],
      [4.6, -45],
      [3.3, -48],
      [-2.9, -48],
      [-4.5, -45],
    ],
    -45.4,
  ),
  surface(
    'steppingStone',
    'stone',
    -49.05,
    -61,
    2.4,
    2.4,
    [
      [-2.8, -49.05],
      [2.6, -49.05],
      [3.5, -51],
      [3.1, -58],
      [2.5, -61],
      [-2.65, -61],
      [-3.5, -58],
      [-3.6, -51],
    ],
    -56.4,
  ),
  surface(
    'farBank',
    'stone',
    -63.85,
    -73,
    2.4,
    2.65,
    [
      [-3.5, -63.85],
      [3.25, -63.85],
      [5.3, -67],
      [6.1, -73],
      [-5.3, -73],
      [-4.6, -67],
    ],
    -66.3,
  ),
  surface(
    'cedarTrail',
    'earth',
    -73,
    -101,
    2.65,
    3.8,
    [
      [-5.3, -73],
      [6.1, -73],
      [7.4, -84],
      [4.7, -101],
      [-5, -101],
      [-7, -88],
    ],
    -79,
  ),
  surface(
    'wallRun',
    'stone',
    -101,
    -109.65,
    3.8,
    3.8,
    [
      [-5, -101],
      [4.7, -101],
      [3.4, -107],
      [2.45, -109.65],
      [-2.5, -109.65],
      [-4.2, -107],
    ],
    -106.3,
  ),
  surface(
    'ledge',
    'stone',
    -111,
    -119,
    6.54,
    6.54,
    [
      [-3.9, -111],
      [4.2, -111],
      [5.7, -114],
      [5.8, -119],
      [-5.4, -119],
      [-5, -114],
    ],
    -114,
  ),
  surface(
    'ridge',
    'earth',
    -119,
    -168,
    6.54,
    13.4,
    [
      [-5.4, -119],
      [5.8, -119],
      [8.4, -144],
      [4.5, -168],
      [-5.6, -168],
      [-8.8, -145],
    ],
    -125,
  ),
  surface(
    'summit',
    'stone',
    -168,
    -183,
    13.4,
    13.85,
    [
      [-5.6, -168],
      [4.5, -168],
      [6.1, -176],
      [3, -183],
      [-3.5, -183],
      [-6.4, -177],
    ],
    -174,
  ),
];

const rectangle = (halfWidth, back, front) => [
  [-halfWidth, back],
  [halfWidth, back],
  [halfWidth, front],
  [-halfWidth, front],
];
const courtyard = surface(
  'courtyard',
  'stone',
  23.0,
  14.0,
  1.45,
  1.0,
  COURTYARD_POLYGON,
  COURTYARD_SPAWN.z,
);
const steps = surface(
  'temple-steps',
  'wood',
  32.6,
  23.0,
  HALL_ORIGIN.y,
  1.45,
  rectangle(2.2, 33.2, 22.8),
  27.8,
);
const templeStage = surface(
  'temple-stage',
  'wood',
  42.1,
  33.0,
  HALL_ORIGIN.y,
  HALL_ORIGIN.y,
  rectangle(10.2, 42.1, 33.0),
  36.6,
);
const templeWings = surface(
  'temple-wings',
  'wood',
  42.1,
  35.4,
  HALL_ORIGIN.y,
  HALL_ORIGIN.y,
  rectangle(15.2, 42.1, 35.4),
  38.2,
);
const hallFloor = surface(
  'temple-floor',
  'wood',
  57.5,
  41.8,
  HALL_ORIGIN.y,
  HALL_ORIGIN.y,
  rectangle(11.65, 57.5, 41.8),
  44.2,
);
hallFloor.heightAt = hallFloorHeight;
// Higher cliff terraces and stairs overlap lower surfaces cleanly along approach boundaries.
export const WORLD_SURFACES = [
  ...SURFACES,
  hallFloor,
  templeStage,
  templeWings,
  steps,
  courtyard,
];
const byId = new Map(WORLD_SURFACES.map((item) => [item.id, item]));

// Rectangles are in world space: Unlimdang inner walls, kakezukuri stage railings, stair-bridge rails, and overlook props.
const Hz = HALL_ORIGIN.z;
const hallWalls = [
  // Main hall front lattice walls (leaving central 7m colonnade x = -3.5..3.5 open)
  [-11.3, -3.5, Hz - 4.13, Hz - 3.87],
  [3.5, 11.3, Hz - 4.13, Hz - 3.87],
  // Main hall side & rear walls
  [-11.26, -11.0, Hz - 4.13, Hz + 11.39],
  [11.0, 11.26, Hz - 4.13, Hz + 11.39],
  [-11.26, 11.26, Hz + 11.11, Hz + 11.39],
  // Shumidan altar, bronze vessels, and offering table
  [-4.66, 4.66, Hz + 7.08, Hz + 11.39],
  [-1.18, 1.18, Hz + 5.515, Hz + 7.08],
  // Grand bronze incense censer off-center on the stage (keeps central x = 0 entrance axis clear)
  [-3.25, -1.95, Hz - 6.55, Hz - 5.25],
  // Cloud Stage (구름무대) front balustrade leaving central bridge gap -2.05..2.05 open
  [-10.3, -2.05, 32.95, 33.22],
  [2.05, 10.3, 32.95, 33.22],
  // Stage step-back balustrades
  [-10.3, -10.0, 32.95, 35.55],
  [10.0, 10.3, 32.95, 35.55],
  // Left & Right Wing (좌우 익랑) balustrades and rear lattice backs
  [-15.25, -10.0, 35.35, 35.62],
  [10.0, 15.25, 35.35, 35.62],
  [-15.25, -14.98, 35.35, 42.15],
  [14.98, 15.25, 35.35, 42.15],
  [-15.25, -11.0, 41.87, 42.15],
  [11.0, 15.25, 41.87, 42.15],
  // Stair-bridge (참배 목교) handrails
  [-2.32, -2.08, 23.0, 33.05],
  [2.08, 2.32, 23.0, 33.05],
  // Lower cliff overlook front rim parapet (flanking the bridge entrance)
  [-8.85, -2.08, 22.92, 23.16],
  [2.08, 8.85, 22.92, 23.16],
  // Overlook stone lanterns & harbor wooden signpost
  [-4.05, -3.15, 20.15, 21.05],
  [3.15, 4.05, 20.15, 21.05],
  [2.95, 3.85, 15.62, 15.98],
];

function slideHallWalls(oldX, oldZ, x, z) {
  if (Math.max(z, oldZ) < 15.2) return [x, z];
  for (const [x1, x2, z1, z2] of hallWalls) {
    const left = x1 - MOTION.radius,
      right = x2 + MOTION.radius;
    const front = z1 - MOTION.radius,
      back = z2 + MOTION.radius;
    if (oldZ > front && oldZ < back) {
      if (oldX <= left && x > left) x = left;
      else if (oldX >= right && x < right) x = right;
    }
    if (x > left && x < right) {
      if (oldZ <= front && z > front) z = front;
      else if (oldZ >= back && z < back) z = back;
    }
  }
  return [x, z];
}

function areaAt(x, z) {
  if (z <= 14) return 'island';
  if (z >= HALL_ORIGIN.z - 4 && z < HALL_ORIGIN.z + 11.25 && Math.abs(x) < 11.12) return 'hall';
  return 'courtyard';
}
const ledge = { x: 0, y: 6.54, z: -111, halfWidth: 1.68 };
const seats = [-0.9, 0.9].map((x) => ({ x, y: byId.get('summit').heightAt(x, -176), z: -176 }));
export const LANDMARKS = {
  spawn: COURTYARD_SPAWN,
  pier: { x: 0, y: 1, z: 9 },
  mentor: { x: -2, y: byId.get('harbor').heightAt(-2, -4), z: -4 },
  ledge,
  seats,
};

// All polygons wind clockwise in the x/z plane. Edge slack is in world units.
function contains(polygon, x, z, slack = 0) {
  return polygon.every(([ax, az], i) => {
    const [bx, bz] = polygon[(i + 1) % polygon.length];
    return (
      (bx - ax) * (z - az) - (bz - az) * (x - ax) <= slack * Math.hypot(bx - ax, bz - az) + 1e-7
    );
  });
}

function floorAt(x, z, maxY) {
  return WORLD_SURFACES.find((s) => contains(s.polygon, x, z) && s.heightAt(x, z) <= maxY);
}

// Hand-placed along the walking route in metres. Summit seats keep IDs 0 and 1.
// Keep the middle of the trail free for jumps, the cliff grab and the doorway.
const trail = [
  [-1.45, 35.5], [-1.27, 29.7], [-1.27, 24.3], [-1.58, 18],
  [-1.4, 12], [-1.4, 6], [1.48, 0], [1.6, -5.9], [1.85, -12],
  [1.55, -18], [-1.55, -23.8], [-1.7, -29.8], [-1.6, -35.8],
  [-1.55, -41.4], [1.32, -46.6], [1.45, -52.8], [1.4, -59.1],
  [1.48, -65.6], [1.6, -71.6], [-1.65, -77.4], [-1.7, -83.4],
  [-1.7, -89.4], [1.6, -95.2], [1.5, -100.4], [1.41, -106.5],
  [1.65, -112.6], [1.68, -118.5], [-1.5, -124.1], [-1.65, -129.9],
  [-1.75, -135.7], [-1.75, -141.5], [1.6, -147.1], [1.7, -152.9],
  [1.63, -158.7], [1.55, -164.5], [1.45, -170.3],
];
const terraces = [[-7.55, 37], [-13.2, 38], [4.25, 36.6], [10.6, 38], [-7, 18.5], [4.75, 18.5]];
const cushionFloors = new Map();
export const FIELD_CUSHIONS = [...trail, ...terraces].map(([x, z], i) => {
  const floor = floorAt(x, z, Infinity);
  const base = floor.heightAt(x, z);
  const height = floor === steps ? 0.42 : floor.id === 'ridge' ? 0.22 : 0.15;
  const pad = Object.freeze({
    id: i + 2, x, y: base + height, z, base, surfaceId: floor.id, area: areaAt(x, z),
    yaw: z > 14 ? 0 : Math.PI,
  });
  if (!cushionFloors.has(floor)) cushionFloors.set(floor, []);
  cushionFloors.get(floor).push(pad);
  return pad;
});

// Keep shoes on top of cushions while walking, without changing the plateau
// or wall shape used to judge a jump.
function footHeight(floor, x, z) {
  const y = floor.heightAt(x, z);
  const pads = cushionFloors.get(floor);
  if (pads) for (const pad of pads) {
    if (Math.abs(z - pad.z) > 0.72 || Math.abs(x - pad.x) > 0.72) continue;
    const contact = Math.min(1, Math.max(0, (0.72 - Math.hypot(x - pad.x, z - pad.z)) / 0.29));
    return y + (pad.y - y) * contact;
  }
  return y;
}
export function fieldSeat(id) {
  return Number.isInteger(id) ? FIELD_CUSHIONS[id - 2] : undefined;
}

export function nearestCushion(state) {
  if (state.area === 'hall' || !grounded(state.mode)) return null;
  let nearest = null, distance = 2.65;
  for (const pad of FIELD_CUSHIONS) {
    if (Math.abs(state.z - pad.z) > distance || state.area !== pad.area ||
        Math.abs(state.y - pad.base) > 1.18) continue;
    if ((state.z < -48) !== (pad.z < -48) || (state.z < -61) !== (pad.z < -61)) continue;
    const d = Math.hypot(state.x - pad.x, state.z - pad.z);
    if (d <= distance) {
      nearest = pad;
      distance = d;
    }
  }
  return nearest;
}

function checkpointFor(surface) {
  return { x: 0, z: surface.safeZ, y: surface.heightAt(0, surface.safeZ), surfaceId: surface.id };
}

function spawnState(atPier = false) {
  const floor = atPier ? byId.get('pier') : courtyard;
  return {
    ...(atPier ? LANDMARKS.pier : LANDMARKS.spawn),
    area: atPier ? 'island' : 'courtyard',
    yaw: atPier ? 0 : Math.PI,
    mode: 'idle',
    stage: 0,
    surfaceId: floor.id,
    material: floor.material,
    phase: 0,
    breath: 0,
    cycles: 0,
    meditationStage: null,
    gesture: 0,
    complete: false,
    falls: 0,
    checkpoint: checkpointFor(floor),
    mat: null,
    seat: null,
  };
}

const grounded = (mode) => mode === 'idle' || mode === 'walk' || mode === 'sprint';
const smooth = (t) => t * t * (3 - 2 * t);

export function createRunner() {
  const state = spawnState();
  const summitMeditation = createMeditation(MOTION.breathSeconds);
  const fieldMeditation = createMeditation(MOTION.breathSeconds, { continuousFree: true });
  let meditation = summitMeditation;
  let vx = 0,
    vz = 0,
    vy = 0,
    kbX = 0,
    kbZ = 0,
    timer = 0,
    grabZ = 0;
  let launchedFrom = null,
    launchedByJump = false;

  function restart(atPier = true) {
    meditation.close();
    Object.assign(state, spawnState(atPier));
    vx = vz = vy = kbX = kbZ = timer = 0;
    launchedFrom = null;
    launchedByJump = false;
  }

  function nearby() {
    if (state.mode === 'sit') return 'stand';
    if (!grounded(state.mode)) return null;
    if (
      state.stage >= 3 &&
      LANDMARKS.seats.some((p) => Math.hypot(state.x - p.x, state.z - p.z) <= 3.1)
    )
      return 'sit';
    if (Math.hypot(state.x - LANDMARKS.mentor.x, state.z - LANDMARKS.mentor.z) <= 3.2)
      return 'talk';
    return nearestCushion(state) ? 'cushion' : null;
  }

  function sit(seatIndex = 0) {
    const pad = fieldSeat(seatIndex);
    const seat = pad || LANDMARKS.seats[seatIndex];
    if (!seat || nearby() !== (pad ? 'cushion' : 'sit')) return false;
    if (pad && nearestCushion(state)?.id !== seatIndex) return false;
    meditation = pad ? fieldMeditation : summitMeditation;
    meditation.open();
    Object.assign(state, {
      x: seat.x, y: seat.y, z: seat.z,
      meditationStage: 'choose',
      gesture: 0,
      seat: seatIndex,
      yaw: pad?.yaw ?? Math.PI,
      mode: 'sit',
      phase: 0,
      breath: 0,
      cycles: 0,
    });
    if (pad) setFloor(byId.get(pad.surfaceId));
    timer = vx = vz = vy = kbX = kbZ = 0;
    return true;
  }

  function stand() {
    if (state.mode !== 'sit') return false;
    const pad = fieldSeat(state.seat);
    if (pad) {
      // Step off toward the path, leaving the released cushion clear for the next visitor.
      state.x -= Math.sign(pad.x) * 0.92;
      setFloor(floorAt(state.x, state.z, Infinity));
    }
    meditation.close();
    Object.assign(state, {
      seat: null,
      mode: 'idle',
      phase: 0,
      breath: 0,
      cycles: 0,
      meditationStage: null,
      gesture: 0,
    });
    timer = 0;
    return true;
  }

  function setFloor(floor) {
    state.surfaceId = floor.id;
    state.material = floor.material;
    state.y = footHeight(floor, state.x, state.z);
    if (state.checkpoint.surfaceId !== floor.id) state.checkpoint = checkpointFor(floor);
  }

  function recover(events) {
    const checkpoint = state.checkpoint;
    Object.assign(state, {
      x: checkpoint.x,
      y: checkpoint.y,
      z: checkpoint.z,
      yaw: checkpoint.z > 14 ? Math.PI : 0,
      mode: 'idle',
      phase: 0,
      falls: state.falls + 1,
    });
    setFloor(byId.get(checkpoint.surfaceId));
    timer = vx = vz = vy = kbX = kbZ = 0;
    events.push('respawn');
  }

  function impulse(dx, dz, strength = 4.8) {
    if (state.mode === 'sit' || state.mode === 'hang' || state.mode === 'climb') return false;
    const len = Math.hypot(dx, dz);
    if (len < 1e-5) return false;
    kbX = Math.max(-6.4, Math.min(6.4, kbX * 0.35 + (dx / len) * strength));
    kbZ = Math.max(-6.4, Math.min(6.4, kbZ * 0.35 + (dz / len) * strength));
    return true;
  }

  function advanceSeat(dt) {
    const events = meditation.step(dt);
    const { stage, phase, breath, cycles, gesture } = meditation.state;
    Object.assign(state, { meditationStage: stage, phase, breath, cycles, gesture });
    if (!fieldSeat(state.seat) && events.includes('meditation-round') && !state.complete) {
      state.complete = true;
      state.stage = 4;
      events.push('complete');
    }
    return events;
  }

  function advanceClimb(dt, events) {
    timer += dt;
    if (state.mode === 'hang') {
      state.phase = Math.min(1, timer / MOTION.hangSeconds);
      if (state.phase === 1) {
        state.mode = 'climb';
        state.phase = timer = 0;
        events.push('climb');
      }
      return;
    }
    state.phase = Math.min(1, timer / MOTION.climbSeconds);
    const lift = smooth(Math.min(1, state.phase / 0.83));
    const tuck = smooth(Math.max(0, (state.phase - 0.48) / 0.52));
    state.y = ledge.y - MOTION.handHeight * (1 - lift);
    state.z = grabZ + (ledge.z - 0.72 - grabZ) * tuck;
    if (state.phase === 1) {
      state.mode = 'idle';
      state.stage = Math.max(state.stage, 3);
      setFloor(byId.get('ledge'));
      events.push('ridge', 'land');
    }
  }

  function tryGrab(nextX, nextZ, nextY, events) {
    if (!launchedByJump || launchedFrom !== 'wallRun' || state.stage < 2) return false;
    const frontFacing = Math.cos(state.yaw) > 0.74 && vz < 0;
    if (!frontFacing || Math.abs(nextX - ledge.x) > ledge.halfWidth) return false;
    const handY = nextY + MOTION.handHeight;
    if (handY < ledge.y - 0.04 || handY > ledge.y + 0.54) return false;
    if (nextZ < ledge.z || nextZ > ledge.z + 0.52) return false;
    const hasHeadroom = SURFACES.every(
      (s) =>
        s.id === 'ledge' ||
        !contains(s.polygon, nextX, ledge.z - 0.72, MOTION.radius) ||
        s.bottom >= ledge.y + MOTION.height ||
        s.heightAt(nextX, ledge.z - 0.72) <= ledge.y,
    );
    if (!hasHeadroom) return false;
    grabZ = ledge.z + 0.27;
    Object.assign(state, {
      x: nextX,
      y: ledge.y - MOTION.handHeight,
      z: grabZ,
      mode: 'hang',
      yaw: 0,
      phase: 0,
    });
    vx = vz = vy = kbX = kbZ = timer = 0;
    events.push('hang');
    return true;
  }

  // Resolve the horizontal capsule against tall faces even when the feet miss the top.
  function slideWalls(x, z, feet) {
    for (const s of WORLD_SURFACES) {
      // A soft cushion changes the contact height but is not the side of the room's foundation.
      const sideHeight = s === hallFloor ? HALL_ORIGIN.y : s.heightAt(x, z);
      if (sideHeight <= feet + 0.08 || s.bottom >= feet + MOTION.height) continue;
      if (!contains(s.polygon, x, z, MOTION.radius)) continue;
      let closest = -Infinity,
        nx = 0,
        nz = 0;
      for (let i = 0; i < s.polygon.length; i++) {
        const [ax, az] = s.polygon[i],
          [bx, bz] = s.polygon[(i + 1) % s.polygon.length];
        const length = Math.hypot(bx - ax, bz - az);
        const normalX = (az - bz) / length,
          normalZ = (bx - ax) / length;
        const distance = (x - ax) * normalX + (z - az) * normalZ;
        if (distance > closest) {
          closest = distance;
          nx = normalX;
          nz = normalZ;
        }
      }
      x += nx * (MOTION.radius - closest);
      z += nz * (MOTION.radius - closest);
    }
    return slideHallWalls(state.x, state.z, x, z);
  }

  function air(dt, events) {
    const nextY = state.y + vy * dt - 0.5 * MOTION.gravity * dt * dt;
    const [nextX, nextZ] = slideHallWalls(
      state.x,
      state.z,
      state.x + (vx + kbX) * dt,
      state.z + (vz + kbZ) * dt,
    );
    vy -= MOTION.gravity * dt;
    if (kbX !== 0 || kbZ !== 0) {
      const kbDecay = Math.exp(-10.5 * dt);
      kbX *= kbDecay;
      kbZ *= kbDecay;
      if (Math.hypot(kbX, kbZ) < 0.02) kbX = kbZ = 0;
    }
    if (tryGrab(nextX, nextZ, nextY, events)) return;
    const floor = vy <= 0 ? floorAt(nextX, nextZ, state.y + 0.005) : null;
    if (
      floor &&
      nextY <= floor.heightAt(nextX, nextZ) &&
      state.y >= floor.heightAt(nextX, nextZ) - 0.005
    ) {
      state.x = nextX;
      state.z = nextZ;
      state.mode = 'idle';
      if (launchedByJump && launchedFrom === 'takeoff' && floor.id === 'steppingStone')
        state.stage = Math.max(1, state.stage);
      if (
        state.stage >= 1 &&
        launchedByJump &&
        launchedFrom === 'steppingStone' &&
        floor.id === 'farBank'
      )
        state.stage = Math.max(2, state.stage);
      setFloor(floor);
      vx = vz = vy = 0;
      events.push('land');
      return;
    }
    [state.x, state.z] = slideWalls(nextX, nextZ, nextY);
    state.y = nextY;
    if (state.y < -0.35 && state.mode !== 'fall') {
      state.mode = 'fall';
      events.push('fall');
    }
    if (state.y < -1.55) recover(events);
  }

  function substep(dt, input, jump, events) {
    if (state.mode === 'hang' || state.mode === 'climb') return advanceClimb(dt, events);
    if (!grounded(state.mode)) return air(dt, events);

    const size = Math.hypot(input.x || 0, input.z || 0);
    const speed = input.sprint ? MOTION.sprint : MOTION.walk;
    const divisor = Math.max(1, size);
    vx = ((input.x || 0) * speed) / divisor;
    vz = ((input.z || 0) * speed) / divisor;
    if (size > 0.001) state.yaw = Math.atan2(-vx, -vz);
    if (jump) {
      launchedFrom = state.surfaceId;
      launchedByJump = true;
      state.mode = 'jump';
      state.phase = 0;
      vy = MOTION.jump;
      events.push('jump');
      return air(dt, events);
    }

    const [x, z] = slideWalls(state.x + (vx + kbX) * dt, state.z + (vz + kbZ) * dt, state.y);
    if (kbX !== 0 || kbZ !== 0) {
      const kbDecay = Math.exp(-10.5 * dt);
      kbX *= kbDecay;
      kbZ *= kbDecay;
      if (Math.hypot(kbX, kbZ) < 0.02) kbX = kbZ = 0;
    }
    const floor = floorAt(x, z, state.y + 0.1);
    state.x = x;
    state.z = z;
    if (floor) {
      state.mode = size > 0.001 ? (input.sprint ? 'sprint' : 'walk') : 'idle';
      setFloor(floor);
    } else {
      launchedFrom = state.surfaceId;
      launchedByJump = false;
      state.mode = 'fall';
      vy = 0;
      events.push('fall');
    }
  }

  function step(dt, input = {}) {
    if (state.mode === 'sit') return advanceSeat(dt);
    const events = [];
    let remaining = Math.min(0.1, Math.max(0, dt));
    let jump = Boolean(input.jump);
    while (remaining > 1e-7) {
      const slice = Math.min(remaining, MOTION.stepSeconds);
      substep(slice, input, jump, events);
      state.area = areaAt(state.x, state.z);
      jump = false;
      remaining -= slice;
    }
    return events;
  }

  return { state, get meditation() { return meditation; }, step, sit, stand, restart, nearby, impulse };
}
