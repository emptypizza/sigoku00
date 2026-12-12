import * as THREE from 'three';
import { SURFACES, LANDMARKS, FIELD_CUSHIONS } from '../course.js';
import { Facets, seededRandom, mixColor } from './mesh.js';

const SEA = -0.72,
  TAU = 2 * Math.PI;
export { SEA };
const basalt = [0x3b5354, 0x4a5b5b, 0x566762, 0x344b51, 0x61706a];
const bark = [0x514f43, 0x605546, 0x6e604e, 0x4d5146];
const grassPalette = [0x647e55, 0x849455, 0x9f9d65, 0x839368, 0x5e7856];

function layerColor(palette, rand) {
  return palette[Math.floor(rand() * palette.length)];
}
function ranges(poly, z) {
  const xs = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    if (z < Math.min(a[1], b[1]) - 1e-6 || z > Math.max(a[1], b[1]) + 1e-6) continue;
    if (a[1] === b[1]) xs.push(a[0], b[0]);
    else xs.push(a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]));
  }
  return [Math.min(...xs), Math.max(...xs)];
}
function topColor(s, x, z, rand) {
  const ridge = s.id === 'ridge',
    earth = s.material === 'earth';
  const stripe = x - Math.sin(z * 0.11) * 0.9 - Math.sin(z * 0.34) * 0.24;
  const grass = Math.min(1, Math.max(0, (Math.abs(stripe) - 1.25) * 0.72 + rand() * 0.33));
  const earthBase = mixColor(ridge ? 0x99916c : 0xb09c73, ridge ? 0x748363 : 0x7d8c64, grass);
  const stoneBase = mixColor(0x838c80, 0x6e7d74, Math.sin(x * 0.7 + z * 0.48) * 0.48 + 0.45);
  return (earth ? earthBase : stoneBase).multiplyScalar(0.92 + rand() * 0.095);
}

function ground(batch, s, rand) {
  const zs = Array.from(new Set(s.polygon.map((p) => p[1]))).sort((a, b) => a - b);
  const rows = [];
  const columns = 15;
  for (let i = 0; i < zs.length - 1; i++) {
    const count = Math.ceil((zs[i + 1] - zs[i]) / 1.14);
    for (let j = 0; j < count; j++) rows.push(zs[i] + ((zs[i + 1] - zs[i]) * j) / count);
  }
  rows.push(zs.at(-1));
  const points = rows.map((z, r) => {
    const [left, right] = ranges(s.polygon, z);
    return Array.from({ length: columns + 1 }, (_, i) => {
      const dz =
        i > 0 && i < columns && r > 0 && r < rows.length - 1
          ? (rand() - 0.5) * Math.min(rows[r] - rows[r - 1], rows[r + 1] - rows[r]) * 0.4
          : 0;
      const x =
        left + ((right - left) * (i + (i > 0 && i < columns ? (rand() - 0.5) * 0.4 : 0))) / columns;
      return [x, s.heightAt(x, z + dz), z + dz];
    });
  });
  for (let j = 0; j < points.length - 1; j++)
    for (let i = 0; i < columns; i++) {
      const a = points[j][i],
        b = points[j][i + 1],
        c = points[j + 1][i + 1],
        d = points[j + 1][i];
      batch.triangle(a, d, b, topColor(s, (a[0] + d[0] + b[0]) / 3, (a[2] + d[2] + b[2]) / 3, rand));
      batch.triangle(b, d, c, topColor(s, (b[0] + d[0] + c[0]) / 3, (b[2] + d[2] + c[2]) / 3, rand));
    }
  for (let i = 0; i < s.polygon.length; i++) {
    const [ax, az] = s.polygon[i],
      [bx, bz] = s.polygon[(i + 1) % s.polygon.length],
      dx = bx - ax,
      dz = bz - az;
    const length = Math.hypot(dx, dz),
      n = Math.ceil(length / 1.3);
    for (let j = 0; j < n; j++) {
      const point = (u) => [ax + dx * u, az + dz * u];
      const [x, z] = point(j / n),
        [X, Z] = point((j + 1) / n);
      const y = s.heightAt(x, z),
        Y = s.heightAt(X, Z);
      const groundShade = s.material === 'earth' ? 0x666e57 : 0x69756b;
      batch.quad([x, y, z], [X, Y, Z], [X, Y - 0.21, Z], [x, y - 0.21, z], groundShade);
      const lip = Math.min(0.32, length * 0.09),
        outward = [(-dz / length) * lip, (dx / length) * lip];
      // Keep the grab face and water gaps flush with the collision outline.
      const vertical = Math.abs(dz) < 0.01 || s.id === 'ledge' || s.id === 'steppingStone';
      const [ox, oz] = vertical ? [0, 0] : outward;
      const top = [x, y - 0.21, z],
        Top = [X, Y - 0.21, Z],
        mid = [x + ox, y * 0.42 - 0.43, z + oz],
        Mid = [X + ox, Y * 0.42 - 0.43, Z + oz];
      const shade = layerColor(basalt, rand);
      batch.quad(top, Top, Mid, mid, shade);
      batch.quad(mid, Mid, [X, -3.3, Z], [x, -3.3, z], mixColor(shade, 0x304c50, 0.48));
      if (j % 3 === 0) {
        const k = 0.11 + rand() * 0.27;
        batch.triangle(
          [x + ox * 0.5, y - 0.25, z + oz * 0.5],
          [x + (X - x) * k, y - 0.25, z + (Z - z) * k],
          [x + ox * 1.02, y * 0.42, z + oz * 1.02],
          0x445756,
        );
      }
    }
  }
}

