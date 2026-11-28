import * as THREE from 'three';
import { COURTYARD_POLYGON, HALL_ORIGIN } from './hall-layout.js';
import { doorwayPlaque, softContact } from './hall-textures.js';
import { Facets, mixColor, seededRandom } from './mesh.js';

const roofCenter = -3.5;
const floorY = 1 - HALL_ORIGIN.y;
const roundBlock = new THREE.CylinderGeometry(1, 1, 1, 8);
const box = new THREE.BoxGeometry();
const boulder = new THREE.IcosahedronGeometry(1, 0);
const thinPlane = new THREE.PlaneGeometry(1, 1);
const chalk = 0xa8a38d;

// Curved slopes and hip ridges meet at the same ridge endpoints on all four faces.
function roofPoint(face, u, t) {
  const width = 13.65 - 5.93 * t;
  const depth = 10.15 * (1 - t);
  const side = face % 2;
  const x = side ? width : width * u;
  const z = side ? -depth * u : depth;
  const turn = face < 2 ? 1 : -1;
  const corner = Math.pow(Math.abs(u), 4.2);
  const sweep = 0.55 * corner * (1 - t) + 0.24 * (side ? 1 : corner) * t;
  const y = 5.97 + 0.65 * t + 2.92 * t * t + sweep;
  return [x * turn, y, roofCenter + z * turn];
}
const lifted = (p, y) => [p[0], p[1] + y, p[2]];

export function addTileRoof(parent) {
  const roof = new Facets();
  const random = seededRandom(91287);
  const tiles = [0x41494c, 0x505b60, 0x586467, 0x50595b, 0x475257];
  for (let face = 0; face < 4; face++) {
    const cols = face % 2 ? 38 : 58,
      rows = 14;
    for (let col = 0; col < cols; col++) {
      const lo = -1 + (2 * col) / cols,
        hi = lo + 2 / cols;
      for (let row = 0; row < rows; row++) {
        const t0 = row / rows,
          t1 = (row + 1) / rows;
        const lowerA = roofPoint(face, lo, t0),
          lowerB = roofPoint(face, hi, t0);
        const upperB = roofPoint(face, hi, t1),
          upperA = roofPoint(face, lo, t1);
        const shade = tiles[Math.floor(random() * tiles.length)];
        roof.quad(lowerA, lowerB, upperB, upperA, shade);
        const step = 0.23 / cols;
        const ridge = roofPoint(face, lo + step * 0.62, t0);
        const ridgeEnd = roofPoint(face, lo + step * 0.62, t1);
        const thickness = 0.072 * (face % 2 ? 1 - t0 : 1);
        roof.quad(lowerA, lifted(ridge, thickness), lifted(ridgeEnd, thickness), upperA, 0x687278);
        roof.quad(
          lifted(ridge, thickness),
          roofPoint(face, lo + 2 * step, t0),
          roofPoint(face, lo + 2 * step, t1),
          lifted(ridgeEnd, thickness),
          0x3c464a,
        );
        if (row > 0 && row % 2 === 0) {
          roof.quad(lowerA, lowerB, lifted(lowerB, 0.026), lifted(lowerA, 0.026), 0x343d40);
        }
      }
      const a = roofPoint(face, lo, 0),
        b = roofPoint(face, hi, 0);
      const soffitA = roofPoint(face, lo, 0.2),
        soffitB = roofPoint(face, hi, 0.2);
      roof.quad(
        lifted(a, -0.28),
        lifted(soffitA, -0.45),
        lifted(soffitB, -0.45),
        lifted(b, -0.28),
        0x65503f,
      );
      roof.quad(lifted(a, -0.17), lifted(b, -0.17), b, a, 0x4b4840);
      roof.quad(lifted(a, -0.29), lifted(b, -0.29), lifted(b, -0.17), lifted(a, -0.17), 0x793e30);
      const mid = roofPoint(face, (lo + hi) / 2, 0);
      const kick =
        face === 0 ? [0, 0.17] : face === 1 ? [0.17, 0] : face === 2 ? [0, -0.17] : [-0.17, 0];
      const inner = [mid[0] - kick[0] * 1.8, mid[1] - 0.21, mid[2] - kick[1] * 1.8];
      const end = [mid[0] + kick[0], mid[1] - 0.19, mid[2] + kick[1]];
      roof.rod(inner, end, 0.088, 0.092, col % 3 === 0 ? 0xa09883 : 0x8f8977, 8);
    }
    // Stacked charcoal hip tiles with a narrow sunlit strip on the outer roll.
    for (let n = 0; n < 14; n++) {
      const a = roofPoint(face, -1, n / 14),
        b = roofPoint(face, -1, (n + 1) / 14);
      roof.rod(lifted(a, 0.09), lifted(b, 0.09), 0.145, 0.14, 0x404b50, 8);
      roof.rod(lifted(a, 0.217), lifted(b, 0.217), 0.052, 0.045, 0x9aa49c, 7);
    }
  }
  for (let i = 0; i < 36; i++) {
    const left = roofPoint(0, -1 + (2 * i) / 36, 1),
      right = roofPoint(0, -1 + (2 * (i + 1)) / 36, 1);
    roof.rod(lifted(left, 0.085), lifted(right, 0.085), 0.22, 0.22, 0x39464c, 10);
    roof.rod(lifted(left, 0.23), lifted(right, 0.23), 0.11, 0.12, 0x899595, 9);
  }
  for (const side of [-1, 1]) {
    const x = side * 7.72,
      z = roofCenter;
    const tip = [x + side * 0.28, 10.57, z];
    roof.rod([x - side * 0.5, 9.89, z], [x + side * 0.08, 10.03, z], 0.2, 0.18, 0x53646a, 9);
    roof.rod([x + side * 0.08, 10.03, z], tip, 0.18, 0.052, 0x57696c, 8);
  }
  const mesh = roof.mesh();
  mesh.name = '청연당 기와지붕';
  parent.add(mesh);
}

