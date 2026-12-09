import * as THREE from 'three';
import { COURTYARD_POLYGON, HALL_ORIGIN } from './hall-layout.js';
import { doorwayPlaque, hiwadabukiFallbackTexture, softContact } from './hall-textures.js';
import { Facets, mixColor, seededRandom } from './mesh.js';

const floorY = 1 - HALL_ORIGIN.y; // -4.4m local (= +1.0m world pier level)
const overlookRimY = 1.45 - HALL_ORIGIN.y; // -3.95m local (= +1.45m world bridge base)
const gorgeBaseY = -2.8 - HALL_ORIGIN.y; // -8.2m local (= -2.8m world ravine floor)
const roofCenterZ = -2.4;

const box = new THREE.BoxGeometry();
const postCyl = new THREE.CylinderGeometry(0.95, 1, 1, 12);
const boulder = new THREE.IcosahedronGeometry(1, 0);
const thinPlane = new THREE.PlaneGeometry(1, 1);

function gorgeFloorAt(x, z) {
  const flank = Math.min(1, Math.max(0, (Math.abs(x) - 5.5) / 17));
  const depth = Math.sin(x * 0.23 + z * 0.17) * 0.25;
  // Slopes subtly downward from the hall base (z=4) toward the ravine (z=16) and up on the far flanks.
  const slopeZ = z < 15 ? -0.45 * ((z - 4) / 11) : 0.35 * ((z - 15) / 9);
  return gorgeBaseY + flank * 1.45 + slopeZ + depth;
}

// Sweeping curved Kiyomizu-style yosemune-zukuri (hip roof) point in hall-local space.
function mainRoofPoint(face, u, t) {
  const width = 16.8 - 7.4 * t;
  const depth = 10.1 * (1 - t);
  const side = face % 2;
  const x = side ? width : width * u;
  const z = side ? -depth * u : depth;
  const turn = face < 2 ? 1 : -1;
  const corner = Math.pow(Math.abs(u), 3.6);
  const sweep = 0.68 * corner * (1 - t) + 0.24 * (side ? 1 : corner) * t;
  const y = 5.15 + 1.35 * t + 5.2 * t * t + sweep;
  return [x * turn, y, roofCenterZ + z * turn];
}

const lifted = (p, y) => [p[0], p[1] + y, p[2]];

function pushUvQuad(pos, uv, normSrc, a, b, c, d, ua, ub, uc, ud) {
  for (const [p, t] of [
    [a, ua],
    [b, ub],
    [c, uc],
    [a, ua],
    [c, uc],
    [d, ud],
  ]) {
    pos.push(p[0], p[1], p[2]);
    uv.push(t[0], t[1]);
  }
  normSrc.push(0);
}