function rock(batch, x, y, z, w, h, d, rand, light = false) {
  const n = 6 + Math.floor(rand() * 3),
    angle = rand() * TAU;
  const radii = Array.from({ length: n }, () => 0.84 + rand() * 0.25);
  const topSlant = rand() * 0.13;
  const rings = [
    [-0.07, 0.88],
    [0.35, 1],
    [0.84, 0.88],
    [1, 0.61],
  ].map(([v, r]) =>
    radii.map((noise, i) => {
      const a = angle + (i * TAU) / n;
      return [
        x + Math.cos(a) * w * r * noise + (v - 0.5) * w * 0.13,
        y + (v + Math.cos(a) * topSlant * v) * h,
        z + Math.sin(a) * d * r * noise,
      ];
    }),
  );
  const base = layerColor(basalt, rand);
  batch.rings(rings, (j, i) =>
    mixColor(
      base,
      j >= 2 ? (light ? 0xaaa77d : 0x7e8b74) : 0x344d53,
      j >= 2 ? 0.36 + rand() * 0.27 : rand() * 0.16,
    ),
  );
}

function cedar(batch, x, y, z, h, rand) {
  const radius = h * (0.135 + rand() * 0.055),
    leanX = (rand() - 0.5) * h * 0.09,
    leanZ = (rand() - 0.5) * h * 0.07;
  const n = 7,
    crownBase = mixColor(0x234d47, 0x456650, rand());
  batch.rod(
    [x, y, z],
    [x + leanX * 0.55, y + h * 0.67, z + leanZ * 0.55],
    h * 0.026,
    h * 0.016,
    layerColor(bark, rand),
    7,
  );
  batch.rod(
    [x + leanX * 0.55, y + h * 0.67, z + leanZ * 0.55],
    [x + leanX, y + h, z + leanZ],
    h * 0.016,
    0.009,
    0x5e6450,
    5,
  );
  for (let j = 0; j < 3; j++) {
    const a = rand() * TAU,
      by = h * (0.22 + rand() * 0.25),
      px = x + Math.cos(a) * radius * 0.62,
      pz = z + Math.sin(a) * radius * 0.62;
    batch.rod(
      [x + leanX * 0.35, y + by, z + leanZ * 0.35],
      [px, y + by + h * 0.07, pz],
      h * 0.012,
      0.016,
      0x655c47,
      5,
    );
  }
  const layers = 5 + Math.floor(rand() * 2),
    ang = rand() * TAU;
  for (let j = 0; j < layers; j++) {
    const fraction = j / layers,
      level = 0.33 + 0.62 * fraction,
      r = radius * (1 - fraction * 0.88);
    const cx = x + leanX * level,
      cz = z + leanZ * level;
    const phase = ang + j * 1.79;
    const shade = mixColor(crownBase, 0x729071, 0.09 + fraction * 0.28);
    const apex = [
      cx + leanX * 0.13,
      y + h * Math.min(1.03, level + 0.27 - fraction * 0.14),
      cz + leanZ * 0.13,
    ];
    const crown = [];
    for (let k = 0; k < n; k++) {
      const a = phase + (k * TAU) / n,
        outline = r * (0.8 + rand() * 0.29);
      // Each living bough is split into a lifted centre rib and two downturned tips.
      const left = a - 0.46,
        right = a + 0.46,
        size = 0.61 + rand() * 0.19,
        dx = Math.cos(a) * outline,
        dz = Math.sin(a) * outline;
      const l = [
        cx + Math.cos(left) * outline * size,
        y + h * level,
        cz + Math.sin(left) * outline * size,
      ];
      const tip = [cx + dx, y + h * (level - 0.031 - rand() * 0.021), cz + dz];
      const rr = [
        cx + Math.cos(right) * outline * size,
        y + h * level,
        cz + Math.sin(right) * outline * size,
      ];
      const mid = [cx + dx * 0.55, y + h * (level + 0.082), cz + dz * 0.55];
      const underside = [cx, y + h * (level + 0.016), cz];
      batch.triangle(apex, l, mid, mixColor(shade, 0x638461, 0.15));
      batch.triangle(apex, mid, rr, shade);
      batch.triangle(l, tip, mid, shade);
      batch.triangle(mid, tip, rr, mixColor(shade, 0x294c45, 0.13));
      batch.triangle(underside, tip, l, mixColor(shade, 0x263e38, 0.5));
      batch.triangle(underside, rr, tip, mixColor(shade, 0x263e38, 0.45));
      crown.push(l, tip, rr);
    }
    for (let k = 0; k < crown.length; k++)
      batch.triangle(apex, crown[k], crown[(k + 1) % crown.length], shade);
  }
}

