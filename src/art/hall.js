import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/addons/loaders/GLTFLoader.js';
import { HALL_CUSHIONS } from './hall-layout.js';
import {
  dancheongTexture,
  doorwayPlaque,
  floorTexture,
  paperTexture,
  softContact,
  windowLight,
} from './hall-textures.js';
import { seededRandom } from './mesh.js';

const resource = (file) => new URL('../../assets/hall/' + file, import.meta.url).href;
const clay = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.86 });
const painted = (texture) => new THREE.MeshStandardMaterial({ map: texture, roughness: 0.82 });
const metal = (color, glow = 0) =>
  new THREE.MeshStandardMaterial({
    color,
    metalness: 0.35,
    roughness: 0.52,
    emissive: glow,
    emissiveIntensity: 0.2,
  });
const cube = new THREE.BoxGeometry();
const round = new THREE.SphereGeometry(1, 10, 7);
const post = new THREE.CylinderGeometry(0.97, 1, 1, 16);
const disc = new THREE.CylinderGeometry(1, 1, 1, 20);
const torus = new THREE.TorusGeometry(1, 0.045, 5, 24);
const flat = new THREE.PlaneGeometry(1, 1);
const transform = new THREE.Object3D();

function makeBatch(parent) {
  const geometries = new Map();
  function add(shape, material, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, color) {
    if (!geometries.has(shape)) geometries.set(shape, new Map());
    const materials = geometries.get(shape);
    if (!materials.has(material)) materials.set(material, []);
    transform.position.set(x, y, z);
    transform.scale.set(sx, sy, sz);
    transform.rotation.set(rx, ry, rz);
    transform.updateMatrix();
    materials.get(material).push([transform.matrix.clone(), color]);
  }
  function flush() {
    for (const [shape, materials] of geometries) {
      for (const [mat, rows] of materials) {
        const batch = new THREE.InstancedMesh(shape, mat, rows.length);
        rows.forEach(([matrix, color], index) => {
          batch.setMatrixAt(index, matrix);
          if (color !== undefined) batch.setColorAt(index, new THREE.Color(color));
        });
        batch.computeBoundingSphere();
        parent.add(batch);
      }
    }
  }
  return { add, flush };
}

const trimMaterials = new WeakMap();
function texturedFace(parent, map, x, y, z, w, h, repeat = 1, yaw = 0) {
  if (!trimMaterials.has(map)) trimMaterials.set(map, new Map());
  const variants = trimMaterials.get(map);
  if (!variants.has(repeat)) {
    const texture = map.clone();
    texture.repeat.x = repeat;
    variants.set(repeat, painted(texture));
  }
  const plane = new THREE.Mesh(flat, variants.get(repeat));
  plane.position.set(x, y, z);
  plane.rotation.y = yaw;
  plane.scale.set(w, h, 1);
  parent.add(plane);
}

