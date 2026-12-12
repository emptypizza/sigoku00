import { FIELD_CUSHIONS } from '../course.js';
import { Facets } from './mesh.js';

// A short timber platform keeps the cushion level across the steps.
function stepPlatform(batch, { x, y, z, base }) {
  for (const dx of [-0.33, 0.33]) for (const dz of [-0.33, 0.33]) {
    batch.profile(x + dx, y, z + dz, [
      [base - y - 0.29, 0.087, 0.087], [-0.22, 0.087, 0.087],
    ], 4, 0x63402f, Math.PI / 4);
  }
  batch.profile(x, y, z, [
    [-0.25, 0.64, 0.64], [-0.207, 0.64, 0.64], [-0.201, 0.68, 0.68], [-0.153, 0.68, 0.68],
  ], 4, (level) => [0x563529, 0xbb8347, 0x916135, 0x68442a][level], Math.PI / 4);
}

// One static scenery mesh for the entire trail.
export function addFieldCushions(scene) {
  const fabric = new Facets();
  for (const pad of FIELD_CUSHIONS) {
    const { x, y, z, base } = pad;
    const stair = pad.surfaceId === 'temple-steps';
    if (stair) stepPlatform(fabric, pad);
    const palette = [0x51372b, 0x915933, 0x14473f, 0xe4ad5e, 0x237068, 0x38877a, 0x2a6c65];
    fabric.profile(x, y, z, [
      [stair ? -0.154 : base - y - 0.12, 0.47, 0.47],
      [-0.13, 0.51, 0.51], [-0.105, 0.54, 0.54],
      [-0.075, 0.58, 0.58], [-0.051, 0.58, 0.58],
      [-0.018, 0.54, 0.54], [0, 0.47, 0.47],
    ], 24, (level, i) => level === 3 && i % 3 === 0 ? 0xffdf94 : palette[level]);

    const point = (a, r) => [x + Math.sin(a) * r, y + 0.005, z + Math.cos(a) * r];
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16, b = a + Math.PI / 16;
      fabric.quad(point(a, 0.423), point(a, 0.45), point(b, 0.45), point(b, 0.423),
        i % 4 === 0 ? 0xffde8d : 0xe2ad68);
      if (i % 4) continue;
      const start = point(a, 0.049), end = point(a, 0.334);
      fabric.triangle(start, point(a - 0.35, 0.18), end, 0xf3ce81);
      fabric.triangle(start, point(a + 0.35, 0.18), end, 0xffe8a7);
    }
    fabric.profile(x, y, z, [[0.002, 0.067, 0.067], [0.009, 0.054, 0.054]], 12, 0xffce68);
  }
  const mesh = fabric.mesh();
  mesh.name = 'Wayside meditation cushions';
  scene.add(mesh);
}
