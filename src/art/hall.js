import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/addons/loaders/GLTFLoader.js';
import { HALL_CUSHIONS, HALL_ORIGIN } from './hall-layout.js';
import { addHiwadabukiRoofs, addTempleGrounds } from './temple-grounds.js';
import {
  doorwayPlaque,
  floorTexture,
  keyakiBeamTexture,
  paperTexture,
  softContact,
  windowLight,
} from './hall-textures.js';
import { seededRandom } from './mesh.js';

const resource = (file) => new URL('../../assets/hall/' + file, import.meta.url).href;
const clay = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
const painted = (texture) => new THREE.MeshStandardMaterial({ map: texture, roughness: 0.84 });
const metal = (color, glow = 0) =>
  new THREE.MeshStandardMaterial({
    color,
    metalness: 0.42,
    roughness: 0.48,
    emissive: glow,
    emissiveIntensity: 0.2,
  });
const cube = new THREE.BoxGeometry();
const round = new THREE.SphereGeometry(1, 10, 7);
const post = new THREE.CylinderGeometry(0.95, 1, 1, 16);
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

function shell(group, materials, batch, hallFloorMat) {
  const add = batch.add;
  const { keyaki, cedar, hinoki, dark, verdigris, gold, paper, plaster, stone } = materials;
  const front = 4.0;
  const back = -11.25;
  const side = 11.12;
  const beamTrim = keyakiBeamTexture();

  // Continuous aged keyaki & cypress sanctuary floor inside Unlimdang.
  const floor = new THREE.Mesh(flat, hallFloorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -3.62);
  floor.scale.set(23.3, 15.6, 1);
  group.add(floor);
  add(cube, keyaki, 0, -0.37, -3.62, 23.7, 0.72, 16.0);

  // Dark coffered timber ceiling (격천장) & tie-beams with subtle bronze hardware.
  add(cube, dark, 0, 6.08, -3.62, 24, 0.2, 16.6);
  for (let x = -11.4; x <= 11.5; x += 0.92) add(cube, keyaki, x, 5.95, -3.62, 0.14, 0.16, 16.2);
  for (let z = -11.0; z <= 3.8; z += 1.45) add(cube, keyaki, 0, 5.95, z, 22.8, 0.16, 0.14);

  for (const z of [front, 0.05, -3.7, -7.48, back]) {
    add(cube, keyaki, 0, 5.66, z, 22.6, 0.34, 0.4);
    add(cube, cedar, 0, 5.5, z, 22.8, 0.15, 0.46);
    texturedFace(group, beamTrim, 0, 5.53, z + 0.234, 22.6, 0.2, 9);
    texturedFace(group, beamTrim, 0, 5.53, z - 0.234, 22.6, 0.2, 9, Math.PI);
  }
  for (const x of [-side, side]) {
    add(cube, keyaki, x, 5.75, -3.62, 0.3, 0.66, 15.6);
    add(cube, cedar, x, 5.34, -3.62, 0.5, 0.44, 15.6);
    add(cube, verdigris, x, 5.1, -3.62, 0.39, 0.11, 15.6);
    add(cube, plaster, x, 4.49, -3.6, 0.16, 0.98, 15.48);
  }

  // Heavy slatted dark-wood koshido (코시도) screens and warm translucent shoji upper panels.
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
    block(keyaki, 0, 2.45, 0, width, 4.84, 0.16);
    block(paper, 0, 3.06, 0.088, width - 0.18, 2.45, 0.028);
    block(dark, 0, 0.92, 0.092, width - 0.17, 1.56, 0.036);
    block(cedar, 0, 0.92, 0.116, width - 0.36, 1.24, 0.032);
    for (let i = 1; i <= 7; i++) {
      block(keyaki, (i / 8 - 0.5) * (width - 0.17), 3.06, 0.132, 0.036, 2.48, 0.038);
    }
    for (let i = 0; i < 7; i++) {
      block(keyaki, 0, 1.88 + i * 0.38, 0.134, width - 0.17, 0.036, 0.034);
    }
    block(cedar, 0, 1.72, 0.142, width - 0.13, 0.075, 0.068);
    for (const dx of [-1, 1]) block(keyaki, dx * (width / 2 - 0.04), 2.45, 0.12, 0.1, 4.83, 0.09);
    block(keyaki, 0, 4.65, 0.11, width, 0.42, 0.11);
  }

  for (const x of [-9.98, -8.16, -6.34, -4.52, 4.52, 6.34, 8.16, 9.98]) {
    screen(x, front, 1.81, Math.PI);
    screen(x, front + 0.015, 1.81);
    if (Math.abs(x) > 7.2) screen(x, back, 1.81);
  }
  for (const s of [-1, 1]) {
    const x = s * side;
    for (let i = 0; i < 8; i++) screen(x, -10.3 + i * 1.87, 1.85, (-s * Math.PI) / 2);
  }

  const sunlit = new THREE.MeshBasicMaterial({
    map: windowLight(),
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
  });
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

  // Massive aged keyaki sanctuary columns & natural dark wood kumimono brackets.
  const columns = [];
  for (const x of [-11.12, -7.35, -3.66, 3.66, 7.35, 11.12]) {
    for (const z of [front, back]) columns.push([x, z]);
  }
  for (const z of [-7.47, -3.7, 0.05]) {
    for (const x of [-side, side]) columns.push([x, z]);
  }
  for (const [x, z] of columns) {
    add(post, keyaki, x, 2.68, z, 0.285, 4.9, 0.285);
    add(disc, stone, x, 0.115, z, 0.4, 0.23, 0.4);
    add(disc, dark, x, 0.27, z, 0.32, 0.11, 0.32);
    add(disc, cedar, x, 5.02, z, 0.33, 0.2, 0.33);
    for (let k = 0; k < 3; k++) {
      add(cube, k % 2 ? keyaki : cedar, x, 5.13 + k * 0.14, z, 0.68 + k * 0.32, 0.17, 0.4);
      add(cube, k % 2 ? cedar : keyaki, x, 5.16 + k * 0.14, z, 0.41, 0.15, 0.68 + k * 0.31);
      add(cube, dark, x, 5.22 + k * 0.14, z, 0.43, 0.07, 0.45);
    }
  }

  // Ornamental gilt-framed back wall for the Unlimdang mural.
  add(cube, dark, 0, 2.82, -10.8, 14.88, 5.65, 0.18);
  add(cube, gold, 0, 2.85, -10.678, 14.44, 5.39, 0.035);
  const canvasPanel = new THREE.Mesh(flat, clay(0x523e28));
  canvasPanel.name = 'Unlimdang mural';
  canvasPanel.position.set(0, 2.86, -10.642);
  canvasPanel.scale.set(14.31, 5.29, 1);
  group.add(canvasPanel);
  for (const x of [-7.42, 7.42]) {
    add(cube, keyaki, x, 2.75, -10.55, 0.22, 5.55, 0.26);
    add(cube, gold, x, 2.77, -10.4, 0.025, 5.13, 0.019);
  }
  for (const z of [back, front]) {
    add(cube, dark, 0, 5.88, z, 23.6, 0.3, 0.45);
    add(cube, cedar, 0, 6.05, z, 24.1, 0.14, 0.53);
  }

  // Carved dark-hinoki & antique-gold doorway plaques.
  const sign = new THREE.Mesh(flat, painted(doorwayPlaque('구 름 무 대')));
  sign.position.set(0, 4.9, front - 0.26);
  sign.scale.set(3.25, 0.78, 1);
  sign.rotation.y = Math.PI;
  group.add(sign);
  const hallName = new THREE.Mesh(flat, painted(doorwayPlaque('운 림 당')));
  hallName.position.set(0, 4.91, front + 0.264);
  hallName.scale.set(3.28, 0.8, 1);
  group.add(hallName);
  add(cube, dark, 0, 4.91, front, 3.4, 0.86, 0.46);
  return canvasPanel;
}