function pineCrown(batch, x, y, z, w, h, d, rand, shade) {
  // Broad, scalloped pads around a lateral branch leave windows of sky between crowns.
  const n = 14,
    a0 = rand() * TAU,
    r = Array.from({ length: n }, () => 0.78 + rand() * 0.25);
  const rings = [
    [-0.16, 0.59],
    [0.02, 0.97],
    [0.27, 1],
    [0.74, 0.64],
    [1, 0.24],
  ].map(([v, radius], j) =>
    Array.from({ length: n }, (_, i) => {
      const a = a0 + (i * TAU) / n,
        noise = r[i] * (i % 2 === 0 ? 1 : 0.9);
      return [
        x + w * Math.cos(a) * radius * noise + w * (v - 0.25) * 0.13,
        y + h * v + (Math.sin(a * 3.1) * 0.09 + (rand() - 0.5) * 0.1) * h,
        z + d * Math.sin(a) * radius * noise,
      ];
    }),
  );
  batch.rings(rings, (j, i) =>
    mixColor(
      shade,
      j < 2 ? 0x234f46 : 0x87a16d,
      j < 2 ? 0.35 : Math.max(0, 0.15 * j - 0.25) + rand() * 0.17,
    ),
  );
}

function windPine(batch, x, y, z, h, rand, facing = 1) {
  const base = [x, y, z],
    fork = [x + facing * h * 0.14, y + h * 0.43, z + h * 0.035],
    elbow = [x + facing * h * 0.06, y + h * 0.71, z - h * 0.02];
  batch.rod(base, fork, h * 0.061, h * 0.045, 0x595447, 8);
  batch.rod(fork, elbow, h * 0.046, h * 0.028, 0x69624e, 8);
  // Pale seams along the sunlit, wind-twisted trunk.
  batch.rod(
    [x - h * 0.04, y, z + h * 0.023],
    [fork[0] - h * 0.03, fork[1], fork[2] + h * 0.022],
    h * 0.012,
    h * 0.007,
    0x948369,
    4,
  );
  for (let i = 0; i < 6; i++) {
    const a = i * 2.15 + rand() * 0.32,
      rad = h * (0.24 + rand() * 0.12) * (1 - i * 0.09);
    const branch = i < 3 ? fork : elbow;
    const cx = x + Math.cos(a) * rad + facing * h * (0.07 + 0.03 * i),
      cz = z + Math.sin(a) * rad * 0.7;
    const cy = y + h * (0.61 + i * 0.074 + rand() * 0.055);
    const joint = [(branch[0] + cx) * 0.5, branch[1] + h * 0.08, (branch[2] + cz) * 0.5];
    batch.rod(branch, joint, h * 0.028, h * 0.019, 0x695e4d, 6);
    batch.rod(joint, [cx, cy, cz], h * 0.019, h * 0.009, 0x746a54, 5);
    pineCrown(
      batch,
      cx,
      cy,
      cz,
      h * (0.19 + rand() * 0.12),
      h * (0.085 + rand() * 0.043),
      h * (0.15 + rand() * 0.12),
      rand,
      mixColor(0x315e52, 0x536f4d, rand()),
    );
  }
}

