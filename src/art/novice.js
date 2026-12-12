import * as THREE from 'three';
import { Facets, mixColor } from './mesh.js';
import { LANDMARKS, WORLD_SURFACES } from '../course.js';
import { makeHead, poseFace } from './novice-head.js';
import { currentExpression, poseExpression, poseExpressionArm } from './emote-motion.js';
import { chantBeatAt } from '../practice.js';

const UP = new THREE.Vector3(0, 1, 0);
const panel = 0x899b9f;
const saffron = 0xd57538,
  lightSash = 0xea9b51,
  skin = 0xe6b18f;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const planeMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

function rigid(parent, batch) {
  const part = batch.mesh(planeMaterial);
  // Smooth the stuffed sleeves and soft shoes while keeping the layered fabric seams.
  const normal = part.geometry.attributes.normal,
    points = part.geometry.attributes.position;
  const groups = new Map(),
    keys = [];
  for (let i = 0; i < points.count; i++) {
    const key = [points.getX(i), points.getY(i), points.getZ(i)]
      .map((v) => Math.round(v * 10000))
      .join('/');
    keys.push(key);
    let sum = groups.get(key);
    if (!sum) {
      sum = new THREE.Vector3();
      groups.set(key, sum);
    }
    sum.x += normal.getX(i);
    sum.y += normal.getY(i);
    sum.z += normal.getZ(i);
  }
  for (const sum of groups.values()) sum.normalize();
  keys.forEach((k, i) => {
    const v = groups.get(k);
    normal.setXYZ(i, v.x, v.y, v.z);
  });
  parent.add(part);
  return part;
}
function collar(batch, a, b, width, color) {
  const l = a.map((v, i) => v - (i === 0 ? width : 0)),
    r = a.map((v, i) => v + (i === 0 ? width : 0));
  const L = b.map((v, i) => v - (i === 0 ? width : 0)),
    R = b.map((v, i) => v + (i === 0 ? width : 0));
  batch.quad(l, L, R, r, color);
}
function limbPart(parent, startRadius, endRadius, base, detail) {
  const b = new Facets();
  b.profile(
    0,
    0,
    0,
    [
      [0, startRadius * 0.72, startRadius * 0.78],
      [0.11, startRadius, startRadius],
      [0.39, startRadius * 1.02, startRadius],
      [0.77, endRadius * 1.14, endRadius * 1.08],
      [1, endRadius * 0.88, endRadius * 0.92],
      ...(detail === 'knee'
        ? [
            [1.1, endRadius * 0.72, endRadius * 0.73],
            [1.19, endRadius * 0.42, endRadius * 0.44],
            [1.22, endRadius * 0.09, endRadius * 0.11],
          ]
        : []),
    ],
    11,
    base,
  );
  if (detail === 'cuff') {
    b.profile(
      0,
      0.64,
      0,
      [
        [0, endRadius * 1.26, endRadius * 1.23],
        [0.21, endRadius * 1.17, endRadius * 1.18],
      ],
      11,
      0xabb6ae,
    );
    b.profile(
      0,
      0.9,
      0,
      [
        [0, endRadius * 1.07, endRadius * 1.07],
        [0.08, endRadius * 1.03, endRadius * 1.03],
      ],
      11,
      0xd4c8b1,
    );
  } else if (detail === 'sock') {
    b.profile(
      0,
      0.71,
      0,
      [
        [0, endRadius * 1.17, endRadius * 1.15],
        [0.3, endRadius * 0.98, endRadius * 1.02],
      ],
      11,
      0xcbbfa4,
    );
  }
  return rigid(parent, b);
}
function bone(mesh, a, b) {
  const axis = mesh.userData.axis || (mesh.userData.axis = new THREE.Vector3());
  axis.subVectors(b, a);
  const len = axis.length();
  mesh.position.copy(a);
  mesh.scale.y = len;
  mesh.quaternion.setFromUnitVectors(UP, axis.normalize());
}
function ribbon(parent, x, y, z, length, width, color) {
  const holder = new THREE.Group();
  holder.position.set(x, y, z);
  parent.add(holder);
  const b = new Facets();
  b.quad(
    [-width * 0.5, 0, 0],
    [width * 0.5, 0, 0],
    [width * 0.45, -length * 0.54, 0.038],
    [-width * 0.58, -length * 0.54, 0.044],
    color,
  );
  b.quad(
    [-width * 0.58, -length * 0.54, 0.044],
    [width * 0.45, -length * 0.54, 0.038],
    [width * 0.3, -length, 0.082],
    [-width * 0.43, -length * 0.89, 0.079],
    color,
  );
  b.quad(
    [-width * 0.46, -length * 0.88, 0.08],
    [width * 0.32, -length * 0.94, 0.081],
    [width * 0.34, -length * 0.88, 0.079],
    [-width * 0.48, -length * 0.82, 0.076],
    mixColor(color, 0xf1c992, 0.48),
  );
  rigid(holder, b);
  return holder;
}
let contactMap;
function blobShadow(scene) {
  if (!contactMap) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d'),
      g = ctx.createRadialGradient(32, 32, 5, 32, 32, 32);
    g.addColorStop(0, 'rgba(21,41,46,.58)');
    g.addColorStop(0.46, 'rgba(21,41,46,.37)');
    g.addColorStop(1, 'rgba(21,41,46,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    contactMap = new THREE.CanvasTexture(c);
    contactMap.colorSpace = THREE.SRGBColorSpace;
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: contactMap,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  scene.add(m);
  return m;
}

export function createAvatar(scene, { variant = 'local', appearance = 'boy' } = {}) {
  const mentor = variant === 'mentor',
    girl = appearance === 'girl';
  const shade = mentor ? 0x8e927d : girl ? 0x909b9e : 0x899b9d;
  const group = new THREE.Group(),
    torso = new THREE.Group();
  scene.add(group);
  group.add(torso);
  const b = new Facets();
  b.profile(
    0,
    0,
    0,
    [
      [-0.16, 0.282, 0.186],
      [-0.05, 0.269, 0.174],
      [0.11, 0.22, 0.153],
      [0.31, 0.258, 0.162],
      [0.4, 0.254, 0.142],
      [0.455, 0.108, 0.107],
    ],
    14,
    (j, i) => mixColor(shade, panel, j === 0 ? 0.24 : (i % 3) * 0.115),
    Math.PI / 10,
  );
  b.profile(
    0,
    0.08,
    0,
    [
      [0, 0.25, 0.179],
      [0.093, 0.241, 0.176],
    ],
    14,
    mentor ? 0x9e8258 : saffron,
    Math.PI / 10,
  );
  b.profile(
    0,
    0.107,
    0,
    [
      [0, 0.251, 0.181],
      [0.019, 0.249, 0.181],
    ],
    14,
    mentor ? 0xb7a174 : lightSash,
    Math.PI / 10,
  );
  b.profile(
    0,
    0.147,
    0,
    [
      [0, 0.244, 0.179],
      [0.017, 0.245, 0.179],
    ],
    14,
    mentor ? 0xd9bc7c : 0xe38c42,
    Math.PI / 10,
  );
  // The lapel overlaps across the chest; the diagonal strap continues on the back.
  collar(b, [-0.116, 0.43, -0.092], [-0.078, 0.363, -0.161], 0.025, 0xefdfbc);
  collar(b, [-0.078, 0.363, -0.161], [0.071, 0.226, -0.169], 0.025, 0xefdfbc);
  collar(b, [0.12, 0.433, -0.091], [0.086, 0.369, -0.157], 0.028, 0xf0e4c9);
  collar(b, [0.086, 0.369, -0.157], [-0.122, 0.169, -0.161], 0.028, 0xe6d9bb);
  // The novice's ochre outer cloth folds across one shoulder and falls down the opposite hip.
  const shoulder = [0.195, 0.402, -0.088],
    backEdge = [0.255, 0.36, -0.051],
    inner = [-0.08, 0.16, -0.173],
    outer = [0.046, 0.098, -0.187];
  b.triangle(shoulder, [0.116, 0.34, -0.159], backEdge, 0xb6a07e);
  b.triangle([0.116, 0.34, -0.159], inner, outer, 0xab9273);
  b.triangle([0.116, 0.34, -0.159], outer, backEdge, 0xb49a78);
  b.quad(inner, outer, [-0.006, -0.139, -0.194], [-0.119, -0.156, -0.171], 0xa88e70);
  collar(b, [0.11, 0.333, -0.165], [-0.083, 0.156, -0.18], 0.01, 0xc6ad8a);
  collar(b, [-0.2, 0.423, 0.087], [0.106, 0.214, 0.164], 0.041, 0xa9977c);
  b.profile(
    0.115,
    0.138,
    0.146,
    [
      [0, 0.059, 0.033],
      [0.06, 0.067, 0.034],
      [0.093, 0.043, 0.029],
    ],
    7,
    mentor ? 0x96805b : lightSash,
  );
  // A short over-shoulder scarf drapes onto the back. Breaks run from the nape to the uneven hem.
  const neck = [-0.022, 0.456, 0.102],
    ridge = [0.055, 0.385, 0.174],
    drop = [0.112, 0.215, 0.164];
  b.triangle([-0.205, 0.425, 0.081], [-0.151, 0.347, 0.157], neck, 0xb29a79);
  b.triangle([-0.151, 0.347, 0.157], ridge, neck, 0xbca585);
  b.triangle([-0.151, 0.347, 0.157], drop, ridge, 0x9e866d);
  b.triangle(ridge, drop, [0.206, 0.328, 0.132], 0xaa9275);
  b.triangle(neck, ridge, [0.217, 0.397, 0.097], 0xc5ad8d);
  b.triangle(ridge, [0.206, 0.328, 0.132], [0.217, 0.397, 0.097], 0xaa9171);
  // Split skirt panels cover the upper thigh without binding it during a stride.
  for (const side of [-1, 1]) {
    const p = [side * 0.21, 0.09, 0.072],
      q = [side * 0.035, 0.073, 0.158],
      a = [side * 0.268, -0.152, 0.096],
      e = [side * 0.097, -0.186, 0.152];
    b.quad(p, q, e, a, mixColor(shade, panel, side > 0 ? 0.48 : 0.31));
    b.triangle(q, [side * 0.068, -0.08, 0.177], e, mixColor(shade, panel, 0.26));
  }
  if (mentor)
    b.profile(
      0,
      0.3,
      0,
      [
        [0, 0.29, 0.18],
        [0.097, 0.32, 0.16],
        [0.18, 0.14, 0.13],
      ],
      10,
      0x859076,
    );
  rigid(torso, b);
  const head = makeHead(torso, girl, mentor);
  head.position.set(0, 0.614, -0.007);
  const tails = [
    ribbon(torso, 0.118, 0.147, 0.15, 0.34, 0.071, mentor ? 0xa18a60 : saffron),
    ribbon(torso, 0.094, 0.141, 0.157, 0.24, 0.06, mentor ? 0xaf9b6b : lightSash),
  ];
  const limbs = [];
  for (const s of [-1, 1]) {
    const bootShape = new Facets(),
      handShape = new Facets();
    bootShape.profile(
      0,
      0,
      -0.028,
      [
        [0.015, 0.087, 0.146],
        [0.047, 0.1, 0.161],
        [0.083, 0.105, 0.143],
        [0.13, 0.079, 0.084],
      ],
      11,
      0x706b60,
    );
    bootShape.profile(
      0,
      0.014,
      -0.031,
      [
        [0, 0.09, 0.154],
        [0.023, 0.101, 0.158],
      ],
      11,
      0x9c927d,
    );
    handShape.profile(
      0,
      0,
      0,
      [
        [-0.074, 0.001, 0.001],
        [-0.063, 0.037, 0.043],
        [-0.015, 0.057, 0.06],
        [0.041, 0.052, 0.06],
        [0.067, 0.039, 0.044],
        [0.079, 0.011, 0.016],
      ],
      10,
      skin,
    );
    handShape.profile(
      -s * 0.039,
      0,
      -0.017,
      [
        [-0.032, 0.021, 0.02],
        [0.001, 0.028, 0.025, -s * 0.008, -0.004],
        [0.027, 0.015, 0.016, -s * 0.019, -0.009],
        [0.033, 0.003, 0.004, -s * 0.019, -0.009],
      ],
      9,
      skin,
    );

    limbs.push({
      s,
      thigh: limbPart(group, 0.143, 0.126, 0x737f80, 'knee'),
      shin: limbPart(group, 0.113, 0.084, 0x8f9a96, 'sock'),
      sleeve: limbPart(group, 0.114, 0.098, shade),
      forearm: limbPart(group, 0.099, 0.072, shade, 'cuff'),
      foot: rigid(group, bootShape),
      palm: rigid(group, handShape),
    });
  }
  return { group, torso, head, tails, limbs, shadow: blobShadow(scene), variant };
}
const inPolygon = (poly, x, z) =>
  poly.every(([ax, az], i) => {
    const [bx, bz] = poly[(i + 1) % poly.length];
    return (bx - ax) * (z - az) - (bz - az) * (x - ax) < 0.015;
  });

function prayerStrand(group) {
  const beads = new Facets();
  for (let i = 0; i < 20; i++) {
    const a = (2 * Math.PI * i) / 20;
    const x = 0.069 * Math.cos(a),
      y = 0.114 * Math.sin(a);
    const radius = i === 15 ? 0.027 : 0.018;
    const color = i % 5 === 0 ? 0xdeaf68 : i % 2 ? 0x9b5835 : 0x784329;
    beads.profile(
      x,
      y,
      0,
      [
        [-radius, radius * 0.41, radius * 0.41],
        [0, radius, radius],
        [radius, radius * 0.41, radius * 0.41],
      ],
      7,
      color,
    );
  }
  beads.rod([0, -0.128, 0], [0, -0.163, 0.008], 0.009, 0.007, 0xa25b39);
  beads.rod([0, -0.157, 0.008], [0, -0.203, 0.012], 0.009, 0.021, 0xb95e36);
  return rigid(group, beads);
}

function moktakAndStick(group) {
  const wood = new Facets();
  wood.profile(
    0,
    0,
    0,
    [
      [-0.068, 0.062, 0.049],
      [-0.042, 0.107, 0.077],
      [0.013, 0.12, 0.089],
      [0.061, 0.096, 0.071],
      [0.078, 0.047, 0.033],
    ],
    15,
    (j, i) => mixColor(0x974b29, 0xc88043, (j + (i % 3)) / 8),
  );
  wood.quad(
    [-0.087, 0.005, -0.065],
    [-0.049, 0.001, -0.088],
    [0, 0.002, -0.09],
    [0, 0.012, -0.09],
    0x4e2b21,
  );
  wood.quad(
    [0, 0.002, -0.09],
    [0.047, 0.001, -0.088],
    [0.089, 0.007, -0.064],
    [0, 0.012, -0.09],
    0x4e2b21,
  );
  const handle = [
    [-0.039, 0.058, 0],
    [-0.046, 0.1, 0],
    [-0.027, 0.126, 0],
    [0.024, 0.126, 0],
    [0.045, 0.098, 0],
    [0.039, 0.058, 0],
  ];
  for (let i = 1; i < handle.length; i++)
    wood.rod(handle[i - 1], handle[i], 0.014, 0.014, 0x9e623e);
  const mallet = new Facets();
  mallet.rod([0, 0, 0], [0, 0.205, 0], 0.014, 0.017, 0xb78550);
  mallet.rod([0, 0.186, 0], [0, 0.228, 0], 0.026, 0.024, 0x6d4333);
  return { wood: rigid(group, wood), stick: rigid(group, mallet) };
}

const easeRange = (from, to, value) => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const PUNCH_DURATION = 0.38;
const HIT_DURATION = 0.42;

function computeHitRecoil(r, state, t) {
  if (!r.hit) return { pitch: 0, roll: 0, shiftX: 0, shiftZ: 0 };
  const u = (t - r.hit.start) / HIT_DURATION;
  if (u < 0 || u >= 1) {
    r.hit = null;
    return { pitch: 0, roll: 0, shiftX: 0, shiftZ: 0 };
  }
  const env = Math.sin(Math.PI * Math.pow(u, 0.56)) * (1 - u * 0.32);
  const yaw = state.yaw || 0;
  const dx = r.hit.dirX || 0;
  const dz = r.hit.dirZ || 0;
  const localBack = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const localRight = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return {
    pitch: localBack * 0.38 * env,
    roll: -localRight * 0.3 * env,
    shiftX: localRight * 0.055 * env,
    shiftZ: localBack * 0.068 * env,
  };
}

function hallShadow(r, state, wide, deep, along = 0) {
  r.shadow.visible = true;
  r.shadow.position.set(
    state.x - Math.sin(state.yaw || 0) * along,
    state.y + 0.018,
    state.z - Math.cos(state.yaw || 0) * along,
  );
  r.shadow.rotation.z = state.yaw || 0;
  r.shadow.scale.set(wide, deep, 1);
  r.shadow.material.opacity = 0.82;
}

// Positive X mirrors each arm; Y is measured above the seated hip and Z points back.
// The hands travel from the lap to the chest, soften at the wrists, then settle.
const seatedHands = [
  { elbow: [0.264, 0.131, -0.005], wrist: [0.049, 0.027, -0.267], pitch: 1.08, roll: 0.12 },
  { elbow: [0.31, 0.151, -0.044], wrist: [0.171, 0.147, -0.267], pitch: 0.57, roll: 0.37 },
  { elbow: [0.287, 0.191, -0.088], wrist: [0.052, 0.29, -0.236], pitch: -0.13, roll: 0.05 },
  { elbow: [0.321, 0.158, -0.047], wrist: [0.184, 0.235, -0.268], pitch: 0.77, roll: 0.54 },
  { elbow: [0.285, 0.137, -0.01], wrist: [0.126, 0.077, -0.271], pitch: 1.04, roll: 0.27 },
];

function beginSeiza(r, time) {
  return {
    time,
    facing: r.group.quaternion.clone(),
    pelvis: r.torso.position.clone(),
    torso: r.torso.quaternion.clone(),
    head: r.head.quaternion.clone(),
    limbs: r.limbs.map((l) => ({
      hip: l.thigh.position.clone(),
      knee: l.shin.position.clone(),
      ankle: V(0, l.shin.scale.y, 0).applyQuaternion(l.shin.quaternion).add(l.shin.position),
      foot: l.foot.position.clone(),
      sole: l.foot.quaternion.clone(),
      shoulder: l.sleeve.position.clone(),
      elbow: l.forearm.position.clone(),
      wrist: l.palm.position.clone(),
      palm: l.palm.quaternion.clone(),
    })),
  };
}

function posePractice(r, state, t) {
  const { group, torso, head } = r;
  const bow = state.mode === 'bow',
    pray = state.mode === 'pray',
    chant = state.mode === 'chant';
  const meditation = state.mode === 'meditate' || state.mode === 'sit';
  const hands = seatedHands[state.gesture] || seatedHands[0];
  const entry = r.seizaEntry;
  const settle = entry ? easeRange(0, 0.45, t - entry.time) : 1;
  const handBlend =
    entry || r.meditationTime === undefined
      ? 1
      : 1 - Math.exp(-19 * Math.max(0, t - r.meditationTime));
  r.meditationTime = meditation ? t : undefined;
  const p = Math.min(1, Math.max(0, state.phase || 0));
  const kneel = bow ? easeRange(0.1, 0.32, p) * (1 - easeRange(0.78, 0.97, p)) : 1;
  const fold = bow ? easeRange(0.28, 0.48, p) * (1 - easeRange(0.64, 0.81, p)) : 0;
  const halfBow = bow ? Math.sin(Math.PI * easeRange(0, 0.25, p)) * 0.22 : 0;
  const bead = pray ? Math.sin(Math.PI * p) : 0;
  // Each of the six response beats follows the actual strike in the audio.
  const beat = chantBeatAt(p);
  const stickLift = chant && beat >= 0 && beat < 6 ? Math.sin(Math.PI * (beat % 1)) : 0.52;
  const breath = meditation ? state.breath || 0 : 0;
  const pitch =
    -halfBow - fold * 1.53 - (pray ? 0.075 + bead * 0.045 : chant ? 0.05 - stickLift * 0.027 : 0);
  const hipY = 0.72 - kneel * (meditation ? 0.43 : 0.422) + breath * 0.021;
  const hipZ = meditation ? 0.119 : kneel * 0.085;
  const recoil = computeHitRecoil(r, state, t);
  group.position.set(state.x, state.y, state.z);
  group.rotation.set(0, state.yaw || 0, 0);
  torso.rotation.set(pitch + recoil.pitch * 0.65, 0, recoil.roll * 0.65);
  torso.position.set(recoil.shiftX * 0.6, hipY, hipZ + recoil.shiftZ * 0.6);
  head.rotation.set(
    (meditation
      ? -0.043 + breath * 0.012
      : pray
        ? -0.093
        : chant
          ? -0.047 - stickLift * 0.036
          : -fold * 0.055) +
      recoil.pitch * 0.45,
    0,
    recoil.roll * 0.45,
  );
  if (entry) {
    group.quaternion.slerp(entry.facing, 1 - settle);
    torso.position.lerp(entry.pelvis, 1 - settle);
    torso.quaternion.slerp(entry.torso, 1 - settle);
    head.quaternion.slerp(entry.head, 1 - settle);
  }
  r.tails.forEach((tail, i) => {
    tail.rotation.x = -0.18 + fold * 1.22 - i * 0.16 - breath * 0.055;
    tail.rotation.z = 0.45 + i * 0.2;
  });
  if (pray && !r.beads) r.beads = prayerStrand(group);
  if (chant && !r.moktak) r.moktak = moktakAndStick(group);
  if (r.beads) {
    r.beads.visible = pray;
    r.beads.position.set(0.052 + bead * 0.025, hipY + 0.143 + bead * 0.018, -0.273);
    r.beads.rotation.set(-0.11, 0.46 + bead * 0.25, 0.16 + bead * 0.13);
  }
  if (r.moktak) {
    r.moktak.wood.visible = r.moktak.stick.visible = chant;
    r.moktak.wood.position.set(-0.135, hipY + 0.11, -0.302);
  }
  for (const [i, limb] of r.limbs.entries()) {
    const s = limb.s;
    const hip = V(s * 0.122, hipY - 0.028, hipZ);
    const knee = meditation
      ? V(s * 0.162, 0.132, -0.161)
      : V(s * 0.139, 0.438 - kneel * 0.317, -0.062 - kneel * 0.122);
    const ankle = meditation
      ? V(s * 0.119, 0.102, 0.238)
      : V(s * 0.14, 0.095 + kneel * 0.018, 0.005 + kneel * 0.293);
    const shoulder = V(s * 0.239, hipY + 0.363 * Math.cos(pitch), hipZ + 0.363 * Math.sin(pitch));
    let elbow, wrist;
    if (bow) {
      elbow = V(s * (0.265 + fold * 0.036), hipY + 0.12 - fold * 0.322, -0.03 - fold * 0.336);
      wrist = V(s * (0.046 + fold * 0.238), hipY + 0.268 - fold * 0.486, -0.23 - fold * 0.276);
    } else if (pray) {
      elbow = V(s * 0.25, hipY + 0.11, -0.035);
      wrist = V(
        s * (0.041 + (s > 0 ? bead * 0.019 : 0)),
        hipY + 0.26 + (s > 0 ? bead * 0.023 : 0),
        -0.254,
      );
    } else if (chant) {
      elbow = V(s * 0.262, hipY + 0.135 + (s > 0 ? stickLift * 0.055 : 0), -0.062);
      wrist =
        s < 0
          ? V(-0.138, hipY + 0.213, -0.284)
          : V(0.105, hipY + 0.204 + stickLift * 0.121, -0.282);
      if (s > 0) {
        const tip = V(-0.067 + stickLift * 0.106, hipY + 0.173 + stickLift * 0.354, -0.306);
        bone(r.moktak.stick, wrist, tip);
        r.moktak.stick.scale.y /= 0.228;
      }
    } else {
      elbow = V(s * hands.elbow[0], hipY + hands.elbow[1], hands.elbow[2]);
      wrist = V(s * hands.wrist[0], hipY + hands.wrist[1], hands.wrist[2]);
      if (hands === seatedHands[0]) {
        wrist.y += s * 0.026;
        wrist.z -= s * 0.022;
      }
      elbow.lerp(limb.forearm.position, 1 - handBlend);
      wrist.lerp(limb.palm.position, 1 - handBlend);
    }
    const start = entry?.limbs[i];
    if (start) {
      hip.lerp(start.hip, 1 - settle);
      knee.lerp(start.knee, 1 - settle);
      ankle.lerp(start.ankle, 1 - settle);
      ankle.y += Math.sin(Math.PI * settle) * 0.055;
      shoulder.lerp(start.shoulder, 1 - settle);
      elbow.lerp(start.elbow, 1 - settle);
      wrist.lerp(start.wrist, 1 - settle);
    }
    bone(limb.thigh, hip, knee);
    bone(limb.shin, knee, ankle);
    limb.foot.position.copy(ankle);
    limb.foot.position.y -= start
      ? THREE.MathUtils.lerp(start.ankle.y - start.foot.y, 0.082, settle)
      : 0.082;
    limb.foot.rotation.set(
      meditation ? 0.14 : 0,
      meditation ? Math.PI - s * 0.14 : kneel * Math.PI * s * 0.85,
      0,
    );
    bone(limb.sleeve, shoulder, elbow);
    bone(limb.forearm, elbow, wrist);
    limb.palm.position.copy(wrist);
    if (meditation) {
      limb.palm.rotation.x = THREE.MathUtils.lerp(limb.palm.rotation.x, hands.pitch, handBlend);
      limb.palm.rotation.z = THREE.MathUtils.lerp(limb.palm.rotation.z, s * hands.roll, handBlend);
    } else limb.palm.rotation.set(chant ? 1.12 : fold * 1.5, 0, 0);
    limb.palm.scale.set(1, 1, 1);
    if (start) {
      limb.foot.quaternion.slerp(start.sole, 1 - settle);
      limb.palm.quaternion.slerp(start.palm, 1 - settle);
    }
  }
  if (settle >= 1) r.seizaEntry = undefined;
  hallShadow(
    r,
    state,
    meditation ? 0.86 : 0.91,
    (meditation ? 0.94 : 0.74) + 0.65 * fold,
    fold * 0.16,
  );
}

export function poseAvatar(r, state, t = 0) {
  // Visitors share the physical gesture; their local choice/beat screen stays private.
  const meditation =
    state.mode === 'meditate' || (state.mode === 'sit' && Number.isInteger(state.gesture));
  if (meditation && r.hasPose && r.meditationTime === undefined) r.seizaEntry = beginSeiza(r, t);
  if (!meditation) r.seizaEntry = undefined;
  r.hasPose = true;
  const expression = currentExpression(r, state, t);
  poseFace(r.head, meditation, expression?.kind);
  if (meditation || ['bow', 'pray', 'chant'].includes(state.mode)) return posePractice(r, state, t);
  r.meditationTime = undefined;
  if (r.beads) r.beads.visible = false;
  if (r.moktak) r.moktak.wood.visible = r.moktak.stick.visible = false;
  const { group, torso, head } = r,
    mode = state.mode,
    sit = mode === 'sit',
    hang = mode === 'hang',
    climb = mode === 'climb';
  const air = mode === 'jump' || mode === 'fall',
    run = mode === 'sprint',
    walk = mode === 'walk',
    move = run || walk;
  const p = state.phase || 0,
    breath = sit ? state.breath || 0 : Math.sin(t * 2) * 0.12,
    mentor = r.variant === 'mentor';
  const step = t * (run ? 10.7 : 7.9),
    sway = Math.sin(step),
    bob = move ? Math.abs(Math.cos(step)) * (run ? 0.05 : 0.03) : 0;
  const lift = climb ? (1 - Math.min(1, p * 1.5)) * 0.065 : 0;
  const hipY = sit ? 0.29 : hang ? 0.77 : climb ? 0.73 + Math.max(0, p - 0.58) * 0.23 : 0.72;
  const recoil = computeHitRecoil(r, state, t);
  let punchArm = 0,
    punchWind = 0,
    punchExt = 0,
    punchBlend = 0;
  if (r.punch && !sit && !hang && !climb) {
    const u = (t - r.punch.start) / PUNCH_DURATION;
    if (u >= 0 && u < 1) {
      punchArm = r.punch.arm === -1 ? -1 : 1;
      punchWind = easeRange(0, 0.16, u) * (1 - easeRange(0.16, 0.28, u));
      punchExt = easeRange(0.14, 0.32, u) * (1 - easeRange(0.52, 1.0, u));
      punchBlend = easeRange(0, 0.1, u) * (1 - easeRange(0.68, 1.0, u));
    } else if (u >= 1) {
      r.punch = null;
    }
  }
  const twist = punchArm * (-0.22 * punchWind + 0.46 * punchExt);
  group.position.set(state.x, state.y, state.z);
  group.rotation.set(0, state.yaw || 0, 0);
  torso.position.set(
    (move ? sway * 0.016 : 0) + recoil.shiftX,
    hipY + bob + breath * 0.026 - lift,
    (run ? -0.065 : 0) - punchExt * 0.07 + recoil.shiftZ,
  );
  torso.rotation.set(
    (sit ? -0.025 : run ? -0.22 : walk ? -0.059 : hang ? 0.06 : climb ? -0.25 : 0) -
      punchExt * 0.15 +
      recoil.pitch,
    (move ? sway * 0.077 : 0) + twist,
    (sit ? breath * 0.015 : move ? -sway * 0.043 : 0) + recoil.roll,
  );
  head.rotation.set(
    (hang ? -0.29 : climb ? -0.18 : sit ? 0.08 : run ? 0.05 : 0.01) + recoil.pitch * 0.55,
    (mentor ? Math.sin(t * 0.5) * 0.16 : move ? -sway * 0.065 : Math.sin(t * 0.43) * 0.045) -
      twist * 0.55,
    recoil.roll * 0.45,
  );
  if (expression) poseExpression(r, expression);
  const wind = Math.sin(t * 4.1 - state.z * 0.12);
  r.tails.forEach((tail, i) => {
    tail.rotation.x =
      -(run ? 1.16 : walk ? 0.58 : sit ? 0.18 : 0.28) -
      wind * (run ? 0.13 : 0.085) -
      i * 0.11 -
      punchExt * 0.45;
    tail.rotation.z = 0.55 + i * 0.26 + Math.sin(t * 4.4 + i) * 0.18 + (sit ? breath * 0.15 : 0);
  });

  for (const limb of r.limbs) {
    const s = limb.s,
      stride = s * Math.sin(step),
      raised = Math.max(0, stride),
      rest = Math.sin(t * 1.35 + s) * 0.008;
    let hip = V(s * 0.122, hipY + bob - 0.03, 0),
      knee,
      ankle;
    let shoulder = V(s * 0.239, 0.363, 0).applyEuler(torso.rotation).add(torso.position),
      elbow,
      wrist;
    if (sit) {
      knee = V(s * 0.308, 0.21, -0.146);
      ankle = V(-s * 0.049, 0.103, -0.245 + s * 0.028);
      elbow = V(s * 0.298, 0.48 + breath * 0.028, -0.064);
      wrist = V(s * 0.258, 0.268 + breath * 0.023, -0.162);
    } else if (hang || climb) {
      const tuck = climb ? Math.sin(Math.PI * p) : 0;
      knee = V(s * 0.151, 0.49 + tuck * (s > 0 ? 0.36 : 0.17), -0.096 - tuck * 0.11);
      ankle = V(s * 0.152, 0.115 + tuck * (s > 0 ? 0.35 : 0.11), 0.034 + tuck * 0.12);
      // Grip stays in world space until the body has rolled over the ledge.
      const gripY = LANDMARKS.ledge.y - state.y + 0.016,
        gripZ = LANDMARKS.ledge.z - state.z - 0.017;
      const release = climb ? Math.min(1, Math.max(0, (p - 0.51) / 0.34)) : 0;
      wrist = V(
        s * 0.253,
        gripY * (1 - release) + 0.85 * release,
        gripZ * (1 - release) - 0.08 * release,
      );
      elbow = V(
        s * (0.29 + 0.065 * (1 - release)),
        (shoulder.y + wrist.y) * 0.5 + 0.06 - tuck * 0.06,
        (shoulder.z + wrist.z) * 0.45 + 0.09,
      );
    } else if (air) {
      knee = V(s * 0.151, s === 1 ? 0.6 : 0.39, s === 1 ? -0.23 : 0.09);
      ankle = V(s * 0.15, s === 1 ? 0.32 : 0.17, s === 1 ? 0.01 : 0.29);
      elbow = V(s * 0.38, 1.12, 0.09);
      wrist = V(s * 0.52, 1.2, -0.032);
    } else {
      const length = run ? 0.337 : 0.205,
        forward = move ? -stride * length : 0;
      ankle = V(s * 0.128, 0.09 + (move ? raised * (run ? 0.212 : 0.109) : 0), forward + 0.008);
      knee = V(s * 0.135, 0.438 + bob + raised * (move ? 0.068 : 0), -0.064 + forward * 0.45);
      elbow = V(s * 0.319, torso.position.y + 0.144, move ? stride * 0.154 + 0.02 : 0.068);
      wrist = V(
        s * 0.265,
        torso.position.y + (run ? 0.18 : -0.035) + rest,
        move ? stride * (run ? 0.23 : 0.13) - (run ? 0.2 : 0.072) : -0.056,
      );
      if (mentor && s === 1) {
        elbow = V(0.34, 1.025, 0.005);
        wrist = V(0.3, 1.02, -0.23);
      }
    }
    bone(limb.thigh, hip, knee);
    bone(limb.shin, knee, ankle);
    limb.foot.position.copy(ankle);
    limb.foot.position.y -= 0.093;
    limb.foot.rotation.set(
      hang ? 0.34 : air ? 0.23 : move ? Math.max(0, -stride) * 0.2 : 0,
      sit ? s * 0.72 : 0,
      0,
    );
    if (punchArm && !hang && !climb && !sit) {
      if (s === punchArm) {
        const elbowW = V(s * 0.29, torso.position.y + 0.16, 0.17);
        const wristW = V(s * 0.2, torso.position.y + 0.21, -0.05);
        const elbowS = V(s * 0.15, torso.position.y + 0.3, -0.35);
        const wristS = V(s * 0.04, torso.position.y + 0.33, -0.58);
        elbow.lerp(elbowW, punchWind).lerp(elbowS, punchExt);
        wrist.lerp(wristW, punchWind).lerp(wristS, punchExt);
      } else {
        const elbowG = V(s * 0.27, torso.position.y + 0.13, 0.06);
        const wristG = V(s * 0.15, torso.position.y + 0.28, -0.19);
        const guardMix = punchBlend * 0.85;
        elbow.lerp(elbowG, guardMix);
        wrist.lerp(wristG, guardMix);
      }
    }
    if (punchArm && !hang && !climb && !sit) {
      const fistMix = s === punchArm ? punchBlend : punchBlend * 0.85;
      limb.palm.rotation.set(1.48 * fistMix, s * 0.65 * fistMix, 0);
      limb.palm.scale.set(1 + 0.05 * fistMix, 1 - 0.28 * fistMix, 1 + 0.16 * fistMix);
    } else {
      limb.palm.rotation.set(hang || climb ? 1.15 : sit ? 0.32 : 0, 0, 0);
      limb.palm.scale.set(1, 1, 1);
      if (expression?.weight) poseExpressionArm(torso, limb, elbow, wrist, expression);
    }
    bone(limb.sleeve, shoulder, elbow);
    bone(limb.forearm, elbow, wrist);
    limb.palm.position.copy(wrist);
  }
  if (state.area === 'hall') {
    hallShadow(r, state, 0.93, 0.67);
    return;
  }
  r.shadow.rotation.z = 0;
  const s = WORLD_SURFACES.find((s) => inPolygon(s.polygon, state.x, state.z));
  r.shadow.visible = Boolean(s) && !hang && !climb;
  if (s) {
    const floor = s.heightAt(state.x, state.z),
      height = Math.max(0, state.y - floor);
    r.shadow.position.set(state.x, floor + 0.024, state.z);
    const wide = sit ? 1.33 : 0.93 + height * 0.09;
    r.shadow.scale.set(wide, wide * 0.71, 1);
    r.shadow.material.opacity = Math.max(0.16, 1 - height * 0.27);
  }
}

export function disposeAvatar(rig) {
  rig.group.traverse((obj) => {
    if (obj.isMesh && !obj.geometry.userData.sharedPortrait) obj.geometry.dispose();
  });
  rig.group.removeFromParent();
  rig.shadow.removeFromParent();
  rig.shadow.geometry.dispose();
  rig.shadow.material.dispose();
}