function gravelTexture() {
  const surface = document.createElement('canvas');
  surface.width = surface.height = 384;
  const c = surface.getContext('2d'),
    random = seededRandom(6142);
  c.fillStyle = '#b8a88c';
  c.fillRect(0, 0, 384, 384);
  for (let i = 0; i < 170; i++) {
    const x = random() * 384,
      y = random() * 384,
      radius = 4 + random() * 18;
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, i % 2 ? 'rgba(121,105,77,.14)' : 'rgba(239,226,188,.17)');
    g.addColorStop(1, 'rgba(150,130,100,0)');
    c.fillStyle = g;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  for (let i = 0; i < 8200; i++) {
    const r = random();
    c.fillStyle = i % 3 ? 'rgba(105,88,68,.12)' : 'rgba(253,239,200,.27)';
    c.fillRect(random() * 384, random() * 384, 0.45 + r * 2, 0.41 + r);
  }
  const map = new THREE.CanvasTexture(surface);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

// Keep the top, retaining wall and wooden pier at the exact heights used by the controller.
function shore(parent, localPolygon) {
  const pos = [],
    uv = [],
    index = [];
  const apron = [
    [-12.6, 5.2],
    [-13, -9.6],
    [-9.1, -14.8],
    [-2.6, -15.8],
    [7.8, -15.0],
    [12.9, -11],
    [12.6, 5.2],
  ];
  const points = localPolygon;
  function addTop(outline) {
    const offset = pos.length / 3;
    for (const [x, z] of outline) {
      pos.push(x, floorY, z);
      uv.push(x / 3.3, z / 3.3);
    }
    for (let i = 1; i < outline.length - 1; i++) index.push(offset, offset + i, offset + i + 1);
  }
  addTop(points);
  addTop(apron);
  const sand = new THREE.BufferGeometry();
  sand.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sand.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  sand.setIndex(index);
  sand.computeVertexNormals();
  parent.add(
    new THREE.Mesh(
      sand,
      new THREE.MeshLambertMaterial({ map: gravelTexture(), side: THREE.DoubleSide }),
    ),
  );
  const wall = new Facets(),
    random = seededRandom(872);
  for (const poly of [points, apron]) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      if (a[1] === 5.2 && b[1] === 5.2) continue;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let j = 0, n = Math.max(1, Math.ceil(length / 0.92)); j < n; j++) {
        const x = a[0] + ((b[0] - a[0]) * j) / n,
          z = a[1] + ((b[1] - a[1]) * j) / n;
        const X = a[0] + ((b[0] - a[0]) * (j + 1)) / n,
          Z = a[1] + ((b[1] - a[1]) * (j + 1)) / n;
        const lip = floorY - 0.21;
        wall.quad(
          [x, floorY, z],
          [X, floorY, Z],
          [X, lip, Z],
          [x, lip, z],
          mixColor(0x7c705b, 0xa69a7c, random()),
        );
        wall.quad(
          [x, lip, z],
          [X, lip, Z],
          [X, -2.6, Z],
          [x, -2.6, z],
          mixColor(0x485455, 0x747a70, random()),
        );
      }
    }
  }
  parent.add(wall.mesh());
}