function silverGrass(batch, x, y, z, sz, rand) {
  tuft(batch, x, y, z, sz * 0.7, rand);
  for (let i = 0; i < 7; i++) {
    const dx = (rand() - 0.3) * sz * 0.42,
      dz = (rand() - 0.5) * sz * 0.37,
      h = sz * (0.6 + rand() * 0.54);
    const stem = [x + dx * 0.68, y + h * 0.68, z + dz * 0.68],
      end = [x + dx + 0.08 * sz, y + h, z + dz];
    batch.rod([x, y, z], stem, sz * 0.011, sz * 0.006, 0x979360, 4);
    const middle = [
      stem[0] * 0.46 + end[0] * 0.54,
      stem[1] * 0.43 + end[1] * 0.57,
      stem[2] * 0.5 + end[2] * 0.5,
    ];
    const hue = mixColor(0xbeaf7c, 0xe5d5a3, rand());
    batch.rod(stem, middle, sz * 0.005, sz * 0.038, hue, 4);
    batch.rod(middle, end, sz * 0.038, sz * 0.004, hue, 4);
  }
}

function tuft(batch, x, y, z, size, rand, flowers = false) {
  const shade = layerColor(grassPalette, rand);
  for (let i = 0; i < (flowers ? 6 : 4); i++) {
    const a = rand() * TAU,
      dx = Math.cos(a),
      dz = Math.sin(a);
    const w = size * (0.06 + rand() * 0.1),
      h = size * (0.43 + rand() * 0.64);
    const bx = x + dx * size * 0.17,
      bz = z + dz * size * 0.17;
    const left = [bx + dz * w, y, bz - dx * w],
      right = [bx - dz * w, y, bz + dx * w];
    const tip = [bx + dx * size * 0.32 + 0.07 * h, y + h, bz + dz * size * 0.32];
    batch.triangle(left, tip, right, shade);
    if (flowers && i < 2) {
      const mid = [tip[0] + 0.035, tip[1] + 0.16 * size, tip[2]];
      batch.triangle(
        [tip[0] - 0.033 * size, tip[1], tip[2]],
        mid,
        [tip[0] + 0.03 * size, tip[1], tip[2]],
        0xd4c68f,
      );
    }
  }
}

function scatterTrail(batch, s, rand) {
  const zs = s.polygon.map((p) => p[1]),
    near = Math.max(...zs),
    far = Math.min(...zs),
    len = near - far;
  const earth = s.material === 'earth';
  for (let i = 0; i < len * (earth ? 7.5 : 3.6); i++) {
    const z = far + rand() * len,
      [left, right] = ranges(s.polygon, z),
      x = left + rand() * (right - left);
    const y = s.heightAt(x, z) + 0.015,
      edge = Math.min(x - left, right - x);
    if (Math.abs(x - Math.sin(z * 0.11) * 0.9) < 1.5 || edge < 0.18) continue;
    // Consume the same random sequence when trimming foliage around a seat.
    const start = batch.positions.length;
    if (earth || edge < 0.86)
      tuft(batch, x, y, z, 0.16 + rand() * (earth ? 0.48 : 0.24), rand, i % 4 === 0);
    if (i % 23 === 0 && edge > 0.28)
      rock(batch, x, y, z, 0.15 + rand() * 0.28, 0.09 + rand() * 0.19, 0.17 + rand() * 0.24, rand, true);
    if (FIELD_CUSHIONS.some((pad) => Math.abs(z - pad.z) < 0.9 && Math.hypot(x - pad.x, z - pad.z) < 0.9)) {
      batch.positions.length = batch.colors.length = start;
    }
  }
  // Fine grains, seams and small exposed pebbles across the beaten path.
  for (let i = 0; i < len * (earth ? 5 : 8); i++) {
    const z = far + rand() * len,
      [left, right] = ranges(s.polygon, z),
      x = left + 0.15 + rand() * (right - left - 0.3);
    const y = s.heightAt(x, z) + 0.011,
      w = 0.018 + rand() * 0.064,
      d = 0.01 + rand() * 0.037;
    const mark = earth ? (i % 4 === 0 ? 0x847d5f : 0xb4a880) : i % 3 === 0 ? 0x657570 : 0x9ba495;
    batch.quad(
      [x - w, y, z],
      [x + w * 0.25, y + 0.001, z - d],
      [x + w, y, z + d * 0.13],
      [x, y + 0.001, z + d],
      mark,
    );
  }
  if (earth)
    for (let i = 0; i < len * 0.48; i++) {
      const z = far + rand() * len,
        [l, r] = ranges(s.polygon, z),
        x = i % 2 ? l + 0.52 + rand() * 0.63 : r - 0.52 - rand() * 0.63;
      if (Math.abs(x) < 3.05 || (s.id === 'harbor' && z > -12)) continue;
      const y = s.heightAt(x, z);
      if (i % 3 === 0 || (s.id === 'cedarTrail' && i % 2 === 0))
        cedar(batch, x, y, z, 3.6 + rand() * 5.6, rand);
      else
        rock(
          batch,
          x,
          y,
          z,
          0.42 + rand() * 0.55,
          0.31 + rand() * 0.55,
          0.47 + rand() * 0.53,
          rand,
          true,
        );
    }
}

