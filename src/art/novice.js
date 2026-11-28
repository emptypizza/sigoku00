import * as THREE from 'three';
import { Facets, mixColor } from './mesh.js';
import { LANDMARKS, SURFACES } from '../course.js';
import { makeHead } from './novice-head.js';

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
        [-0.068, 0.047, 0.053],
        [-0.015, 0.057, 0.06],
        [0.041, 0.052, 0.06],
        [0.074, 0.044, 0.047],
      ],
      7,
      skin,
    );

    limbs.push({
      s,
      thigh: limbPart(group, 0.143, 0.126, 0x737f80),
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

export function poseAvatar(r, state, t = 0) {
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
  group.position.set(state.x, state.y, state.z);
  group.rotation.y = state.yaw || 0;
  torso.position.set(move ? sway * 0.016 : 0, hipY + bob + breath * 0.026 - lift, run ? -0.065 : 0);
  torso.rotation.set(
    sit ? -0.025 : run ? -0.22 : walk ? -0.059 : hang ? 0.06 : climb ? -0.25 : 0,
    move ? sway * 0.077 : 0,
    sit ? breath * 0.015 : move ? -sway * 0.043 : 0,
  );
  head.rotation.set(
    hang ? -0.29 : climb ? -0.18 : sit ? 0.08 : run ? 0.05 : 0.01,
    mentor ? Math.sin(t * 0.5) * 0.16 : move ? -sway * 0.065 : Math.sin(t * 0.43) * 0.045,
    0,
  );
  const wind = Math.sin(t * 4.1 - state.z * 0.12);
  r.tails.forEach((tail, i) => {
    tail.rotation.x =
      -(run ? 1.16 : walk ? 0.58 : sit ? 0.18 : 0.28) - wind * (run ? 0.13 : 0.085) - i * 0.11;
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
    let shoulder = V(s * 0.239, torso.position.y + 0.363, torso.position.z - (run ? 0.073 : 0)),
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
    bone(limb.sleeve, shoulder, elbow);
    bone(limb.forearm, elbow, wrist);
    limb.palm.position.copy(wrist);
    limb.palm.rotation.x = hang || climb ? 1.15 : sit ? 0.32 : 0;
  }
  const s = SURFACES.find((s) => inPolygon(s.polygon, state.x, state.z));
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
    if (obj.isMesh) obj.geometry.dispose();
  });
  rig.group.removeFromParent();
  rig.shadow.removeFromParent();
  rig.shadow.geometry.dispose();
  rig.shadow.material.dispose();
}