function stoneLantern(ground, x, z) {
  const y = floorY;
  ground.profile(
    x,
    y,
    z,
    [
      [0, 0.48, 0.48],
      [0.09, 0.49, 0.49],
      [0.15, 0.39, 0.39],
      [0.23, 0.34, 0.34],
    ],
    8,
    0x929383,
    Math.PI / 8,
  );
  ground.profile(
    x,
    y + 0.21,
    z,
    [
      [0, 0.33, 0.33],
      [0.12, 0.27, 0.27],
      [0.19, 0.2, 0.2],
      [0.6, 0.16, 0.16],
      [0.69, 0.23, 0.23],
      [0.75, 0.34, 0.34],
    ],
    8,
    chalk,
  );
  ground.profile(
    x,
    y + 0.94,
    z,
    [
      [0, 0.39, 0.39],
      [0.1, 0.39, 0.39],
      [0.16, 0.29, 0.29],
    ],
    6,
    0x909082,
  );
  ground.profile(
    x,
    y + 1.1,
    z,
    [
      [0, 0.25, 0.25],
      [0.37, 0.25, 0.25],
    ],
    6,
    0xe6bf83,
  );
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * Math.PI) / 3,
      dx = Math.cos(a) * 0.265,
      dz = Math.sin(a) * 0.265;
    ground.rod([x + dx, y + 1.1, z + dz], [x + dx, y + 1.48, z + dz], 0.062, 0.063, 0x777f79, 5);
  }
  ground.profile(
    x,
    y + 1.46,
    z,
    [
      [0, 0.35, 0.35],
      [0.06, 0.49, 0.49],
      [0.1, 0.5, 0.5],
      [0.22, 0.3, 0.3],
      [0.31, 0.17, 0.17],
    ],
    6,
    0x75817b,
  );
  ground.profile(
    x,
    y + 1.76,
    z,
    [
      [0, 0.095, 0.095],
      [0.08, 0.12, 0.12],
      [0.14, 0.075, 0.075],
      [0.23, 0.022, 0.022],
    ],
    8,
    0x98998a,
  );
}

function pine(batch, m, x, z, size, turn) {
  const f = new Facets(),
    random = seededRandom(Math.round((x + 25) * 163));
  const origin = new THREE.Vector3(x, floorY, z);
  const stem = (at) => [
    origin.x + turn * 0.74 * at * size,
    origin.y + at * size,
    origin.z + Math.sin(at * 3) * size * 0.19,
  ];
  const low = stem(0),
    mid = stem(0.51),
    top = stem(0.9);
  f.rod(low, mid, 0.07 * size, 0.043 * size, 0x615547, 8);
  f.rod(mid, top, 0.049 * size, 0.016 * size, 0x685b4b, 7);
  for (let i = 0; i < 6; i++) {
    const k = i / 5,
      h = 0.38 + k * 0.47,
      at = stem(h),
      a = i * 2.4 + turn * 0.6;
    const tip = [
      at[0] + Math.cos(a) * size * (0.56 - k * 0.35),
      at[1] + size * 0.1,
      at[2] + Math.sin(a) * size * (0.42 - k * 0.17),
    ];
    f.rod(at, tip, 0.038 * size, 0.012 * size, 0x594e42, 6);
    for (let j = 0; j < 4; j++) {
      const angle = j * 1.54;
      batch.add(
        boulder,
        m.leaf,
        tip[0] + Math.cos(angle) * size * 0.14,
        tip[1] + (j % 2) * size * 0.08,
        tip[2] + Math.sin(angle) * size * 0.13,
        (0.21 + random() * 0.15) * size,
        (0.1 + random() * 0.045) * size,
        (0.22 + random() * 0.1) * size,
        0,
        angle,
        0,
        j % 3 ? 0x47644f : 0x657c59,
      );
    }
  }
  return f.mesh();
}