function islet(batch, x, z, rx, rz, peak, treeCount, rand) {
  const n = 20,
    outline = Array.from({ length: n }, () => 0.85 + rand() * 0.21);
  const angle = rand() * TAU,
    ringAt = (radius, y, offset = 0) =>
      outline.map((k, i) => {
        const a = angle + (i * TAU) / n;
        return [
          x + Math.cos(a) * rx * radius * k + offset * rx,
          y + Math.sin(a * 3 + 0.65) * Math.min(y * 0.17, 1.5),
          z + Math.sin(a) * rz * radius * k,
        ];
      });
  const rings = [
    ringAt(1.04, -3),
    ringAt(1, 0.3),
    ringAt(0.92, peak * 0.38),
    ringAt(0.76, peak * 0.74, 0.045),
    ringAt(0.56, peak * 0.92, 0.1),
    ringAt(0.17, peak, 0.13),
  ];
  batch.rings(rings, (j, i) =>
    j < 3
      ? mixColor(0x425c5d, 0x64786a, j * 0.19 + rand() * 0.17)
      : mixColor(0x5c785b, 0x788965, rand() * 0.7),
  );
  for (let i = 0; i < treeCount; i++) {
    const a = rand() * TAU,
      r = Math.sqrt(rand()) * 0.62;
    const tx = x + Math.cos(a) * rx * r + rx * 0.1,
      tz = z + Math.sin(a) * rz * r;
    const y = peak * (1 - (0.22 * r * r) / 0.38) - 0.48;
    if (i % 5 === 0) windPine(batch, tx, y, tz, 3.9 + rand() * 3.7, rand, i % 2 ? 1 : -1);
    else cedar(batch, tx, y, tz, 3.3 + rand() * 5.2, rand);
  }
  // Angular basalt columns and mossed ledges break up the smooth water-facing slopes.
  for (let i = 0; i < (rx + rz) * 2.2; i++) {
    const a = rand() * TAU,
      r = 0.79 + rand() * 0.18;
    const xx = x + Math.cos(a) * rx * r,
      zz = z + Math.sin(a) * rz * r;
    const h = peak * (0.22 + rand() * 0.3);
    rock(batch, xx, SEA - 0.4, zz, 0.55 + rand() * 1.05, h, 0.56 + rand() * 1.3, rand, true);
  }
  for (let i = 0; i < rx + rz; i++) {
    const a = rand() * TAU,
      r = 0.85 + rand() * 0.21,
      xx = x + Math.cos(a) * rx * r,
      zz = z + Math.sin(a) * rz * r;
    if (i % 2 === 0)
      rock(
        batch,
        xx,
        SEA - 0.11,
        zz,
        0.4 + rand() * 1.4,
        0.35 + rand() * 1.85,
        0.4 + rand() * 1.6,
        rand,
      );
  }
}

function rope(batch, a, b, sag, thickness = 0.025) {
  const point = (t) => a.map((v, i) => v + (b[i] - v) * t - (i === 1 ? Math.sin(t * Math.PI) * sag : 0));
  for (let j = 0; j < 7; j++)
    batch.rod(point(j / 7), point((j + 1) / 7), thickness, thickness, 0x88785b, 4);
}