function shell(group, materials, batch) {
  const add = batch.add,
    { wine, red, jade, green, wood, dark, gold, paper, plaster, stone } = materials;
  const front = 4.0,
    back = -11.25,
    side = 11.12;
  const ornament = dancheongTexture();
  // The single continuous floor texture keeps long boards and their end joints in room scale.
  const woodFloor = painted(floorTexture());
  woodFloor.color.set(0xb09d91);
  const floor = new THREE.Mesh(flat, woodFloor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -3.4);
  floor.scale.set(23.3, 17.2, 1);
  group.add(floor);
  add(cube, stone, 0, -0.22, -3.4, 23.7, 0.42, 17.5);
  add(cube, stone, 0, -0.36, 5.6, 6.7, 0.2, 1.0);
  add(cube, wood, 0, 6.08, -3.62, 24, 0.2, 17.1);
  for (let x = -11.7; x <= 11.8; x += 0.34) add(cube, dark, x, 5.99, -3.65, 0.115, 0.14, 17);
  for (const z of [front, 0.05, -3.7, -7.48, back]) {
    add(cube, wood, 0, 5.66, z, 22.6, 0.31, 0.38);
    add(cube, green, 0, 5.52, z, 22.8, 0.15, 0.46);
    texturedFace(group, ornament, 0, 5.53, z + 0.234, 22.6, 0.2, 9);
    texturedFace(group, ornament, 0, 5.53, z - 0.234, 22.6, 0.2, 9, Math.PI);
  }
  for (const x of [-side, side]) {
    add(cube, wood, x, 5.75, -3.62, 0.29, 0.66, 15.6);
    add(cube, wood, x, 5.34, -3.62, 0.5, 0.44, 15.6);
    add(cube, jade, x, 5.1, -3.62, 0.39, 0.11, 15.6);
    add(cube, plaster, x, 4.49, -3.6, 0.16, 0.98, 15.48);
  }

  // Divided timber frames, raised threshold, pale silk paper and a two-tone lower panel.
  function screen(x, z, width, yaw = 0) {
    function block(mat, dx, y, dz, w, h, d) {
      add(
        cube,
        mat,
        x + dx * Math.cos(yaw) + dz * Math.sin(yaw),
        y,
        z - dx * Math.sin(yaw) + dz * Math.cos(yaw),
        w,
        h,
        d,
        0,
        yaw,
      );
    }
    block(wood, 0, 2.45, 0, width, 4.84, 0.16);
    block(paper, 0, 2.96, 0.089, width - 0.18, 2.75, 0.028);
    block(wine, 0, 0.86, 0.093, width - 0.17, 1.28, 0.033);
    block(red, 0, 0.85, 0.116, width - 0.4, 0.91, 0.035);
    for (let i = 1; i <= 5; i++) block(wood, (i / 6 - 0.5) * (width - 0.17), 2.96, 0.132, 0.034, 2.77, 0.035);
    for (let i = 0; i < 9; i++) block(wood, 0, 1.59 + i * 0.345, 0.134, width - 0.17, 0.035, 0.034);
    block(jade, 0, 1.53, 0.14, width - 0.13, 0.055, 0.06);
    block(gold, 0, 1.47, 0.143, width - 0.15, 0.017, 0.034);
    for (const dx of [-1, 1]) block(wood, dx * (width / 2 - 0.04), 2.45, 0.12, 0.095, 4.83, 0.08);
    block(wood, 0, 4.65, 0.11, width, 0.41, 0.1);
  }
  for (const x of [-9.98, -8.16, -6.34, -4.52, 4.52, 6.34, 8.16, 9.98]) {
    screen(x, front, 1.81, Math.PI);
    if (Math.abs(x) > 7.2) screen(x, back, 1.81);
  }
  for (const s of [-1, 1]) {
    const x = s * side;
    for (let i = 0; i < 8; i++) screen(x, -10.3 + i * 1.87, 1.85, (-s * Math.PI) / 2);
  }

  const sunlit = new THREE.MeshBasicMaterial({
    map: windowLight(),
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
  });
  // Late-afternoon light from the paper screens falls between the side cushions and the wall.
  for (const [x, z, k] of [
    [7.2, -3.4, 1],
    [7.4, 2.1, 0.83],
    [-8.9, -4.1, 0.66],
  ]) {
    const patch = new THREE.Mesh(flat, sunlit);
    patch.rotation.set(-Math.PI / 2, 0, -0.2);
    patch.position.set(x, 0.013, z);
    patch.scale.set(5.15 * k, 5.4 * k, 1);
    group.add(patch);
  }
  const columns = [];
  for (const x of [-11.12, -7.35, -3.66, 3.66, 7.35, 11.12])
    for (const z of [front, back]) columns.push([x, z]);
  for (const z of [-7.47, -3.7, 0.05]) for (const x of [-side, side]) columns.push([x, z]);
  for (const [x, z] of columns) {
    add(post, z === front ? red : wood, x, 2.68, z, 0.264, 4.89, 0.264);
    add(disc, stone, x, 0.115, z, 0.37, 0.23, 0.37);
    add(disc, wine, x, 0.27, z, 0.3, 0.11, 0.3);
    add(disc, jade, x, 5.02, z, 0.305, 0.2, 0.305);
    for (let k = 0; k < 3; k++) {
      add(cube, k % 2 ? green : jade, x, 5.13 + k * 0.14, z, 0.65 + k * 0.32, 0.17, 0.38);
      add(cube, k % 2 ? jade : green, x, 5.16 + k * 0.14, z, 0.39, 0.15, 0.66 + k * 0.31);
      add(cube, wine, x, 5.22 + k * 0.14, z, 0.41, 0.07, 0.43);
    }
  }
  // Narrow ornamental end wall frames the original Amitabha triad image.
  add(cube, dark, 0, 2.82, -10.8, 14.88, 5.65, 0.18);
  add(cube, gold, 0, 2.85, -10.678, 14.44, 5.39, 0.035);
  const canvasPanel = new THREE.Mesh(flat, clay(0x997548));
  canvasPanel.name = 'Cheongyeondang mural';
  canvasPanel.position.set(0, 2.86, -10.642);
  canvasPanel.scale.set(14.31, 5.29, 1);
  group.add(canvasPanel);
  for (const x of [-7.42, 7.42]) {
    add(cube, red, x, 2.75, -10.55, 0.21, 5.55, 0.26);
    add(cube, gold, x, 2.77, -10.4, 0.023, 5.13, 0.019);
  }
  for (const z of [back, front]) {
    add(cube, wine, 0, 5.88, z, 23.6, 0.3, 0.45);
    add(cube, jade, 0, 6.05, z, 24.1, 0.14, 0.53);
  }

  const sign = new THREE.Mesh(flat, painted(doorwayPlaque()));
  sign.position.set(0, 4.9, front - 0.26);
  sign.scale.set(3.15, 0.77, 1);
  sign.rotation.y = Math.PI;
  group.add(sign);
  add(cube, dark, 0, 4.91, front, 3.34, 0.86, 0.46);
  return canvasPanel;
}