export function addHiwadabukiRoofs(parent) {
  const roofMaterial = new THREE.MeshStandardMaterial({
    map: hiwadabukiFallbackTexture(),
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  // 1. Main sweeping hipped cypress-bark roof (yosemune-zukuri)
  const pos = [];
  const uv = [];
  const marker = [];
  const trim = new Facets();
  const random = seededRandom(91287);

  for (let face = 0; face < 4; face++) {
    const cols = face % 2 ? 22 : 34;
    const rows = 10;
    const isSide = face % 2 === 1;
    const uScale = isSide ? 2.2 : 3.8;
    for (let col = 0; col < cols; col++) {
      const lo = -1 + (2 * col) / cols;
      const hi = lo + 2 / cols;
      for (let row = 0; row < rows; row++) {
        const t0 = row / rows;
        const t1 = (row + 1) / rows;
        const lowerA = mainRoofPoint(face, lo, t0);
        const lowerB = mainRoofPoint(face, hi, t0);
        const upperB = mainRoofPoint(face, hi, t1);
        const upperA = mainRoofPoint(face, lo, t1);
        pushUvQuad(
          pos,
          uv,
          marker,
          lowerA,
          lowerB,
          upperB,
          upperA,
          [(col / cols) * uScale, t0 * 2.4],
          [((col + 1) / cols) * uScale, t0 * 2.4],
          [((col + 1) / cols) * uScale, t1 * 2.4],
          [(col / cols) * uScale, t1 * 2.4],
        );
      }

      // Thick layered cypress-bark eaves edge + dark double-tier rafters (futanoki).
      const a = mainRoofPoint(face, lo, 0);
      const b = mainRoofPoint(face, hi, 0);
      const soffitA = mainRoofPoint(face, lo, 0.19);
      const soffitB = mainRoofPoint(face, hi, 0.19);
      trim.quad(lifted(a, -0.42), lifted(b, -0.42), b, a, 0x3a2b22);
      trim.quad(lifted(a, -0.22), lifted(b, -0.22), b, a, 0x4b382c);
      trim.quad(
        lifted(a, -0.42),
        lifted(soffitA, -0.58),
        lifted(soffitB, -0.58),
        lifted(b, -0.42),
        0x36261d,
      );

      if (col % 2 === 0) {
        const mid = mainRoofPoint(face, (lo + hi) / 2, 0);
        const kick =
          face === 0 ? [0, 0.24] : face === 1 ? [0.24, 0] : face === 2 ? [0, -0.24] : [-0.24, 0];
        const inner = [mid[0] - kick[0] * 2.4, mid[1] - 0.34, mid[2] - kick[1] * 2.4];
        const end = [mid[0] + kick[0] * 0.7, mid[1] - 0.36, mid[2] + kick[1] * 0.7];
        trim.rod(inner, end, 0.085, 0.085, 0x5c4636, 6);
      }
    }

    // Diagonal hip ridges along the four corners of the bark roof.
    for (let n = 0; n < 12; n++) {
      const a = mainRoofPoint(face, -1, n / 12);
      const b = mainRoofPoint(face, -1, (n + 1) / 12);
      trim.rod(lifted(a, 0.09), lifted(b, 0.09), 0.17, 0.16, 0x332720, 8);
      trim.rod(lifted(a, 0.23), lifted(b, 0.23), 0.06, 0.055, 0x5f7b70, 6);
    }
  }

  // Grand verdigris-copper main ridge cap (omune) and end finials.
  for (let i = 0; i < 32; i++) {
    const left = mainRoofPoint(0, -1 + (2 * i) / 32, 1);
    const right = mainRoofPoint(0, -1 + (2 * (i + 1)) / 32, 1);
    trim.rod(lifted(left, 0.12), lifted(right, 0.12), 0.29, 0.29, 0x2d3834, 10);
    trim.rod(lifted(left, 0.35), lifted(right, 0.35), 0.16, 0.16, 0x5a7c70, 8);
  }
  for (const side of [-1, 1]) {
    const x = side * 9.4;
    const z = roofCenterZ;
    trim.rod([x - side * 0.55, 11.9, z], [x + side * 0.15, 12.15, z], 0.24, 0.2, 0x59796e, 8);
    trim.rod([x + side * 0.15, 12.15, z], [x + side * 0.42, 12.75, z], 0.2, 0.06, 0x678a7d, 8);
  }

  // 2. Symmetrical Left & Right Wing Gable Roofs (익랑 치도리하후/박공 지붕)
  for (const side of [-1, 1]) {
    const cx = side * 12.65;
    const halfSpan = 3.15;
    const zStart = 3.2;
    const zEnd = 11.45;
    const ridgeY = 7.35;
    const eaveY = 4.25;

    for (const s of [-1, 1]) {
      const stepsX = 8;
      const stepsZ = 8;
      const pt = (u, v) => {
        const curve = 0.26 * Math.pow(u, 2.2);
        const flare = 0.18 * Math.pow(Math.max(0, v - 0.55) / 0.45, 2);
        const x = cx + s * halfSpan * u;
        const z = zStart + (zEnd - zStart) * v;
        const y = ridgeY - (ridgeY - eaveY) * u + curve + flare;
        return [x, y, z];
      };
      for (let ix = 0; ix < stepsX; ix++) {
        const u0 = ix / stepsX;
        const u1 = (ix + 1) / stepsX;
        for (let iz = 0; iz < stepsZ; iz++) {
          const v0 = iz / stepsZ;
          const v1 = (iz + 1) / stepsZ;
          const a = pt(u0, v0);
          const b = pt(u1, v0);
          const c = pt(u1, v1);
          const d = pt(u0, v1);
          if (s > 0) pushUvQuad(pos, uv, marker, a, d, c, b, [v0 * 1.4, u0], [v1 * 1.4, u0], [v1 * 1.4, u1], [v0 * 1.4, u1]);
          else pushUvQuad(pos, uv, marker, a, b, c, d, [v0 * 1.4, u0], [v0 * 1.4, u1], [v1 * 1.4, u1], [v1 * 1.4, u0]);
        }
      }
      // Front curved dark timber bargeboard (hafuuita) & eaves bark thickness.
      for (let ix = 0; ix < stepsX; ix++) {
        const p0 = pt(ix / stepsX, 1);
        const p1 = pt((ix + 1) / stepsX, 1);
        trim.quad(lifted(p0, -0.34), lifted(p1, -0.34), p1, p0, 0x3b2c22);
        trim.quad(lifted(p0, -0.34), lifted(p1, -0.34), lifted(p1, -0.22), lifted(p0, -0.22), 0x5c4738);
      }
      const eaveA = pt(1, 0);
      const eaveB = pt(1, 1);
      trim.quad(lifted(eaveA, -0.3), lifted(eaveB, -0.3), eaveB, eaveA, 0x382920);
    }

    // Wing roof verdigris-copper ridge beam & recessed dark gable tympanum.
    trim.rod([cx, ridgeY + 0.14, zStart], [cx, ridgeY + 0.28, zEnd + 0.08], 0.18, 0.18, 0x2f3b37, 8);
    trim.rod([cx, ridgeY + 0.28, zStart], [cx, ridgeY + 0.41, zEnd + 0.14], 0.09, 0.09, 0x5c7f73, 6);
    const peak = [cx, ridgeY - 0.18, zEnd - 0.18];
    const gLeft = [cx - halfSpan + 0.18, eaveY - 0.08, zEnd - 0.18];
    const gRight = [cx + halfSpan - 0.18, eaveY - 0.08, zEnd - 0.18];
    trim.triangle(peak, gLeft, gRight, 0x2c2019);
    // Carved bronze gegyo pendant below the gable apex.
    trim.rod([cx, ridgeY - 0.22, zEnd - 0.05], [cx, ridgeY - 0.92, zEnd - 0.05], 0.11, 0.035, 0x628578, 6);
  }

  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  roofGeo.computeVertexNormals();
  const roofMesh = new THREE.Mesh(roofGeo, roofMaterial);
  roofMesh.name = '운림당 히와다부키 지붕';
  parent.add(roofMesh);

  const trimMesh = trim.mesh();
  trimMesh.name = '지붕 처마·용마루';
  parent.add(trimMesh);

  void random;
  return { roofMaterial };
}

function createStageDeckGeometry() {
  const pos = [];
  const uv = [];
  const marker = [];
  const rect = (x0, x1, z0, z1) => {
    const a = [x0, 0, z0];
    const b = [x1, 0, z0];
    const c = [x1, 0, z1];
    const d = [x0, 0, z1];
    const sx = 0.24;
    const sz = 0.24;
    pushUvQuad(pos, uv, marker, a, d, c, b, [x0 * sx, z0 * sz], [x0 * sx, z1 * sz], [x1 * sx, z1 * sz], [x1 * sx, z0 * sz]);
  };
  // Main cantilevered stage deck + left/right wing balconies.
  rect(-10.2, 10.2, 4.0, 13.0);
  rect(-15.2, -10.2, 4.0, 10.6);
  rect(10.2, 15.2, 4.0, 10.6);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

function addBalustradeRun(batch, m, x1, z1, x2, z2, yBase = 0, yEnd = yBase) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz);
  if (length < 0.2) return;
  const yaw = Math.atan2(dx, dz);
  const steps = Math.max(1, Math.round(length / 1.45));
  const midX = (x1 + x2) / 2;
  const midZ = (z1 + z2) / 2;
  const midY = (yBase + yEnd) / 2;
  const slope = Math.atan2(yEnd - yBase, length);
  const railLen = Math.hypot(length, yEnd - yBase);

  // Dark base sill, pale weathered hinoki middle rail, and top cylindrical handrail.
  batch.add(box, m.keyaki, midX, midY + 0.08, midZ, 0.14, 0.14, railLen, -slope, yaw, 0);
  batch.add(box, m.hinoki, midX, midY + 0.49, midZ, 0.085, 0.085, railLen, -slope, yaw, 0);
  batch.add(box, m.hinoki, midX, midY + 0.91, midZ, 0.125, 0.095, railLen + 0.08, -slope, yaw, 0);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = x1 + dx * t;
    const pz = z1 + dz * t;
    const py = yBase + (yEnd - yBase) * t;
    const endPost = i === 0 || i === steps;
    batch.add(
      box,
      m.hinoki,
      px,
      py + (endPost ? 0.52 : 0.46),
      pz,
      endPost ? 0.14 : 0.1,
      endPost ? 1.04 : 0.92,
      endPost ? 0.14 : 0.1,
    );
    if (endPost || i % 2 === 0) {
      // Verdigris-bronze giboshi onion-bud post cap.
      batch.add(postCyl, m.verdigris, px, py + (endPost ? 1.09 : 0.97), pz, 0.075, 0.14, 0.075);
      batch.add(boulder, m.bronze, px, py + (endPost ? 1.18 : 1.05), pz, 0.068, 0.09, 0.068);
    }
  }
}