function harbor(batch, rand) {
  const colors = [0x82785e, 0x897d62, 0x8e8165, 0x938367, 0x7b745d];
  for (let j = 0; j < 35; j++) {
    const z = 1 + (j * 13) / 35,
      z2 = z + 13 / 35 - 0.018,
      wide = 2.8;
    const y = 1;
    const a = [-wide, y, z],
      b = [wide, y, z],
      c = [wide, y, z2],
      d = [-wide, y, z2];
    batch.quad(a, d, c, b, layerColor(colors, rand));
    batch.quad(b, c, [wide, y - 0.18, z2], [wide, y - 0.18, z], 0x655e4b);
    batch.quad(d, a, [-wide, y - 0.18, z], [-wide, y - 0.18, z2], 0x655e4b);
    for (let k = 0; k < 5; k++) {
      const x = -2.57 + rand() * 5.1,
        zz = z + 0.025 + rand() * 0.29,
        len = Math.min(wide - x, 0.23 + rand() * 0.69);
      batch.triangle(
        [x, 1.007, zz],
        [x + len, 1.007, zz + 0.018],
        [x + len * 0.23, 1.007, zz + 0.019],
        iWood(k),
      );
    }
    for (const x of [-2.49, 2.49])
      batch.profile(
        x,
        1.005,
        z + 0.18,
        [
          [0, 0.025, 0.025],
          [0.006, 0.025, 0.025],
        ],
        5,
        0x575c50,
      );
  }
  for (const side of [-1, 1]) {
    const x = side * 2.73;
    batch.rod([x, 0.67, 1], [x, 0.67, 14], 0.16, 0.16, 0x514f42);
    const posts = [1.25, 4.8, 8.7, 12.75];
    for (const z of posts) {
      const h = 1.46 + rand() * 0.12;
      batch.profile(
        x,
        SEA - 0.3,
        z,
        [
          [0, 0.13, 0.14],
          [h - SEA + 0.29, 0.12, 0.12],
          [h - SEA + 0.33, 0.105, 0.106],
        ],
        7,
        0x655d49,
      );
      for (let j = 0; j < 3; j++)
        batch.profile(
          x,
          h - 0.18 + j * 0.042,
          z,
          [
            [0, 0.136, 0.135],
            [0.031, 0.136, 0.135],
          ],
          8,
          0x97886b,
        );
    }
    for (let k = 0; k < posts.length - 1; k++)
      rope(batch, [x, 1.42, posts[k]], [x, 1.42, posts[k + 1]], 0.16, 0.025);
  }
  // A dry-stone pair frames the harbour path. Vary courses, stone widths and coping shapes.
  for (const side of [-1, 1]) {
    let z = 0.5;
    while (z > -19) {
      const x = side * (3.45 + 0.34 * Math.sin(z * 0.23)),
        y = SURFACES[1].heightAt(x, z);
      const w = 0.36 + rand() * 0.13,
        d = 0.37 + rand() * 0.13;
      rock(batch, x, y, z, w, 0.34, d, rand);
      rock(batch, x + 0.06 * side, y + 0.26, z - 0.15, w * 0.83, 0.26, d * 0.84, rand, true);
      if (rand() > 0.39) rock(batch, x, y + 0.455, z - 0.11, w * 0.64, 0.16, d * 0.67, rand, true);
      z -= 0.69 + rand() * 0.21;
    }
  }
  // One moored fishing skiff, stacked baskets and coiled dock line establish the working port.
  const bx = -4.25,
    bz = 5.8,
    hulls = [];
  for (const [lift, width, length] of [
    [0.08, 0.22, 1.63],
    [0.32, 0.61, 1.99],
    [0.66, 0.81, 2.2],
  ]) {
    const ring = [];
    for (let i = 0; i < 14; i++) {
      const a = (i * TAU) / 14;
      ring.push([
        bx + width * Math.cos(a) * (1 - 0.24 * Math.abs(Math.sin(a))),
        SEA + lift + Math.pow(Math.abs(Math.sin(a)), 3) * 0.23,
        bz + length * Math.sin(a),
      ]);
    }
    hulls.push(ring);
  }
  batch.rings(hulls, (j) => (j === 0 ? 0x475951 : 0x82694e), false);
  const rim = hulls[2];
  for (let i = 0; i < rim.length; i++)
    batch.rod(rim[i], rim[(i + 1) % rim.length], 0.045, 0.045, 0xa48c65, 5);
  for (const dz of [-0.9, 0.25, 1.12])
    batch.rod(
      [bx - 0.63, SEA + 0.56, bz + dz],
      [bx + 0.63, SEA + 0.56, bz + dz],
      0.084,
      0.084,
      0x96805e,
      5,
    );
  rope(batch, [bx, SEA + 0.8, bz + 2.08], [-2.73, 1.35, 8.7], 0.34);
  for (const [x, z, sz] of [
    [2.02, 2.1, 0.37],
    [1.98, 2.91, 0.28],
    [-2.08, 11.7, 0.32],
  ]) {
    batch.profile(
      x,
      1,
      z,
      [
        [0, sz * 0.73, sz * 0.73],
        [sz * 1.4, sz, sz],
        [sz * 1.54, sz * 0.91, sz * 0.91],
      ],
      12,
      0x917a52,
    );
    for (let i = 1; i < 7; i++)
      batch.profile(
        x,
        1 + i * sz * 0.21,
        z,
        [
          [0, sz * (0.75 + i * 0.035), sz * (0.75 + i * 0.035)],
          [0.018, sz * (0.75 + i * 0.035), sz * (0.75 + i * 0.035)],
        ],
        12,
        0xac9366,
      );
    batch.profile(
      x,
      1 + sz * 1.5,
      z,
      [
        [0, sz * 0.87, sz * 0.87],
        [0.007, sz * 0.87, sz * 0.87],
      ],
      12,
      0x594f3c,
    );
  }
  // A hand-knotted fishing net dries between two spars outside the right-hand rail.
  const net = (u, v) => [
    2.77 + 0.13 * Math.sin(Math.PI * u) + v * 0.14,
    1.23 + v * 0.94 - 0.23 * Math.sin(Math.PI * u),
    3.12 + 2.41 * u,
  ];
  for (const u of [0, 1])
    batch.rod([2.79, 0.82, net(u, 0)[2]], [2.92, 2.24, net(u, 0)[2]], 0.039, 0.029, 0x8f8064, 6);
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 13; i++) {
      const u = i / 13,
        v = j / 4;
      batch.rod(net(u, v), net((i + 1) / 13, (j + 1) / 4), 0.007, 0.007, 0x958a6e, 3);
      batch.rod(net((i + 1) / 13, v), net(u, (j + 1) / 4), 0.007, 0.007, 0xa99c7f, 3);
    }
  for (let i = 0; i <= 6; i++) {
    const [x, y, z] = net(i / 6, 1);
    batch.profile(
      x,
      y - 0.035,
      z,
      [
        [0, 0.037, 0.056],
        [0.053, 0.048, 0.064],
        [0.075, 0.032, 0.046],
      ],
      7,
      0xb7a384,
    );
  }
  for (let i = 0; i < 2; i++)
    for (let k = 0; k < 19; k++) {
      const a = (k * TAU) / 19,
        b = ((k + 1) * TAU) / 19,
        r = 0.23 + i * 0.056;
      batch.rod(
        [1.99 + Math.cos(a) * r, 1.04, 5.4 + Math.sin(a) * r * 0.8],
        [1.99 + Math.cos(b) * r, 1.04, 5.4 + Math.sin(b) * r * 0.8],
        0.024,
        0.024,
        0xb9a682,
        4,
      );
    }
}
const iWood = (k) => (k % 3 === 0 ? 0x756d54 : 0x9c8d6d);