// Five rounded rectangular outlines form the rolled edge and slightly bowed top.
function cushionGeometry() {
  const perimeter = [],
    vertices = [],
    triangles = [];
  for (const [cx, cz, start] of [
    [0.35, 0.35, 0],
    [-0.35, 0.35, 1],
    [-0.35, -0.35, 2],
    [0.35, -0.35, 3],
  ]) {
    for (let step = 0; step <= 3; step++) {
      const angle = ((start + step / 3) * Math.PI) / 2;
      perimeter.push([cx + 0.15 * Math.cos(angle), cz + 0.15 * Math.sin(angle)]);
    }
  }
  const levels = [
    [-0.47, 0.91],
    [-0.23, 0.98],
    [0.17, 1],
    [0.43, 0.95],
    [0.53, 0.68],
  ];
  for (const [y, scale] of levels) {
    for (const [x, z] of perimeter) vertices.push(x * scale, y, z * scale);
  }
  const count = perimeter.length;
  for (let row = 0; row < levels.length - 1; row++) {
    for (let i = 0; i < count; i++) {
      const a = row * count + i,
        b = row * count + ((i + 1) % count);
      triangles.push(a, a + count, b, b, a + count, b + count);
    }
  }
  const top = (levels.length - 1) * count;
  for (let i = 1; i < count - 1; i++) triangles.push(0, i, i + 1, top, top + i + 1, top + i);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

function cushions(batch, materials) {
  const pillow = cushionGeometry();
  const linen = clay(0xffffff),
    piping = clay(0x716b52),
    random = seededRandom(5018);
  const contacts = new THREE.MeshBasicMaterial({ map: softContact(), transparent: true, depthWrite: false });
  const fabric = [0x7b8983, 0x89948c, 0x919185, 0x78867c, 0x8b958c, 0x909589];
  for (const { x, z } of HALL_CUSHIONS) {
    const tilt = (random() - 0.5) * 0.026,
      col = fabric[Math.floor(random() * fabric.length)];
    batch.add(flat, contacts, x, 0.006, z, 1.77, 1.45, 1, -Math.PI / 2);
    batch.add(pillow, materials.dark, x, 0.038, z, 1.32, 0.059, 1.0, 0, tilt);
    batch.add(pillow, piping, x, 0.066, z, 1.34, 0.043, 1.016, 0, tilt);
    batch.add(pillow, linen, x, 0.09, z, 1.32, 0.105, 1.0, 0, tilt, 0, col);
  }
}

function altar(group, batch, m) {
  const add = batch.add,
    z = -8.52;
  add(cube, m.dark, 0, 0.12, z, 8.0, 0.24, 2.73);
  add(cube, m.wine, 0, 0.43, z, 7.78, 0.46, 2.6);
  add(cube, m.gold, 0, 0.7, z, 7.96, 0.066, 2.72);
  add(cube, m.red, 0, 0.8, z, 8.05, 0.14, 2.86);
  const panel = dancheongTexture();
  texturedFace(group, panel, 0, 0.443, z + 1.306, 7.6, 0.295, 4);
  const flames = [],
    candleWax = clay(0xead1a0);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffdda1 });
  for (const side of [-1, 1]) {
    for (const [x, cz, h] of [
      [side * 3.36, -7.83, 0.68],
      [side * 1.67, -7.72, 0.4],
    ]) {
      add(disc, m.gold, x, 0.911, cz, 0.19, 0.077, 0.19);
      add(post, m.gold, x, 1.04, cz, 0.07, 0.22, 0.07);
      add(disc, m.gold, x, 1.156, cz, 0.16, 0.045, 0.16);
      add(post, candleWax, x, 1.2 + h / 2, cz, 0.046, h, 0.046);
      const flicker = new THREE.Mesh(round, flameMat);
      flicker.position.set(x, 1.2 + h + 0.092, cz);
      flicker.scale.set(0.034, 0.086, 0.033);
      group.add(flicker);
      flames.push(flicker);
    }
    for (const cz of [-8.06, -8.49]) {
      const x = side * 4.35;
      add(round, m.bronze, x, 0.43, cz, 0.28, 0.39, 0.28);
      add(disc, m.gold, x, 0.7, cz, 0.15, 0.08, 0.15);
      for (let i = 0; i < 4; i++) {
        const rx = x + (i - 1.5) * 0.15,
          rz = cz + ((i % 2) - 0.5) * 0.17,
          h = 0.99 + (i % 3) * 0.18;
        add(post, m.green, rx, 0.76 + (h - 0.76) / 2, rz, 0.016, h - 0.76, 0.016);
        for (let j = 0; j < 6; j++) {
          const a = (j * Math.PI) / 3;
          add(
            round,
            i % 2 ? m.lotusPink : m.lotusIvory,
            rx + Math.cos(a) * 0.073,
            h + Math.sin(i) * 0.035,
            rz + Math.sin(a) * 0.073,
            0.067,
            0.118,
            0.058,
            Math.sin(a) * 0.39,
            a,
            Math.cos(a) * 0.39,
          );
        }
        add(round, m.gold, rx, h + 0.07, rz, 0.047, 0.041, 0.047);
      }
    }
  }
  // Gilt altar vessels rest low enough to preserve the central line of sight.
  for (const x of [-1.08, -0.56, 0, 0.56, 1.08]) {
    add(disc, m.gold, x, 0.91, -7.64, 0.135, 0.04, 0.135);
    add(round, m.bronze, x, 0.97, -7.64, 0.143, 0.086, 0.143);
    add(torus, m.gold, x, 1.007, -7.64, 0.13, 0.13, 0.13, Math.PI / 2);
  }
  const sand = clay(0xad9980);
  add(cube, m.wood, 0, 0.34, -5.88, 2.34, 0.16, 0.71);
  for (const x of [-0.91, 0.91]) add(cube, m.wine, x, 0.166, -5.88, 0.16, 0.33, 0.55);
  add(round, m.bronze, 0.03, 0.56, -5.88, 0.23, 0.17, 0.22);
  add(disc, m.gold, 0.03, 0.665, -5.88, 0.21, 0.037, 0.19);
  add(disc, sand, 0.03, 0.69, -5.88, 0.17, 0.028, 0.151);
  for (let i = 0; i < 3; i++)
    add(
      post,
      m.wood,
      (i - 1) * 0.055,
      0.854,
      -5.88 + (i % 2) * 0.031,
      0.009,
      0.32,
      0.009,
      0,
      0,
      (i - 1) * 0.08,
    );
  const smoke = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.035, 0.14, -0.008),
      new THREE.Vector3(-0.045, 0.32, 0.02),
      new THREE.Vector3(0.035, 0.53, 0.018),
      new THREE.Vector3(0.08, 0.68, -0.043),
    ]);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xdfd5b2,
      transparent: true,
      opacity: 0.13 - i * 0.027,
      depthWrite: false,
    });
    const wisp = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.008 + i * 0.003, 4, false), mat);
    wisp.position.set((i - 1) * 0.049, 1.015, -5.88);
    smoke.add(wisp);
  }
  group.add(smoke);
  const statues = new THREE.Group();
  group.add(statues);
  return { flames, smoke, statues };
}