export function addTempleGrounds(parent, batch, m) {
  const polygon = COURTYARD_POLYGON.map(([x, z]) => [HALL_ORIGIN.x - x, HALL_ORIGIN.z - z]);
  shore(parent, polygon);
  const ground = new Facets(),
    random = seededRandom(13992);
  const clay = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const shadow = new THREE.MeshBasicMaterial({
    map: softContact(),
    transparent: true,
    opacity: 0.79,
    depthWrite: false,
  });
  batch.add(thinPlane, shadow, 0, floorY + 0.006, 5.61, 24, 3.9, 1, -Math.PI / 2);
  for (const side of [-1, 1]) {
    const x = side * 4.6,
      z = HALL_ORIGIN.z - 28.7;
    batch.add(thinPlane, shadow, x, floorY + 0.009, z, 1.57, 1.46, 1, -Math.PI / 2);
    batch.add(
      thinPlane,
      shadow,
      x - 0.77,
      floorY + 0.006,
      z + 0.23,
      3.03,
      0.91,
      1,
      -Math.PI / 2,
      0,
      0.26,
    );
  }
  // Split across stones so the main axis is visible below the gates and in the opposite direction.
  for (let row = 0; row < 16; row++) {
    const z = 7.55 + row * 1.04;
    const mid = ((row % 3) - 1) * 0.25 + Math.sin(row * 0.59) * 0.13;
    for (const [lo, hi] of [
      [-1.72, mid - 0.026],
      [mid + 0.026, 1.72],
    ]) {
      const c = mixColor(0x92968b, 0xbcb8a3, random());
      const floor = floorY + 0.027,
        bevel = 0.05 + random() * 0.07;
      const pts = [
        [lo + 0.046, z - 0.458],
        [lo + 0.016, z + 0.46 - bevel],
        [lo + bevel, z + 0.484],
        [hi - bevel, z + 0.483],
        [hi - 0.015, z + 0.4],
        [hi - 0.027, z - 0.464 + bevel],
        [hi - bevel, z - 0.477],
      ];
      for (let i = 1; i < pts.length - 1; i++)
        ground.triangle(
          [pts[0][0], floor, pts[0][1]],
          [pts[i][0], floor, pts[i][1]],
          [pts[i + 1][0], floor, pts[i + 1][1]],
          c,
        );
      for (let i = 0; i < pts.length; i++) {
        const [x, zz] = pts[i],
          [X, Z] = pts[(i + 1) % pts.length];
        ground.quad([x, floor, zz], [X, floor, Z], [X, floorY, Z], [x, floorY, zz], 0x716f60);
      }
    }
  }
  // Four broad granite treads end flush with the wood floor at local z=5.2.
  for (let step = 0; step < 4; step++) {
    const z = 5.2 + step * 0.5,
      top = -step * 0.13 - 0.035,
      b = top - 0.135;
    batch.add(
      box,
      clay,
      0,
      (top + b) / 2,
      z + 0.25,
      6.6,
      top - b,
      0.5,
      0,
      0,
      0,
      step % 2 ? 0xaba896 : 0xb4ae98,
    );
    batch.add(box, clay, 0, b + 0.033, z + 0.497, 6.6, 0.047, 0.012, 0, 0, 0, 0x8e8f7f);
    for (const x of [-1.67, -0.16, 1.63])
      batch.add(
        box,
        clay,
        x + (step % 2) * 0.51,
        top + 0.001,
        z + 0.24,
        0.011,
        0.002,
        0.48,
        0,
        0,
        0,
        0x928c7c,
      );
  }
  for (const s of [-1, 1]) stoneLantern(ground, s * 4.6, 38 - 28.7);
  const localMats = { ...m, leaf: clay };
  for (const [x, z, size, turn] of [
    [-13.65, 11, 5.65, -1],
    [13.76, 16, 5.7, 1],
    [-16.3, 3, 5.9, -1],
    [16.7, -4.2, 6.4, 1],
    [-9.5, -20.2, 4.2, -1],
    [7.8, -21.3, 6.1, 1],
  ]) {
    // Mossy basalt roots supply their own small patch of dry land outside the formal yard.
    batch.add(boulder, clay, x, floorY - 0.8, z, 2.45, 1.18, 2.52, 0, random(), 0, 0x626f61);
    batch.add(boulder, clay, x, floorY - 0.13, z, 1.37, 0.35, 1.3, 0, random(), 0, 0x7c885f);
    parent.add(pine(batch, localMats, x, z, size, turn));
  }
  // Dry-stone coping follows each shore edge; the pier meets an unobstructed opening.
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i],
      b = polygon[(i + 1) % polygon.length];
    if (a[1] === b[1]) continue;
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      length = Math.hypot(dx, dz);
    const outX = -dz / length,
      outZ = dx / length,
      n = Math.max(1, Math.ceil(length / 0.85));
    for (let j = 0; j < n; j++) {
      const r = (j + 0.5) / n,
        x = a[0] + dx * r + outX * 0.33,
        z = a[1] + dz * r + outZ * 0.33;
      batch.add(
        boulder,
        clay,
        x,
        floorY + 0.18,
        z,
        0.57,
        0.34,
        0.56,
        0,
        random() * 3,
        0,
        j % 2 ? 0x737b70 : 0x8c8c79,
      );
      if (j % 4 !== 1)
        batch.add(
          boulder,
          clay,
          x + outX * 0.03,
          floorY + 0.47,
          z,
          0.39,
          0.21,
          0.41,
          0,
          random() * 2,
          0,
          0x8b9279,
        );
    }
  }
  const signX = -3.55,
    signZ = 38 - 18.5;
  batch.add(box, m.wood, signX, floorY + 0.6, signZ, 0.12, 1.2, 0.14);
  batch.add(box, m.dark, signX, floorY + 1.13, signZ, 0.98, 0.37, 0.11, 0, 0, 0.025);
  const mark = new THREE.Mesh(
    thinPlane,
    new THREE.MeshLambertMaterial({ map: doorwayPlaque('검은돌 포구') }),
  );
  mark.scale.set(0.96, 0.32, 1);
  mark.rotation.y = Math.PI;
  mark.position.set(signX, floorY + 1.13, signZ - 0.061);
  parent.add(mark);
  parent.add(ground.mesh());
}