function cushionGeometry() {
  const perimeter = [];
  const vertices = [];
  const triangles = [];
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
      const a = row * count + i;
      const b = row * count + ((i + 1) % count);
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
  const linen = clay(0xffffff);
  const piping = clay(0x4b463d);
  const random = seededRandom(5018);
  const contacts = new THREE.MeshBasicMaterial({
    map: softContact(),
    transparent: true,
    depthWrite: false,
  });
  const fabric = [0x616d6b, 0x5c666a, 0x6c6e63, 0x576362, 0x676b64, 0x5d645e];
  for (const { x, z } of HALL_CUSHIONS) {
    const tilt = (random() - 0.5) * 0.024;
    const col = fabric[Math.floor(random() * fabric.length)];
    batch.add(flat, contacts, x, 0.006, z, 1.77, 1.45, 1, -Math.PI / 2);
    batch.add(pillow, materials.dark, x, 0.038, z, 1.32, 0.059, 1.0, 0, tilt);
    batch.add(pillow, piping, x, 0.066, z, 1.34, 0.043, 1.016, 0, tilt);
    batch.add(pillow, linen, x, 0.09, z, 1.32, 0.105, 1.0, 0, tilt, 0, col);
  }
}

function incenseWispGroup(parent, x, y, z, count, heightScale = 1) {
  const smoke = new THREE.Group();
  smoke.position.set(x, y, z);
  for (let i = 0; i < count; i++) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.045, 0.18 * heightScale, -0.01),
      new THREE.Vector3(-0.055, 0.42 * heightScale, 0.025),
      new THREE.Vector3(0.045, 0.68 * heightScale, 0.02),
      new THREE.Vector3(0.09, 0.92 * heightScale, -0.05),
    ]);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe6e1cd,
      transparent: true,
      opacity: 0.14 - i * 0.025,
      depthWrite: false,
    });
    const wisp = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 18, 0.012 + i * 0.004, 4, false),
      mat,
    );
    wisp.position.set((i - (count - 1) / 2) * 0.06, 0, 0);
    smoke.add(wisp);
  }
  parent.add(smoke);
  return smoke;
}