function lamps(batch, m) {
  const silk = clay(0xe8b887);
  silk.emissive.set(0xf7bc87);
  silk.emissiveIntensity = 0.26;
  for (const [x, z] of [
    [-7, -5.5],
    [7, -5.5],
    [-7, 1.5],
    [7, 1.5],
    [-5.5, -9.2],
    [-2.8, -9.2],
    [2.8, -9.2],
    [5.5, -9.2],
  ]) {
    const y = 4.75;
    batch.add(post, m.bronze, x, 5.33, z, 0.017, 0.86, 0.017);
    batch.add(round, silk, x, y, z, 0.247, 0.3, 0.247);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 4;
      batch.add(torus, m.gold, x, y, z, 0.245, 0.297, 0.245, 0, a);
    }
    for (const sign of [-1, 1]) batch.add(disc, m.bronze, x, y + sign * 0.273, z, 0.133, 0.046, 0.133);
    batch.add(post, m.wine, x, y - 0.377, z, 0.036, 0.13, 0.036);
  }
}

function courtyard(batch, m) {
  const gravel = clay(0xb8a381),
    slabs = clay(0xa89983),
    pine = clay(0x345349),
    pineTop = clay(0x526c5b);
  const random = seededRandom(8221),
    crown = new THREE.IcosahedronGeometry(1, 0);
  batch.add(cube, gravel, 0, -0.72, 27, 89, 0.51, 47);
  for (let i = 0; i < 13; i++) {
    const z = 6.17 + i * 1.47;
    for (let j = -1; j <= 1; j++)
      batch.add(
        cube,
        slabs,
        j * 1.16 + Math.sin(i * 0.45) * 0.76,
        -0.44,
        z,
        1.11,
        0.13,
        1.38,
        0,
        (random() - 0.5) * 0.036,
      );
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const x = side * (7 + random() * 32),
        z = 13 + random() * 29,
        s = 0.81 + random() * 0.72;
      batch.add(post, m.wood, x, 1.29 * s - 0.46, z, 0.18 * s, 2.9 * s, 0.18 * s, 0, 0, side * 0.09);
      for (let j = 0; j < 4; j++) {
        const angle = j * 1.94 + random() * 0.63;
        const dx = Math.cos(angle) * 1.08 * s,
          dz = Math.sin(angle) * 1.08 * s;
        batch.add(
          crown,
          j % 2 ? pine : pineTop,
          x + dx,
          1.87 * s + j * s * 0.33,
          z + dz,
          1.65 * s,
          0.73 * s,
          1.58 * s,
        );
      }
      batch.add(crown, pineTop, x, 3.44 * s, z, 1.22 * s, 0.79 * s, 1.26 * s);
    }
  }
  // The open entrance looks over a low fieldstone wall and a pine-lined stone path.
  const rocks = clay(0x848b79),
    fern = clay(0x6a8065),
    roof = clay(0x495759);
  for (const side of [-1, 1]) {
    const width = 13.3,
      x = side * (3.05 + width / 2),
      z = 23.6;
    batch.add(cube, rocks, x, 0.04, z, width, 1.04, 0.54);
    batch.add(cube, roof, x, 0.62, z, width + 0.18, 0.13, 0.75);
    for (let i = 0; i < 32; i++) {
      const rx = side * (3.13 + random() * (width - 0.2)),
        ry = -0.22 + random() * 0.61;
      batch.add(
        crown,
        m.stone,
        rx,
        ry,
        z - 0.27,
        0.27 + random() * 0.28,
        0.15 + random() * 0.13,
        0.17,
        0,
        random(),
        0.2,
      );
    }
    for (let i = 0; i < 30; i++) {
      const rx = side * (4 + random() * 15),
        rz = 7 + random() * 14,
        size = random();
      batch.add(
        crown,
        i % 4 ? fern : rocks,
        rx,
        -0.42 + size * 0.23,
        rz,
        0.24 + size * 0.73,
        0.12 + size * 0.39,
        0.22 + size * 0.6,
      );
    }
  }
  const hills = [clay(0x92a699), clay(0x6e8d80)];
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * 8;
    batch.add(crown, hills[i % 2], x, -0.57, 47 + (i % 2) * 12, 12 + random() * 5, 4 + random() * 6, 8);
  }
}

