import * as THREE from 'three';

export function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function mixColor(from, to, t) {
  return new THREE.Color(from).lerp(new THREE.Color(to), Math.max(0, Math.min(1, t)));
}

const vertex = (x, y, z) => new THREE.Vector3(x, y, z);
const unpack = (p) => (p.isVector3 ? p : vertex(...p));

// One vertex-colour draw per scenery layer. A face can carry its own hue without a material switch.
export class Facets {
  constructor() {
    this.positions = [];
    this.colors = [];
  }
  triangle(a, b, c, color) {
    const shade = color.isColor ? color : new THREE.Color(color);
    for (const point of [a, b, c]) {
      const p = unpack(point);
      this.positions.push(p.x, p.y, p.z);
      this.colors.push(shade.r, shade.g, shade.b);
    }
  }
  quad(a, b, c, d, color) {
    this.triangle(a, b, c, color);
    this.triangle(a, c, d, color);
  }
  rings(rings, colors, cap = true) {
    const count = rings[0].length;
    for (let j = 0; j < rings.length - 1; j++) {
      for (let i = 0; i < count; i++) {
        const n = (i + 1) % count;
        const shade = typeof colors === 'function' ? colors(j, i) : colors;
        this.quad(rings[j][i], rings[j + 1][i], rings[j + 1][n], rings[j][n], shade);
      }
    }
    if (cap) {
      const last = rings.at(-1);
      for (let i = 1; i < count - 1; i++)
        this.triangle(
          last[0],
          last[i + 1],
          last[i],
          typeof colors === 'function' ? colors(rings.length - 1, i) : colors,
        );
    }
  }
  profile(x, y, z, levels, segments, color, rotation = 0) {
    const rings = levels.map(([h, rx, rz, ox = 0, oz = 0]) =>
      Array.from({ length: segments }, (_, i) => {
        const angle = rotation + (i * Math.PI * 2) / segments;
        return [x + ox + Math.cos(angle) * rx, y + h, z + oz + Math.sin(angle) * rz];
      }),
    );
    this.rings(rings, color);
  }
  rod(a, b, r1, r2, color, sides = 6) {
    const start = unpack(a),
      end = unpack(b),
      axis = end.clone().sub(start).normalize();
    const tangent = Math.abs(axis.y) < 0.85 ? vertex(0, 1, 0) : vertex(0, 0, 1);
    const u = tangent.cross(axis).normalize(),
      v = u.clone().cross(axis).normalize();
    const ring = (at, radius) =>
      Array.from({ length: sides }, (_, i) => {
        const theta = (i * Math.PI * 2) / sides;
        return at
          .clone()
          .addScaledVector(u, Math.cos(theta) * radius)
          .addScaledVector(v, Math.sin(theta) * radius);
      });
    this.rings([ring(start, r1), ring(end, r2)], color);
  }
  mesh(material = {}) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const surface = material.isMaterial
      ? material
      : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...material });
    return new THREE.Mesh(geometry, surface);
  }
}
