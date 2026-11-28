import * as THREE from 'three';
import { seededRandom } from './mesh.js';

function painted(width, height, draw) {
  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  draw(surface.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(surface);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Long rubbed boards, with end joints that stagger from course to course.
export function floorTexture() {
  const random = seededRandom(11981);
  return painted(1536, 1024, (c, w, h) => {
    const rows = 30,
      step = h / rows;
    c.fillStyle = '#37241d';
    c.fillRect(0, 0, w, h);
    const colors = ['#90694c', '#936d51', '#825e46', '#9b7457', '#8e694e', '#a17b5d'];
    for (let row = 0; row < rows; row++) {
      const y = row * step;
      let start = -random() * 450;
      while (start < w) {
        const length = 270 + random() * 390;
        c.fillStyle = colors[Math.floor(random() * colors.length)];
        c.fillRect(start + 1, y + 1.4, length - 1, step - 1.8);
        c.save();
        c.beginPath();
        c.rect(start + 1, y + 2, length - 2, step - 3);
        c.clip();
        for (let k = 0; k < 58; k++) {
          const gy = y + random() * step;
          const drift = (random() - 0.5) * step * 0.66;
          c.beginPath();
          c.moveTo(start, gy);
          c.bezierCurveTo(
            start + length * 0.39,
            gy + drift,
            start + length * 0.64,
            gy - drift * 0.54,
            start + length,
            gy + drift * 0.13,
          );
          c.strokeStyle = k % 3 ? 'rgba(37,20,13,.075)' : 'rgba(253,220,159,.09)';
          c.lineWidth = 0.3 + random() * 1.3;
          c.stroke();
        }
        if (random() > 0.48) {
          const x = start + length * (0.15 + random() * 0.64),
            cy = y + step * 0.55;
          for (let k = 0; k < 4; k++) {
            c.beginPath();
            c.ellipse(x, cy, 5 + k * 7, 1 + k * 1.1, -0.013, 0, Math.PI * 2);
            c.strokeStyle = 'rgba(53,29,18,.14)';
            c.stroke();
          }
        }
        c.restore();
        c.fillStyle = 'rgba(244,214,172,.17)';
        c.fillRect(start, y + 1.4, length, 0.9);
        start += length;
      }
    }
  });
}

// Lotus petals, nested ochre borders and scrolling green foliage on the beam faces.
export function dancheongTexture() {
  const texture = painted(512, 128, (c, w, h) => {
    c.fillStyle = '#265b50';
    c.fillRect(0, 0, w, h);
    for (const [y, color, size] of [
      [0, '#322e25', 7],
      [7, '#ad5c3f', 8],
      [15, '#dab579', 3],
      [19, '#729378', 4],
      [105, '#729378', 4],
      [110, '#dcb87e', 3],
      [114, '#a45b42', 8],
      [122, '#322e25', 6],
    ]) {
      c.fillStyle = color;
      c.fillRect(0, y, w, size);
    }
    for (let center = 0; center <= w; center += 128) {
      c.save();
      c.translate(center, 63);
      for (let i = 0; i < 8; i++) {
        c.save();
        c.rotate((i * Math.PI) / 4);
        c.fillStyle = '#b76449';
        c.strokeStyle = '#e7c387';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(0, -4);
        c.bezierCurveTo(-14, -13, -11, -23, 0, -34);
        c.bezierCurveTo(11, -23, 14, -13, 0, -4);
        c.fill();
        c.stroke();
        c.restore();
      }
      c.fillStyle = '#dfac62';
      c.beginPath();
      c.arc(0, 0, 10, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#6e4233';
      c.beginPath();
      c.arc(0, 0, 3, 0, Math.PI * 2);
      c.fill();
      for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        c.strokeStyle = '#95aa83';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(31, 0);
        c.bezierCurveTo(55, -31, 75, -14, 61, -4);
        c.bezierCurveTo(48, 4, 48, -13, 57, -13);
        c.stroke();
        c.beginPath();
        c.moveTo(34, 6);
        c.bezierCurveTo(48, 22, 61, 24, 72, 11);
        c.stroke();
        c.restore();
      }
      c.restore();
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

export function paperTexture() {
  const random = seededRandom(9903);
  const texture = painted(256, 256, (c, w, h) => {
    c.fillStyle = '#f4e7c5';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4200; i++) {
      const x = random() * w,
        y = random() * h;
      c.strokeStyle = i % 2 ? 'rgba(118,91,58,.10)' : 'rgba(255,249,218,.6)';
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + random() * 7 - 3.5, y + random() * 4 - 2);
      c.lineWidth = 0.32 + random() * 0.48;
      c.stroke();
    }
  });
  return texture;
}

export function softContact() {
  return painted(96, 96, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(38,23,12,.56)');
    g.addColorStop(0.68, 'rgba(44,26,14,.28)');
    g.addColorStop(1, 'rgba(44,26,14,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
}

export function doorwayPlaque(label) {
  return painted(640, 160, (c, w, h) => {
    c.fillStyle = '#343c34';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#b29360';
    c.lineWidth = 5;
    c.strokeRect(9, 9, w - 18, h - 18);
    c.strokeStyle = '#645b42';
    c.lineWidth = 2;
    c.strokeRect(17, 17, w - 34, h - 34);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#e2cd9c';
    c.font = 'bold 77px "AppleMyungjo","Noto Serif CJK KR",serif';
    c.fillText(label, w * 0.5, h * 0.52);
  });
}

export function windowLight() {
  return painted(512, 512, (c, w, h) => {
    c.fillStyle = '#ffefc1';
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = 'rgba(0,0,0,.78)';
    for (let x = 0; x < w; x += 42) c.fillRect(x, 0, 4.5, h);
    for (let y = 0; y < h; y += 66) c.fillRect(0, y, w, 4.5);
    for (let x = 0; x < w; x += 168) c.fillRect(x, 0, 8, h);
    c.globalCompositeOperation = 'destination-in';
    const f = c.createRadialGradient(w * 0.46, h * 0.48, 24, w * 0.46, h * 0.48, w * 0.58);
    f.addColorStop(0, 'rgba(0,0,0,.95)');
    f.addColorStop(0.56, 'rgba(0,0,0,.75)');
    f.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = f;
    c.fillRect(0, 0, w, h);
  });
}