function stonesAndLookout(batch, rand) {
  const ledge = LANDMARKS.ledge;
  // Exposed hasp of pale rock makes the exact grippable edge legible.
  for (let i = 0; i < 9; i++) {
    const x = -1.74 + i * 0.39,
      w = 0.37;
    batch.quad(
      [x, ledge.y + 0.009, ledge.z - 0.15],
      [x + w, ledge.y + 0.009, ledge.z - 0.16],
      [x + w, ledge.y + 0.009, ledge.z],
      [x, ledge.y + 0.009, ledge.z],
      0xa4a48b,
    );
    batch.quad(
      [x, ledge.y, ledge.z + 0.008],
      [x + w, ledge.y, ledge.z + 0.008],
      [x + w, ledge.y - 0.09, ledge.z + 0.008],
      [x, ledge.y - 0.12, ledge.z + 0.008],
      0x95957b,
    );
  }
  const seat = LANDMARKS.seats[0];
  for (const s of LANDMARKS.seats) {
    // Inlaid flat circles are flush with the seat, so feet and bodies align in shared mode.
    const floor = SURFACES.at(-1);
    for (let i = 0; i < 34; i++) {
      const a = (i * TAU) / 34,
        b = ((i + 1) * TAU) / 34;
      const pos = (angle, r) => {
        const x = s.x + Math.cos(angle) * r,
          z = s.z + Math.sin(angle) * r;
        return [x, floor.heightAt(x, z) + 0.014, z];
      };
      batch.quad(
        pos(a, 0.66),
        pos(a, 0.61),
        pos(b, 0.61),
        pos(b, 0.66),
        i % 6 === 0 ? 0x757960 : 0xa7a583,
      );
    }
  }
  // Wayside rocks stay outside the landing corridor.
  for (const s of SURFACES.filter((s) => s.material === 'stone')) {
    const z = s.safeZ,
      left = ranges(s.polygon, z)[0];
    for (let i = 0; i < 5; i++)
      rock(
        batch,
        left + 0.36 + i * 0.1,
        s.heightAt(left, z),
        z - 0.5 + i * 0.38,
        0.18 + rand() * 0.17,
        0.11 + rand() * 0.19,
        0.23 + rand() * 0.16,
        rand,
        true,
      );
  }
  for (const [x, z] of [
    [-4.1, -172.8],
    [3.45, -170.7],
    [-3.4, -180.3],
  ]) {
    rock(batch, x, SURFACES.at(-1).heightAt(x, z), z, 0.59, 0.4, 0.52, rand, true);
    tuft(batch, x + 0.51, seat.y, z, 0.58, rand, true);
  }
}

