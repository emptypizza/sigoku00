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

const byId = new Map(SURFACES.map((item) => [item.id, item]));
const ledge = { x: 0, y: 6.54, z: -111, halfWidth: 1.68 };
const seats = [-0.9, 0.9].map((x) => ({ x, y: byId.get('summit').heightAt(x, -176), z: -176 }));
export const LANDMARKS = {
  spawn: { x: 0, y: 1, z: 9 },
  mentor: { x: -2, y: byId.get('harbor').heightAt(-2, -4), z: -4 },
  ledge,
  seats,
};

// All polygons wind clockwise in the x/z plane. Edge slack is in world units.
function contains(polygon, x, z, slack = 0) {
  return polygon.every(([ax, az], i) => {
    const [bx, bz] = polygon[(i + 1) % polygon.length];
    return (bx - ax) * (z - az) - (bz - az) * (x - ax) <= slack * Math.hypot(bx - ax, bz - az) + 1e-7;
  });
}

function floorAt(x, z, maxY) {
  return SURFACES.find((s) => contains(s.polygon, x, z) && s.heightAt(x, z) <= maxY);
}

function checkpointFor(surface) {
  return { x: 0, z: surface.safeZ, y: surface.heightAt(0, surface.safeZ), surfaceId: surface.id };
}

function spawnState() {
  return {
    ...LANDMARKS.spawn,
    yaw: 0,
    mode: 'idle',
    stage: 0,
    surfaceId: 'pier',
    material: 'wood',
    phase: 0,
    breath: 0,
    cycles: 0,
    complete: false,
    falls: 0,
    checkpoint: checkpointFor(SURFACES[0]),
    seat: null,
  };
}

const grounded = (mode) => mode === 'idle' || mode === 'walk' || mode === 'sprint';
const smooth = (t) => t * t * (3 - 2 * t);

export function createRunner() {
  const state = spawnState();
  let vx = 0,
    vz = 0,
    vy = 0,
    timer = 0,
    grabZ = 0;
  let launchedFrom = null,
    launchedByJump = false;

  function restart() {
    Object.assign(state, spawnState());
    vx = vz = vy = timer = 0;
    launchedFrom = null;
    launchedByJump = false;
  }

  function nearby() {
    if (state.mode === 'sit') return 'stand';
    if (!grounded(state.mode)) return null;
    if (state.stage >= 3 && LANDMARKS.seats.some((p) => Math.hypot(state.x - p.x, state.z - p.z) <= 3.1))
      return 'sit';
    if (Math.hypot(state.x - LANDMARKS.mentor.x, state.z - LANDMARKS.mentor.z) <= 3.2) return 'talk';
    return null;
  }

  function sit(seatIndex = 0) {
    const seat = LANDMARKS.seats[seatIndex];
    if (!seat || nearby() !== 'sit') return false;
    Object.assign(state, seat, {
      seat: seatIndex,
      yaw: Math.PI,
      mode: 'sit',
      phase: 0,
      breath: 0,
      cycles: 0,
    });
    timer = vx = vz = vy = 0;
    return true;
  }

  function stand() {
    if (state.mode !== 'sit') return false;
    Object.assign(state, { seat: null, mode: 'idle', phase: 0, breath: 0, cycles: 0 });
    timer = 0;
    return true;
  }

  function setFloor(floor) {
    state.surfaceId = floor.id;
    state.material = floor.material;
    state.y = floor.heightAt(state.x, state.z);
    if (state.checkpoint.surfaceId !== floor.id) state.checkpoint = checkpointFor(floor);
  }

  function recover(events) {
    const checkpoint = state.checkpoint;
    Object.assign(state, {
      x: checkpoint.x,
      y: checkpoint.y,
      z: checkpoint.z,
      yaw: 0,
      mode: 'idle',
      phase: 0,
      falls: state.falls + 1,
    });
    setFloor(byId.get(checkpoint.surfaceId));
    timer = vx = vz = vy = 0;
    events.push('respawn');
  }

  function advanceSeat(dt, events) {
    timer += dt;
    const t = timer / MOTION.breathSeconds;
    state.phase = t % 1;
    state.breath = 0.5 - 0.5 * Math.cos(2 * Math.PI * state.phase);
    const cycles = Math.min(3, Math.floor(t));
    if (cycles > state.cycles) {
      state.cycles = cycles;
      events.push('breath');
      if (cycles === 3 && !state.complete) {
        state.complete = true;
        state.stage = 4;
        events.push('complete');
      }
    }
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
    vx = vz = vy = timer = 0;
    events.push('hang');
    return true;
  }

  // Resolve the horizontal capsule against tall faces even when the feet miss the top.
  function slideWalls(x, z, feet) {
    for (const s of SURFACES) {
      if (s.heightAt(x, z) <= feet + 0.08 || s.bottom >= feet + MOTION.height) continue;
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
    return [x, z];
  }

  function air(dt, events) {
    const nextX = state.x + vx * dt,
      nextZ = state.z + vz * dt;
    const nextY = state.y + vy * dt - 0.5 * MOTION.gravity * dt * dt;
    vy -= MOTION.gravity * dt;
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
    if (state.mode === 'sit') return advanceSeat(dt, events);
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

    const [x, z] = slideWalls(state.x + vx * dt, state.z + vz * dt, state.y);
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
    const events = [];
    let remaining = Math.min(0.1, Math.max(0, dt));
    let jump = Boolean(input.jump);
    while (remaining > 1e-7) {
      const slice = Math.min(remaining, MOTION.stepSeconds);
      substep(slice, input, jump, events);
      jump = false;
      remaining -= slice;
    }
    return events;
  }

  return { state, step, sit, stand, restart, nearby };
}