export function addKakezukuriStage(parent, batch, m, stageMaterial) {
  const deck = new THREE.Mesh(createStageDeckGeometry(), stageMaterial);
  deck.name = '청운사 구름무대 마루';
  parent.add(deck);

  // Thick timber deck rim and cantilever under-stage corbels (hanegi).
  batch.add(box, m.keyaki, 0, -0.14, 13.0, 20.5, 0.28, 0.28);
  batch.add(box, m.keyaki, -12.7, -0.14, 10.6, 5.1, 0.28, 0.28);
  batch.add(box, m.keyaki, 12.7, -0.14, 10.6, 5.1, 0.28, 0.28);
  for (let x = -9.8; x <= 9.81; x += 1.4) {
    batch.add(box, m.cedar, x, -0.26, 8.6, 0.22, 0.28, 9.4);
  }
  for (const side of [-1, 1]) {
    for (let x = 10.6; x <= 14.9; x += 1.4) {
      batch.add(box, m.cedar, side * x, -0.26, 7.3, 0.22, 0.28, 6.7);
    }
  }

  // Towering 6-tier kakezukuri zelkova (keyaki) pillar grid plunging into the cliff gorge.
  const mainXs = [-9.6, -6.9, -4.2, -1.95, 1.95, 4.2, 6.9, 9.6];
  const mainZs = [6.4, 9.5, 12.65];
  const wingXs = [-14.7, -12.4, 12.4, 14.7];
  const wingZs = [6.5, 10.28];
  const hallUnderXs = [-11.1, -7.35, -3.65, 3.65, 7.35, 11.1];

  const allPillars = [];
  for (const x of mainXs) for (const z of mainZs) allPillars.push([x, z, 0.24]);
  for (const x of wingXs) for (const z of wingZs) allPillars.push([x, z, 0.23]);
  for (const x of hallUnderXs) allPillars.push([x, 4.0, 0.25]);

  for (const [x, z, radius] of allPillars) {
    const footY = gorgeFloorAt(x, z) - 0.15;
    const height = -0.08 - footY;
    batch.add(postCyl, m.keyaki, x, footY + height / 2, z, radius, height, radius);
    // Granite foundation plinth (soseki) beneath each keyaki column.
    batch.add(postCyl, m.stone, x, footY + 0.24, z, radius * 1.45, 0.48, radius * 1.45);
  }

  // Six horizontal tiers of interlocking nuki tie-beams (transverse & longitudinal with projecting pegs).
  const tiers = [-1.1, -2.25, -3.4, -4.55, -5.7, -6.85];
  for (const y of tiers) {
    // Transverse tie-beams across the main stage rows.
    for (const z of mainZs) {
      if (y > gorgeFloorAt(0, z) + 0.45) {
        batch.add(box, m.keyaki, 0, y, z, 20.1, 0.2, 0.14);
        for (const x of mainXs) {
          batch.add(box, m.cedar, x, y + 0.02, z + 0.15, 0.12, 0.12, 0.12);
        }
      }
    }
    // Transverse tie-beams on left and right wing substructures.
    for (const side of [-1, 1]) {
      for (const z of wingZs) {
        if (y > gorgeFloorAt(side * 12.6, z) + 0.45) {
          batch.add(box, m.keyaki, side * 12.6, y, z, 5.5, 0.19, 0.14);
        }
      }
    }
    // Longitudinal tie-beams connecting front-to-back rows.
    for (const x of mainXs) {
      if (y > gorgeFloorAt(x, 12.65) + 0.45) {
        batch.add(box, m.cedar, x, y + 0.14, 8.4, 0.14, 0.18, 9.2);
      }
    }
    for (const x of wingXs) {
      if (y > gorgeFloorAt(x, 10.28) + 0.45) {
        batch.add(box, m.cedar, x, y + 0.14, 7.3, 0.14, 0.18, 6.7);
      }
    }
  }

  // Pale weathered hinoki balustrades (goran) with bronze giboshi caps enclosing Cloud Stage & wings.
  addBalustradeRun(batch, m, -10.15, 12.92, -2.05, 12.92, 0, 0);
  addBalustradeRun(batch, m, 2.05, 12.92, 10.15, 12.92, 0, 0);
  addBalustradeRun(batch, m, -10.15, 10.52, -10.15, 12.92, 0, 0);
  addBalustradeRun(batch, m, 10.15, 10.52, 10.15, 12.92, 0, 0);
  addBalustradeRun(batch, m, -15.1, 10.52, -10.15, 10.52, 0, 0);
  addBalustradeRun(batch, m, 10.15, 10.52, 15.1, 10.52, 0, 0);
  addBalustradeRun(batch, m, -15.1, 4.0, -15.1, 10.52, 0, 0);
  addBalustradeRun(batch, m, 15.1, 4.0, 15.1, 10.52, 0, 0);

  // Wing pavilion dark keyaki columns & rear lattice screens supporting the wing gable roofs.
  for (const side of [-1, 1]) {
    for (const x of [side * 10.2, side * 14.85]) {
      for (const z of [4.0, 10.25]) {
        batch.add(postCyl, m.keyaki, x, 2.15, z, 0.21, 4.3, 0.21);
        batch.add(postCyl, m.stone, x, 0.08, z, 0.29, 0.16, 0.29);
      }
    }
    batch.add(box, m.keyaki, side * 12.55, 4.18, 7.2, 5.1, 0.28, 6.7);
    // Dark timber rear wall on each wing balcony (z = 4.0) connecting seamlessly to Unlimdang side walls.
    batch.add(box, m.keyaki, side * 13.1, 2.1, 4.0, 3.85, 4.2, 0.18);
    for (let lx = 11.4; lx <= 14.7; lx += 0.38) {
      batch.add(box, m.cedar, side * lx, 2.1, 4.11, 0.055, 3.9, 0.04);
    }
  }
}