function temporaryFigures(parent, gold) {
  const forms = [];
  [
    [0, 3.25],
    [-2.45, 2.62],
    [2.45, 2.62],
  ].forEach(([x, h], index) => {
    const g = new THREE.Group();
    g.position.set(x, index ? 1.02 : 0.84, index ? -8.76 : -8.55);
    const model = makeBatch(g);
    const body = index ? 0.18 : 0.25;
    model.add(round, gold, 0, 0.12 * h, 0, (index ? 0.22 : 0.38) * h, 0.12 * h, 0.21 * h);
    model.add(round, gold, 0, 0.41 * h, 0, body * h, 0.25 * h, 0.14 * h);
    model.add(round, gold, 0, 0.7 * h, 0, 0.128 * h, 0.16 * h, 0.12 * h);
    model.add(round, gold, 0, 0.84 * h, 0, 0.072 * h, 0.085 * h, 0.072 * h);
    model.flush();
    parent.add(g);
    forms.push(g);
  });
  return forms;
}

async function loadAltar(painting, altarGroup, fallback, status) {
  const loader = new GLTFLoader();
  function install(model, index) {
    const central = index === 0,
      mirrored = index === 2,
      s = central ? 3.25 : 2.63;
    model.name = central ? '금동불좌상 (덕수2116)' : '금동보살입상 (덕수2116)';
    model.scale.set(mirrored ? -s : s, s, s);
    model.position.copy(fallback[index].position);
    if (mirrored)
      model.traverse((node) => {
        if (!node.isMesh || !node.geometry.attributes.tangent) return;
        node.geometry = node.geometry.clone();
        const tangents = node.geometry.attributes.tangent;
        for (let i = 0; i < tangents.count; i++) tangents.setW(i, -tangents.getW(i));
      });
    altarGroup.add(model);
    fallback[index].visible = false;
  }
  const tasks = [
    new THREE.TextureLoader().loadAsync(resource('hall-mural.jpg')).then((map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      const mat = painting.material;
      mat.color.set(0xffffff);
      mat.map = map;
      mat.emissive.set(0xffffff);
      mat.emissiveMap = map;
      mat.emissiveIntensity = 0.19;
      mat.needsUpdate = true;
      status.mural = true;
    }),
    loader.loadAsync(resource('buddha.glb')).then(({ scene }) => {
      install(scene, 0);
      status.buddha = true;
    }),
    loader.loadAsync(resource('bodhisattva.glb')).then(({ scene }) => {
      const right = scene.clone(true);
      install(scene, 1);
      install(right, 2);
      status.bodhisattva = true;
    }),
  ];
  const assets = await Promise.allSettled(tasks);
  return assets.every((asset) => asset.status === 'fulfilled');
}

