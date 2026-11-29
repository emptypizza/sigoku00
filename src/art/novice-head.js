import * as THREE from 'three';

const portraitMaterial = new THREE.MeshLambertMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
});

// A smooth-shaded, vertex-colour portrait assembled into one mesh per head.
class Sculpture {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
  }
  sculpt(geo, color, matrix = new THREE.Matrix4()) {
    geo.applyMatrix4(matrix);
    const v = geo.attributes.position,
      ns = geo.attributes.normal,
      colorAttr = geo.attributes.color;
    const tint = new THREE.Color(color);
    const idx = geo.index?.array,
      length = idx?.length ?? v.count;
    for (let i = 0; i < length; i++) {
      const j = idx ? idx[i] : i;
      this.p.push(v.getX(j), v.getY(j), v.getZ(j));
      this.n.push(ns.getX(j), ns.getY(j), ns.getZ(j));
      if (colorAttr)
        this.c.push(
          tint.r * colorAttr.getX(j),
          tint.g * colorAttr.getY(j),
          tint.b * colorAttr.getZ(j),
        );
      else this.c.push(tint.r, tint.g, tint.b);
    }
    geo.dispose();
  }
  oval(x, y, z, rx, ry, rz, color, rotation = 0) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rotation),
      new THREE.Vector3(rx, ry, rz),
    );
    this.sculpt(new THREE.SphereGeometry(1, 18, 12), color, m);
  }
  stroke(points, width, color) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    this.sculpt(new THREE.TubeGeometry(curve, 8, width, 6, false), color);
  }
  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return new THREE.Mesh(g, portraitMaterial);
  }
}