function stoneLantern(ground, x, y, z) {
  ground.profile(
    x,
    y,
    z,
    [
      [0, 0.44, 0.44],
      [0.12, 0.45, 0.45],
      [0.2, 0.34, 0.34],
    ],
    8,
    0x7c7e74,
    Math.PI / 8,
  );
  ground.profile(
    x,
    y + 0.19,
    z,
    [
      [0, 0.3, 0.3],
      [0.18, 0.18, 0.18],
      [0.64, 0.15, 0.15],
      [0.76, 0.27, 0.27],
    ],
    8,
    0x8b8b7f,
  );
  ground.profile(
    x,
    y + 0.94,
    z,
    [
      [0, 0.38, 0.38],
      [0.14, 0.36, 0.36],
    ],
    6,
    0x7a7c72,
  );
  ground.profile(
    x,
    y + 1.08,
    z,
    [
      [0, 0.23, 0.23],
      [0.36, 0.23, 0.23],
    ],
    6,
    0xf2c87d,
  );
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * Math.PI) / 3;
    const dx = Math.cos(a) * 0.245;
    const dz = Math.sin(a) * 0.245;
    ground.rod([x + dx, y + 1.08, z + dz], [x + dx, y + 1.44, z + dz], 0.055, 0.055, 0x646a64, 5);
  }
  ground.profile(
    x,
    y + 1.43,
    z,
    [
      [0, 0.34, 0.34],
      [0.08, 0.48, 0.48],
      [0.2, 0.3, 0.3],
      [0.32, 0.12, 0.12],
    ],
    6,
    0x68726d,
  );
  ground.profile(
    x,
    y + 1.74,
    z,
    [
      [0, 0.09, 0.09],
      [0.1, 0.11, 0.11],
      [0.21, 0.02, 0.02],
    ],
    8,
    0x8c8d80,
  );
}