function altar(group, batch, m) {
  const add = batch.add;
  const z = -8.52;
  add(cube, m.dark, 0, 0.12, z, 8.0, 0.24, 2.73);
  add(cube, m.keyaki, 0, 0.43, z, 7.78, 0.46, 2.6);
  add(cube, m.gold, 0, 0.7, z, 7.96, 0.066, 2.72);
  add(cube, m.dark, 0, 0.8, z, 8.05, 0.14, 2.86);
  texturedFace(group, keyakiBeamTexture(), 0, 0.443, z + 1.306, 7.6, 0.295, 4);

  const flames = [];
  const candleWax = clay(0xead1a0);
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
        const rx = x + (i - 1.5) * 0.15;
        const rz = cz + ((i % 2) - 0.5) * 0.17;
        const h = 0.99 + (i % 3) * 0.18;
        add(post, m.verdigris, rx, 0.76 + (h - 0.76) / 2, rz, 0.016, h - 0.76, 0.016);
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

  // Gilt altar vessels & offering incense table.
  for (const x of [-1.08, -0.56, 0, 0.56, 1.08]) {
    add(disc, m.gold, x, 0.91, -7.64, 0.135, 0.04, 0.135);
    add(round, m.bronze, x, 0.97, -7.64, 0.143, 0.086, 0.143);
    add(torus, m.gold, x, 1.007, -7.64, 0.13, 0.13, 0.13, Math.PI / 2);
  }
  const sand = clay(0xad9980);
  add(cube, m.keyaki, 0, 0.34, -5.88, 2.34, 0.16, 0.71);
  for (const x of [-0.91, 0.91]) add(cube, m.dark, x, 0.166, -5.88, 0.16, 0.33, 0.55);
  add(round, m.bronze, 0.03, 0.56, -5.88, 0.23, 0.17, 0.22);
  add(disc, m.gold, 0.03, 0.665, -5.88, 0.21, 0.037, 0.19);
  add(disc, sand, 0.03, 0.69, -5.88, 0.17, 0.028, 0.151);
  for (let i = 0; i < 3; i++) {
    add(
      post,
      m.keyaki,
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
  }

  // Grand standing cast-bronze stage censer (대향로) off-center on Cloud Stage (keeps x=0 walkway open).
  const cx = 2.6;
  const cz = 5.9;
  add(disc, m.stone, cx, 0.14, cz, 0.64, 0.28, 0.64);
  add(post, m.bronze, cx, 0.48, cz, 0.24, 0.42, 0.24);
  add(round, m.bronze, cx, 0.78, cz, 0.52, 0.32, 0.52);
  add(torus, m.gold, cx, 0.94, cz, 0.49, 0.49, 0.49, Math.PI / 2);
  add(disc, sand, cx, 0.95, cz, 0.42, 0.05, 0.42);
  for (let i = -1; i <= 1; i++) {
    add(post, m.cedar, cx + i * 0.07, 1.15, cz, 0.011, 0.38, 0.011, 0, 0, i * 0.07);
  }

  const innerSmoke = incenseWispGroup(group, 0, 1.015, -5.88, 3, 0.85);
  const stageSmoke = incenseWispGroup(group, cx, 1.32, cz, 4, 1.35);

  const statues = new THREE.Group();
  group.add(statues);
  return { flames, smokes: [innerSmoke, stageSmoke], statues };
}

function lamps(batch, m) {
  const glow = clay(0xeec088);
  glow.emissive.set(0xf5b978);
  glow.emissiveIntensity = 0.34;
  // Interior & Cloud Stage veranda hexagonal bronze hanging lanterns (tsuridoro).
  for (const [x, z, y] of [
    [-7, -5.5, 4.75],
    [7, -5.5, 4.75],
    [-7, 1.5, 4.75],
    [7, 1.5, 4.75],
    [-5.5, -9.2, 4.75],
    [-2.8, -9.2, 4.75],
    [2.8, -9.2, 4.75],
    [5.5, -9.2, 4.75],
    [-6.2, 5.1, 4.25],
    [-2.4, 5.1, 4.25],
    [2.4, 5.1, 4.25],
    [6.2, 5.1, 4.25],
  ]) {
    batch.add(post, m.bronze, x, y + 0.58, z, 0.017, 0.88, 0.017);
    batch.add(post, glow, x, y, z, 0.21, 0.32, 0.21);
    batch.add(disc, m.dark, x, y + 0.2, z, 0.31, 0.07, 0.31);
    batch.add(disc, m.bronze, x, y - 0.19, z, 0.24, 0.05, 0.24);
    for (let k = 0; k < 3; k++) {
      batch.add(torus, m.bronze, x, y, z, 0.22, 0.28, 0.22, 0, (k * Math.PI) / 3);
    }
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

async function loadAltar(painting, roofMaterial, stageWoodMat, hallWoodMat, altarGroup, fallback, status) {
  const loader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();

  function install(model, index) {
    const central = index === 0;
    const mirrored = index === 2;
    const s = central ? 3.25 : 2.63;
    model.name = central ? '금동불좌상 (덕수2116)' : '금동보살입상 (덕수2116)';
    model.scale.set(mirrored ? -s : s, s, s);
    model.position.copy(fallback[index].position);
    if (mirrored) {
      model.traverse((node) => {
        if (!node.isMesh || !node.geometry.attributes.tangent) return;
        node.geometry = node.geometry.clone();
        const tangents = node.geometry.attributes.tangent;
        for (let i = 0; i < tangents.count; i++) tangents.setW(i, -tangents.getW(i));
      });
    }
    altarGroup.add(model);
    fallback[index].visible = false;
  }

  const tasks = [
    texLoader.loadAsync(resource('unlimdang-mural.jpg')).then((map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      const mat = painting.material;
      mat.color.set(0xffffff);
      mat.map = map;
      mat.emissive.set(0xffffff);
      mat.emissiveMap = map;
      mat.emissiveIntensity = 0.2;
      mat.needsUpdate = true;
      status.mural = true;
    }),
    texLoader.loadAsync(resource('hiwadabuki-roof.jpg')).then((map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(6, 4);
      map.anisotropy = 4;
      roofMaterial.map = map;
      roofMaterial.needsUpdate = true;
      status.roof = true;
    }),
    texLoader.loadAsync(resource('keyaki-wood.jpg')).then((map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.anisotropy = 4;

      const stageTex = map.clone();
      stageTex.repeat.set(1.15, 1.15);
      stageTex.needsUpdate = true;
      stageWoodMat.map = stageTex;
      stageWoodMat.color.set(0xccbca9);
      stageWoodMat.needsUpdate = true;

      const hallTex = map.clone();
      hallTex.repeat.set(6.4, 4.3);
      hallTex.needsUpdate = true;
      hallWoodMat.map = hallTex;
      hallWoodMat.color.set(0xb5a392);
      hallWoodMat.needsUpdate = true;
      status.wood = true;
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
  group.name = '운림당';
  group.position.set(HALL_ORIGIN.x, HALL_ORIGIN.y, HALL_ORIGIN.z);
  group.rotation.y = Math.PI;
  scene.add(group);

  const m = {
    keyaki: clay(0x3b2a20),
    cedar: clay(0x523c2c),
    hinoki: clay(0xcbbba0),
    dark: clay(0x261e19),
    stone: clay(0x7c7e74),
    plaster: clay(0xd7cfbd),
    verdigris: metal(0x57786d),
    paper: painted(paperTexture()),
    gold: metal(0xc59b57),
    bronze: metal(0x6e5437),
    lotusIvory: clay(0xe7d4aa),
    lotusPink: clay(0xdeaa9f),
    leaf: new THREE.MeshLambertMaterial({ color: 0xffffff }),
  };
  m.paper.emissive.set(0xe0cfa1);
  m.paper.emissiveIntensity = 0.13;

  const fallbackPlanks = floorTexture();
  const stageWoodMat = new THREE.MeshStandardMaterial({
    map: fallbackPlanks,
    color: 0xc2b29f,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  const hallWoodMat = painted(fallbackPlanks);
  hallWoodMat.color.set(0xab9889);

  const batching = makeBatch(group);
  const panel = shell(group, m, batching, hallWoodMat);
  batching.add(cube, m.plaster, 0, 2.71, -11.41, 22.55, 5.48, 0.17);
  const { flames, smokes, statues } = altar(group, batching, m);
  cushions(batching, m);
  lamps(batching, m);
  const { roofMaterial } = addHiwadabukiRoofs(group);
  addTempleGrounds(group, batching, m, stageWoodMat);
  batching.flush();

  const fallback = temporaryFigures(statues, m.gold);
  const status = (group.userData.hallAssets = {
    mural: false,
    roof: false,
    wood: false,
    buddha: false,
    bodhisattva: false,
  });
  const ready = loadAltar(panel, roofMaterial, stageWoodMat, hallWoodMat, statues, fallback, status);

  function update(time) {
    for (let i = 0; i < flames.length; i++) {
      flames[i].scale.y = 0.086 + Math.sin(time * 4.2 + i) * 0.007;
      flames[i].rotation.z = Math.sin(time * 2.3 + i * 1.6) * 0.05;
    }
    for (const smoke of smokes) {
      smoke.children.forEach((wisp, i) => {
        wisp.rotation.y = Math.sin(time * 0.6 + i * 1.88) * 0.61;
      });
    }
  }
  return { group, ready, update };
}
