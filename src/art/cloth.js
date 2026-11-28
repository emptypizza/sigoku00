import * as THREE from 'three';
import { LANDMARKS, SURFACES } from '../course.js';
import { Facets } from './mesh.js';

function crestTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 192;
  const c = canvas.getContext('2d');
  c.fillStyle = '#ce642f';
  c.fillRect(0, 0, 384, 192);
  c.fillStyle = '#e78746';
  c.fillRect(11, 0, 7, 192);
  c.fillRect(27, 0, 3, 192);
  c.fillStyle = '#b1542b';
  c.fillRect(0, 0, 8, 192);
  c.fillStyle = '#f4d6a1';
  c.fillRect(0, 13, 384, 3);
  c.fillRect(0, 178, 384, 3);
  c.strokeStyle = '#f6d7a6';
  c.lineWidth = 7;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  // Two open loops meet as the island's wind-knot mark.
  c.beginPath();
  c.moveTo(80, 96);
  c.bezierCurveTo(103, 61, 139, 59, 142, 82);
  c.bezierCurveTo(145, 107, 99, 127, 91, 108);
  c.bezierCurveTo(82, 86, 132, 65, 157, 96);
  c.bezierCurveTo(135, 127, 111, 143, 100, 127);
  c.stroke();
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(160, 94);
  c.quadraticCurveTo(195, 89, 220, 72);
  c.stroke();
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  return t;
}

function flag(scene, posts, texture, x, y, z, height, length, depth, angle, phase) {
  const pole = [x, y, z];
  posts.rod(pole, [x, y + height + 0.13, z], 0.068, 0.045, 0x6e6250, 8);
  const point = (t, dy = 0) => [x + Math.cos(angle) * t, y + height + dy, z + Math.sin(angle) * t];
  posts.rod(point(-0.11, 0.02), point(0.18, 0.02), 0.041, 0.039, 0x94846b, 6);
  for (let i = 0; i < 4; i++)
    posts.rod(
      [x, y + height - depth - 0.03 + i * 0.047, z],
      [x, y + height - depth + i * 0.047, z],
      0.076,
      0.076,
      0xbfad81,
      8,
    );
  const gridX = 16,
    gridY = 4,
    positions = [],
    uvs = [],
    indices = [];
  for (let j = 0; j <= gridY; j++)
    for (let i = 0; i <= gridX; i++) {
      const u = i / gridX,
        v = j / gridY;
      // Fork at the free end while leaving the crest undistorted.
      const cut = Math.max(0, (u - 0.72) / 0.28) * Math.max(0, 1 - Math.abs(v - 0.5) * 2) * 0.19;
      positions.push((u - cut) * length, -v * depth, 0);
      uvs.push(u, 1 - v);
    }
  for (let j = 0; j < gridY; j++)
    for (let i = 0; i < gridX; i++) {
      const a = j * (gridX + 1) + i,
        b = a + 1,
        c = a + gridX + 1,
        d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
  const banner = new THREE.Mesh(geo, material);
  banner.position.set(x, y + height, z);
  banner.rotation.y = -angle;
  geo.computeBoundingSphere();
  geo.boundingSphere.radius += 1;
  scene.add(banner);
  const attr = geo.attributes.position;
  return (t) => {
    for (let j = 0; j <= gridY; j++)
      for (let i = 0; i <= gridX; i++) {
        const k = j * (gridX + 1) + i,
          u = i / gridX,
          v = j / gridY;
        const wave = t * 3.1 - u * 8 + phase;
        attr.setZ(k, u * (Math.sin(wave) * 0.105 + Math.sin(wave * 0.61 - v * 1.3) * 0.055) * length);
        attr.setY(k, positions[k * 3 + 1] + u * (Math.sin(wave * 0.71) * 0.065 - u * 0.05) * depth);
      }
    attr.needsUpdate = true;
  };
}

export function addWaymarks(scene) {
  const batch = new Facets(),
    texture = crestTexture(),
    updates = [];
  const marks = [
    // One pennant at the mouth of the port frames the first route, then repeats only at destinations.
    [2.48, -3, SURFACES[1], 3.04, 1.24, 0.62, 0.12],
    [1.75, -51.6, SURFACES[3], 1.55, 0.84, 0.35, 0.16],
    [2.7, -66.75, SURFACES[4], 1.81, 1.02, 0.46, -0.24],
    [1.85, LANDMARKS.ledge.z - 0.2, SURFACES[7], 1.65, 0.96, 0.43, 0.21],
    [2.28, -178.65, SURFACES.at(-1), 5.9, 2.71, 0.97, -0.15],
  ];
  for (let i = 0; i < marks.length; i++) {
    const [x, z, s, h, l, d, a] = marks[i];
    updates.push(flag(scene, batch, texture, x, s.heightAt(x, z), z, h, l, d, a, i * 0.87));
  }
  scene.add(batch.mesh());
  return (t) => updates.forEach((f) => f(t));
}