export function addPilgrimageBridgeAndOverlook(parent, batch, m) {
  // 1. Lower cliff overlook terrace (local z = 23..32 sloping smoothly to harbor pier y = -4.4).
  const localPolygon = COURTYARD_POLYGON.map(([x, z]) => [HALL_ORIGIN.x - x, HALL_ORIGIN.z - z]);
  const pos = [];
  const normOffset = localPolygon.length;
  const indices = [];
  const uv = [];
  const overlookHeight = (z) =>
    floorY + (overlookRimY - floorY) * Math.max(0, Math.min(1, (32 - z) / 9));

  for (const [x, z] of localPolygon) {
    pos.push(x, overlookHeight(z), z);
    uv.push(x / 3.2, z / 3.2);
  }
  for (let i = 1; i < normOffset - 1; i++) indices.push(0, i, i + 1);
  const terraceGeo = new THREE.BufferGeometry();
  terraceGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  terraceGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  terraceGeo.setIndex(indices);
  terraceGeo.computeVertexNormals();
  parent.add(
    new THREE.Mesh(
      terraceGeo,
      new THREE.MeshStandardMaterial({ color: 0x8d897b, roughness: 0.92, side: THREE.DoubleSide }),
    ),
  );

  // Retaining basalt wall beneath the overlook terrace & dry-stone parapet along the gorge rim.
  const wall = new Facets();
  const random = seededRandom(872);
  for (let i = 0; i < localPolygon.length; i++) {
    const a = localPolygon[i];
    const b = localPolygon[(i + 1) % localPolygon.length];
    if (a[1] === 32 && b[1] === 32) continue;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let j = 0, n = Math.max(1, Math.ceil(length / 1.1)); j < n; j++) {
      const x = a[0] + ((b[0] - a[0]) * j) / n;
      const z = a[1] + ((b[1] - a[1]) * j) / n;
      const X = a[0] + ((b[0] - a[0]) * (j + 1)) / n;
      const Z = a[1] + ((b[1] - a[1]) * (j + 1)) / n;
      const yA = overlookHeight(z);
      const yB = overlookHeight(Z);
      wall.quad(
        [x, yA, z],
        [X, yB, Z],
        [X, gorgeBaseY - 0.5, Z],
        [x, gorgeBaseY - 0.5, z],
        mixColor(0x474f4c, 0x6c7066, random()),
      );
    }
  }
  parent.add(wall.mesh());

  // Dry-stone cliff rim parapet (flanking the stair-bridge base at local z = 23.0).
  for (const side of [-1, 1]) {
    batch.add(box, m.stone, side * 5.45, overlookRimY + 0.35, 22.96, 6.7, 0.72, 0.24);
    batch.add(box, m.dark, side * 5.45, overlookRimY + 0.74, 22.96, 6.76, 0.09, 0.28);
  }

  // Flagstone path down the overlook terrace + twin stone lanterns + harbor signpost.
  for (let row = 0; row < 8; row++) {
    const z = 23.4 + row * 1.05;
    const y = overlookHeight(z) + 0.025;
    batch.add(
      box,
      m.stone,
      ((row % 2) - 0.5) * 0.2,
      y,
      z,
      2.7,
      0.06,
      0.86,
      0,
      ((row % 3) - 1) * 0.02,
      0,
    );
  }
  const lanternFacets = new Facets();
  for (const s of [-1, 1]) {
    stoneLantern(lanternFacets, s * 3.6, overlookHeight(25.4), 25.4);
  }
  parent.add(lanternFacets.mesh());

  const signX = -3.4;
  const signZ = 30.2;
  const signY = overlookHeight(signZ);
  batch.add(box, m.keyaki, signX, signY + 0.6, signZ, 0.12, 1.2, 0.14);
  batch.add(box, m.dark, signX, signY + 1.13, signZ, 0.98, 0.37, 0.11, 0, 0, 0.025);
  const mark = new THREE.Mesh(
    thinPlane,
    new THREE.MeshLambertMaterial({ map: doorwayPlaque('검은돌 포구') }),
  );
  mark.scale.set(0.96, 0.32, 1);
  mark.rotation.y = Math.PI;
  mark.position.set(signX, signY + 1.13, signZ - 0.061);
  parent.add(mark);

  // 2. Open-trestle timber & granite pilgrimage stair-bridge (local z = 13.0..23.0).
  const stepCount = 26;
  const zTop = 13.4;
  const zBot = 23.0;
  for (let i = 0; i < stepCount; i++) {
    const u = i / (stepCount - 1);
    const z = zTop + (zBot - zTop) * u;
    const y = 0 + (overlookRimY - 0) * u;
    batch.add(box, m.stone, 0, y - 0.06, z, 4.2, 0.14, 0.42);
    batch.add(box, m.hinoki, 0, y - 0.01, z + 0.17, 4.24, 0.05, 0.08);
  }
  // Flat top bridge landing (local z = 13.0..13.4) & inclined stringers + open trestle bents.
  batch.add(box, m.keyaki, 0, -0.07, 13.2, 4.3, 0.16, 0.52);
  const bridgeLen = Math.hypot(zBot - zTop, overlookRimY);
  const bridgePitch = Math.atan2(overlookRimY, zBot - zTop);
  for (const sx of [-2.05, 2.05]) {
    batch.add(
      box,
      m.keyaki,
      sx,
      overlookRimY / 2 - 0.24,
      (zTop + zBot) / 2,
      0.22,
      0.34,
      bridgeLen + 0.6,
      -bridgePitch,
      0,
      0,
    );
  }
  for (const bz of [16.0, 19.4]) {
    const u = (bz - zTop) / (zBot - zTop);
    const topY = overlookRimY * u - 0.22;
    const botY = gorgeFloorAt(0, bz) - 0.1;
    const h = topY - botY;
    for (const bx of [-1.95, 1.95]) {
      batch.add(postCyl, m.keyaki, bx, botY + h / 2, bz, 0.19, h, 0.19);
      batch.add(postCyl, m.stone, bx, botY + 0.2, bz, 0.28, 0.4, 0.28);
    }
    batch.add(box, m.keyaki, 0, topY - 0.15, bz, 4.2, 0.18, 0.16);
    if (h > 2.2) batch.add(box, m.cedar, 0, topY - 1.5, bz, 4.2, 0.16, 0.14);
  }
  addBalustradeRun(batch, m, -2.12, 12.92, -2.12, 23.0, 0, overlookRimY);
  addBalustradeRun(batch, m, 2.12, 12.92, 2.12, 23.0, 0, overlookRimY);
}