export function createHall(scene) {
  const group = new THREE.Group();
  group.name = '청연당';
  scene.add(group);
  scene.background = new THREE.Color(0xbccac1);
  scene.fog = new THREE.Fog(0xc6c9b6, 17, 66);
  const light = new THREE.HemisphereLight(0xfff7e7, 0xa69c89, 1.49);
  const sun = new THREE.DirectionalLight(0xffedce, 1.7);
  sun.position.set(4.4, 6.5, 4.5);
  const bounce = new THREE.DirectionalLight(0xa6c2c4, 0.55);
  bounce.position.set(-5.5, 4.2, -7.6);
  group.add(light, sun, bounce);

  const m = {
    wine: clay(0x6b332a),
    red: clay(0x984935),
    jade: clay(0x577d6a),
    green: clay(0x355b50),
    wood: clay(0x51382b),
    dark: clay(0x312c26),
    stone: clay(0x85867d),
    plaster: clay(0xe0d7bc),
    paper: painted(paperTexture()),
    gold: metal(0xc69a58),
    bronze: metal(0x8a673b),
    lotusIvory: clay(0xe7d4aa),
    lotusPink: clay(0xdeaa9f),
  };
  m.paper.emissive.set(0xe0cfa1);
  m.paper.emissiveIntensity = 0.13;
  const batching = makeBatch(group);
  const panel = shell(group, m, batching);
  batching.add(cube, m.plaster, 0, 2.71, -11.41, 22.55, 5.48, 0.17);
  const { flames, smoke, statues } = altar(group, batching, m);
  cushions(batching, m);
  lamps(batching, m);
  courtyard(batching, m);
  batching.flush();
  const fallback = temporaryFigures(statues, m.gold);
  const status = (group.userData.hallAssets = { mural: false, buddha: false, bodhisattva: false });
  const ready = loadAltar(panel, statues, fallback, status);
  function update(time) {
    for (let i = 0; i < flames.length; i++) {
      flames[i].scale.y = 0.086 + Math.sin(time * 4.2 + i) * 0.007;
      flames[i].rotation.z = Math.sin(time * 2.3 + i * 1.6) * 0.05;
    }
    smoke.children.forEach((wisp, i) => {
      wisp.rotation.y = Math.sin(time * 0.6 + i * 1.88) * 0.61;
    });
  }
  return { group, ready, update };
}