export function makeHead(parent, girl, mentor) {
  const group = new THREE.Group(),
    b = new Sculpture(),
    eyes = new Sculpture(),
    lids = new Sculpture();
  parent.add(group);
  const skin = 0xefbd97,
    blush = 0xde9d89,
    ink = 0x453529,
    hair = girl ? 0x41322e : 0x45372e;
  b.oval(0, 0.01, 0, 0.291, 0.306, 0.251, skin);
  b.oval(0, -0.208, -0.005, 0.102, 0.16, 0.103, skin);
  for (const side of [-1, 1]) {
    b.oval(side * 0.272, -0.027, 0.006, 0.066, 0.082, 0.052, skin, -side * 0.12);
    b.oval(side * 0.313, -0.022, -0.018, 0.02, 0.044, 0.018, blush);
    b.oval(side * 0.181, -0.06, -0.183, 0.047, 0.02, 0.016, 0xe7a68c, side * 0.13);
    eyes.oval(side * 0.097, 0.017, -0.238, 0.026, 0.04, 0.015, ink, -side * 0.09);
    eyes.oval(side * 0.097 - 0.006, 0.03, -0.251, 0.007, 0.009, 0.003, 0xfdf3dc);
    lids.stroke(
      [
        [side * 0.064, 0.015, -0.246],
        [side * 0.096, 0.01, -0.241],
        [side * 0.13, 0.017, -0.228],
      ],
      0.006,
      ink,
    );
    b.stroke(
      [
        [side * 0.066, 0.075, -0.238],
        [side * 0.101, 0.083, -0.232],
        [side * 0.133, 0.075, -0.218],
      ],
      0.0085,
      0x644837,
    );
  }
  b.oval(0, -0.034, -0.25, 0.038, 0.034, 0.033, 0xe8ac87);
  b.stroke(
    [
      [-0.043, -0.11, -0.233],
      [0, -0.123, -0.235],
      [0.044, -0.108, -0.231],
    ],
    0.0075,
    0x9d6755,
  );
  const n = 42,
    rows = 13,
    points = [],
    colors = [],
    indices = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2,
        k = j / rows,
        back = (Math.sin(a) + 1) / 2;
      const perimeter =
        1.08 + (girl ? 1.4 : 0.92) * back + Math.sin(a * 7 + 0.2) * 0.065 + Math.sin(a * 3) * 0.063;
      const theta = k * perimeter,
        fluted = 1 + Math.sin(a * 11 + theta * 2) * 0.01 * k + Math.sin(a * 6 - theta) * 0.009 * k;
      const bulge = girl ? 0.314 : 0.304;
      points.push(
        Math.cos(a) * Math.sin(theta) * bulge * fluted + 0.014 * Math.cos(theta),
        0.03 + Math.cos(theta) * 0.32,
        Math.sin(a) * Math.sin(theta) * 0.27 * fluted + 0.012,
      );
      const highlight =
        0.8 + 0.24 * Math.max(0, Math.sin(a * 12 + theta * 2)) + 0.12 * Math.max(0, -Math.cos(a));
      colors.push(highlight, highlight, highlight);
    }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i,
        c = a + n + 1;
      indices.push(a, c + 1, c, a, a + 1, c + 1);
    }
  const cap = new THREE.BufferGeometry();
  cap.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  cap.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  cap.setIndex(indices);
  cap.computeVertexNormals();
  b.sculpt(cap, hair);
  // Swept bangs, exposed ears and tapered side locks give each cut a visible hairline.
  for (let i = 0; i < (girl ? 6 : 4); i++) {
    const x = (i - (girl ? 2.5 : 1.5)) * (girl ? 0.067 : 0.08) + (girl ? 0 : 0.018);
    const y = (girl ? 0.142 : 0.145) + 0.034 * Math.cos(i * 0.9 + (girl ? 0 : 2));
    const z = -0.218 + Math.abs(x) * 0.12,
      dir = girl ? -0.019 : -0.072;
    const w = girl ? 0.044 : 0.062,
      length = girl ? 0.082 : 0.069;
    const lock = new THREE.SphereGeometry(1, 12, 8);
    const pts = lock.attributes.position;
    for (let j = 0; j < pts.count; j++) {
      const t = (1 - pts.getY(j)) / 2,
        taper = 1 - 0.7 * t * t;
      pts.setXYZ(
        j,
        x + pts.getX(j) * w * taper + dir * t,
        y + pts.getY(j) * length,
        z + pts.getZ(j) * 0.036 - t * 0.018,
      );
    }
    lock.computeVertexNormals();
    b.sculpt(lock, new THREE.Color(hair).multiplyScalar(1.05 + i * 0.016));
  }
  for (const side of [-1, 1]) {
    if (girl) b.oval(side * 0.253, -0.045, -0.059, 0.04, 0.143, 0.097, hair, -side * 0.15);
    else b.oval(side * 0.245, 0.04, -0.073, 0.039, 0.071, 0.087, hair, -side * 0.22);
  }
  if (girl) {
    b.oval(0.036, 0.262, 0.166, 0.119, 0.12, 0.116, hair);
    b.oval(0.045, 0.284, 0.191, 0.097, 0.096, 0.096, 0x4b3930, -0.28);
    b.oval(0.017, 0.166, 0.253, 0.086, 0.021, 0.048, 0xb86945, -0.14);
    b.oval(-0.049, 0.126, 0.257, 0.031, 0.076, 0.025, 0xbd734e, -0.37);
    b.oval(0.064, 0.132, 0.255, 0.029, 0.061, 0.022, 0xdb965f, 0.56);
  } else {
    b.oval(-0.137, 0.23, -0.078, 0.113, 0.068, 0.101, hair, 0.31);
    b.oval(0.107, 0.238, -0.074, 0.094, 0.072, 0.104, 0x4c3c30, -0.27);
  }
  if (mentor) {
    b.oval(0, 0.19, 0.002, 0.383, 0.047, 0.351, 0xb99e71);
    b.oval(0, 0.244, 0.002, 0.29, 0.127, 0.275, 0xbb9e6c);
    b.oval(0, 0.26, 0, 0.286, 0.02, 0.274, 0x937a52);
  }
  group.userData.eyes = eyes.mesh();
  group.userData.lids = lids.mesh();
  group.userData.lids.visible = false;
  group.add(b.mesh(), group.userData.eyes, group.userData.lids);
  return group;
}