function autumnTree(parent, batch, m, x, z, size, palette, seed) {
  const random = seededRandom(seed);
  const y0 = gorgeFloorAt(x, z) - 0.2;
  const f = new Facets();
  const lean = (random() - 0.5) * 0.6;
  const mid = [x + lean * size * 0.35, y0 + size * 0.48, z + (random() - 0.5) * 0.4];
  const top = [x + lean * size * 0.7, y0 + size * 0.9, z + (random() - 0.5) * 0.5];
  f.rod([x, y0, z], mid, 0.08 * size, 0.05 * size, 0x45352b, 7);
  f.rod(mid, top, 0.05 * size, 0.02 * size, 0x4d3c30, 6);
  for (let b = 0; b < 5; b++) {
    const a = b * 1.26 + random() * 0.5;
    const h = 0.46 + (b / 5) * 0.42;
    const start = [
      x + lean * size * h * 0.7,
      y0 + size * h,
      z,
    ];
    const tip = [
      start[0] + Math.cos(a) * size * 0.45,
      start[1] + size * 0.12,
      start[2] + Math.sin(a) * size * 0.42,
    ];
    f.rod(start, tip, 0.032 * size, 0.012 * size, 0x48382d, 5);
    for (let k = 0; k < 3; k++) {
      const ca = a + k * 2.1;
      const color = palette[Math.floor(random() * palette.length)];
      batch.add(
        boulder,
        m.leaf,
        tip[0] + Math.cos(ca) * size * 0.14,
        tip[1] + (k % 2) * size * 0.09,
        tip[2] + Math.sin(ca) * size * 0.14,
        (0.26 + random() * 0.14) * size,
        (0.14 + random() * 0.06) * size,
        (0.26 + random() * 0.14) * size,
        0,
        ca,
        0,
        color,
      );
    }
  }
  parent.add(f.mesh());
}