export function addIsland(scene) {
  const rand = seededRandom(7033),
    batch = new Facets(),
    chunks = [];
  for (const s of SURFACES.filter((s) => s.id !== 'pier')) {
    const strip = new Facets();
    ground(strip, s, rand);
    scatterTrail(strip, s, rand);
    chunks.push(strip);
  }
  const islets = [
    [-14, -16, 6.4, 11, 3.9, 7],
    [22, -19, 13, 17, 7, 16],
    [-22, -49, 12, 22, 8, 15],
    [17, -54, 8.1, 13, 5.8, 8],
    [-11.9, -82, 5.5, 13, 6, 10],
    [19, -98, 11.5, 22, 11.5, 19],
    [-21, -119, 13, 17, 12, 17],
    [29, -133, 10, 15, 11.1, 9],
    [-21, -148, 8, 16, 7.1, 6],
    [27, -173, 9, 15, 7.9, 6],
    [-34, 17, 10, 9, 5.1, 7],
    [41, 23, 12, 17, 7.3, 11],
    [-46, -61, 18, 24, 13, 13],
    [49, -127, 20, 28, 23, 18],
    [-41, -192, 18, 21, 17, 13],
    [45, -210, 23, 31, 19, 20],
    [-61, 52, 22, 18, 10, 10],
  ];
  for (const args of islets) {
    const shore = new Facets();
    islet(shore, ...args, rand);
    chunks.push(shore);
  }
  harbor(batch, rand);
  stonesAndLookout(batch, rand);
  // Weathered shore at the pier head, from the open water to the safe harbour top.
  for (let side of [-1, 1]) {
    for (let i = 0; i < 22; i++) {
      const x = side * (2.87 + (i % 7) * 0.63 + rand() * 0.27),
        z = 1.04 + Math.floor(i / 7) * 0.5 + rand() * 0.24;
      const h = 1.4 - (z - 1) * 0.5 + (rand() - 0.45) * 0.46;
      rock(batch, x, SEA - 0.13, z, 0.44 + rand() * 0.49, h, 0.45 + rand() * 0.52, rand, true);
    }
  }
  // Coastal black pines lean over the water on either side of the arrival.
  windPine(batch, -5.61, SURFACES[1].heightAt(-5.61, -2.1), -2.1, 6.7, rand, -1);
  windPine(batch, 5.45, SURFACES[1].heightAt(5.45, -7.1), -7.1, 6.5, rand, 1);
  for (const [x, z, h] of [
    [-4.7, -0.12, 1.05],
    [4.83, -2.6, 1.2],
    [-3.85, -6.7, 0.96],
    [3.71, -9.7, 1.26],
    [-4.4, -13.6, 1.4],
    [4.15, -16.9, 1.28],
    [-4.1, -22, 1.31],
    [4.4, -28, 1.49],
    [-3.7, -33, 1.16],
  ]) {
    const y = SURFACES[1].heightAt(x, z);
    silverGrass(batch, x, y, z, h, rand);
    silverGrass(batch, x + 0.29, y + 0.01, z - 0.34, h * 0.7, rand);
    pineCrown(batch, x + 0.36, y + 0.06, z - 0.6, 0.66, 0.52, 0.63, rand, 0x7c8856);
  }
  const terrainMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  terrainMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 terrainPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nterrainPoint=position;',
      );
    shader.fragmentShader =
      `varying vec3 terrainPoint;
    float stoneHash(vec2 p){vec3 s=fract(p.xyx*.1031);s+=dot(s,s.yzx+33.33);return fract((s.x+s.y)*s.z);}
    float stoneNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(stoneHash(i),stoneHash(i+vec2(1,0)),f.x),mix(stoneHash(i+vec2(0,1)),stoneHash(i+1.),f.x),f.y);}
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
    vec2 gr=terrainPoint.xz+vec2(terrainPoint.y*.33,terrainPoint.y*1.73);
    float fleck=stoneNoise(gr*4.3);
    float wash=stoneNoise(gr*.65);
    float grain=1.-smoothstep(.025,.16,fwidth(gr.x)+fwidth(gr.y));
    diffuseColor.rgb*=(.89+.23*wash)+grain*(fleck-.5)*.15;
    `,
      );
  };
  // Local bounds let the GPU skip complete coves from the opposite end of the trail.
  for (const chunk of [...chunks, batch]) scene.add(chunk.mesh(terrainMaterial));
}