export function addAutumnCliffGorge(parent, batch, m) {
  // Deep stepped cliff ravine terrain underneath the kakezukuri scaffolding and flanks.
  const terrain = new Facets();
  const random = seededRandom(2006);
  const cols = 18;
  const rows = 14;
  const xMin = -28;
  const xMax = 28;
  const zMin = 2.0;
  const zMax = 25.0;
  const grid = [];
  for (let iz = 0; iz <= rows; iz++) {
    const z = zMin + ((zMax - zMin) * iz) / rows;
    const row = [];
    for (let ix = 0; ix <= cols; ix++) {
      const x = xMin + ((xMax - xMin) * ix) / cols;
      row.push([x, gorgeFloorAt(x, z), z]);
    }
    grid.push(row);
  }
  const groundColors = [0x3d4a3c, 0x4b4b38, 0x564633, 0x35433b, 0x62503a];
  for (let iz = 0; iz < rows; iz++) {
    for (let ix = 0; ix < cols; ix++) {
      const c = mixColor(
        groundColors[Math.floor(random() * groundColors.length)],
        0x2e3b38,
        random() * 0.45,
      );
      terrain.quad(grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix], c);
    }
  }
  // Steep outer cliff boulders along left & right flanks.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const x = side * (14.5 + random() * 9.5);
      const z = 4.5 + i * 2.1;
      const y = gorgeFloorAt(x, z);
      batch.add(
        boulder,
        m.leaf,
        x,
        y + 0.6,
        z,
        2.6 + random() * 1.8,
        1.7 + random() * 1.2,
        2.4 + random() * 1.6,
        0,
        random() * 3,
        0,
        i % 2 ? 0x45514e : 0x555d53,
      );
    }
  }
  parent.add(terrain.mesh());

  // Translucent autumn valley mist deep beneath the stage pillars.
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xdce6df,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  for (const [x, z, w, d] of [
    [-6, 13.5, 22, 12],
    [7, 16.5, 22, 11],
  ]) {
    const mist = new THREE.Mesh(thinPlane, mistMat);
    mist.rotation.x = -Math.PI / 2;
    mist.position.set(x, gorgeBaseY + 1.45, z);
    mist.scale.set(w, d, 1);
    parent.add(mist);
  }

  // 2006 Kyoto autumn foliage: crimson/amber maples and dark mountain cedars framing the cliff stage.
  const maples = [0x9e3220, 0xc44924, 0xd88332, 0xcfa345, 0x87291d];
  const cedars = [0x334d3c, 0x455f45, 0x2c4236, 0x5c6f4a];
  const grove = [
    [-13.5, 16.5, 4.9, maples],
    [-10.4, 19.2, 4.4, maples],
    [-16.8, 12.8, 5.4, cedars],
    [-18.6, 17.5, 5.1, maples],
    [-14.2, 21.8, 4.1, cedars],
    [-7.6, 15.6, 3.8, maples],
    [-20.5, 8.2, 5.8, cedars],
    [-17.2, 5.4, 5.2, maples],
    [13.4, 16.2, 5.0, maples],
    [10.2, 19.0, 4.3, maples],
    [16.8, 13.0, 5.5, cedars],
    [18.8, 17.8, 5.0, maples],
    [14.4, 21.6, 4.2, cedars],
    [7.4, 15.8, 3.7, maples],
    [20.2, 8.4, 5.7, cedars],
    [17.4, 5.2, 5.1, maples],
    [-11.8, 25.5, 4.8, maples],
    [11.6, 25.2, 4.7, maples],
    [-13.6, 29.2, 4.6, cedars],
    [13.2, 29.5, 4.9, cedars],
  ];
  grove.forEach(([x, z, size, palette], index) => {
    autumnTree(parent, batch, m, x, z, size, palette, 3100 + index * 97);
  });
}

export function addTempleGrounds(parent, batch, m, stageMaterial) {
  addKakezukuriStage(parent, batch, m, stageMaterial);
  addPilgrimageBridgeAndOverlook(parent, batch, m);
  addAutumnCliffGorge(parent, batch, m);
}
