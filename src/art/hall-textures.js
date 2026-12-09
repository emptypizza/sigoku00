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

// Long weathered cypress/keyaki floorboards with staggered end joints.
export function floorTexture() {
  const random = seededRandom(11981);
  return painted(1536, 1024, (c, w, h) => {
    const rows = 30,
      step = h / rows;
    c.fillStyle = '#2b2019';
    c.fillRect(0, 0, w, h);
    const colors = ['#745b47', '#7b624d', '#69513f', '#826853', '#6f5845', '#876d58'];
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
          c.strokeStyle = k % 3 ? 'rgba(26,16,10,.11)' : 'rgba(220,196,158,.08)';
          c.lineWidth = 0.3 + random() * 1.3;
          c.stroke();
        }
        if (random() > 0.48) {
          const x = start + length * (0.15 + random() * 0.64),
            cy = y + step * 0.55;
          for (let k = 0; k < 4; k++) {
            c.beginPath();
            c.ellipse(x, cy, 5 + k * 7, 1 + k * 1.1, -0.013, 0, Math.PI * 2);
            c.strokeStyle = 'rgba(38,22,13,.16)';
            c.stroke();
          }
        }
        c.restore();
        c.fillStyle = 'rgba(232,208,176,.12)';
        c.fillRect(start, y + 1.4, length, 0.9);
        start += length;
      }
    }
  });
}

// Aged dark keyaki beam faces with subtle patinated bronze & verdigris bracket plates (kazarikanagu).
export function keyakiBeamTexture() {
  const random = seededRandom(4271);
  const texture = painted(512, 128, (c, w, h) => {
    c.fillStyle = '#3c2a1f';
    c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) {
      c.fillStyle = random() > 0.5 ? 'rgba(24,15,10,0.16)' : 'rgba(116,86,62,0.12)';
      c.fillRect(0, y, w, 1.5);
    }
    c.fillStyle = '#261a13';
    c.fillRect(0, 0, w, 9);
    c.fillRect(0, h - 9, w, 9);
    c.fillStyle = '#5c4331';
    c.fillRect(0, 10, w, 4);
    c.fillRect(0, h - 14, w, 4);

    // Tarnished bronze and verdigris metal joint collars along the beam.
    for (let x = 64; x < w; x += 128) {
      c.fillStyle = '#2d3b36';
      c.fillRect(x - 18, 12, 36, h - 24);
      c.strokeStyle = '#9c7d48';
      c.lineWidth = 2;
      c.strokeRect(x - 16, 15, 32, h - 30);
      c.fillStyle = '#627e73';
      c.beginPath();
      c.arc(x, h * 0.5, 9, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#c4a15d';
      c.beginPath();
      c.arc(x, h * 0.5, 3.5, 0, Math.PI * 2);
      c.fill();
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

// Layered dark hinoki cypress-bark fallback thatch before the high-res texture loads.
export function hiwadabukiFallbackTexture() {
  const random = seededRandom(7741);
  const texture = painted(512, 512, (c, w, h) => {
    c.fillStyle = '#3b2e26';
    c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) {
      const shade = Math.floor(random() * 14) - 7;
      c.fillStyle = `rgb(${59 + shade}, ${46 + shade}, ${38 + shade})`;
      c.fillRect(0, y, w, 7);
      c.fillStyle = 'rgba(22,16,12,0.45)';
      c.fillRect(0, y + 6.5, w, 1.5);
    }
    for (let i = 0; i < 1600; i++) {
      const x = random() * w;
      const y = random() * h;
      c.fillStyle = i % 7 === 0 ? 'rgba(92,102,68,0.22)' : 'rgba(130,104,84,0.16)';
      c.fillRect(x, y, 4 + random() * 14, 1.5);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 4);
  return texture;
}

export function paperTexture() {
  const random = seededRandom(9903);
  const texture = painted(256, 256, (c, w, h) => {
    c.fillStyle = '#ede0be';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4200; i++) {
      const x = random() * w,
        y = random() * h;
      c.strokeStyle = i % 2 ? 'rgba(110,84,54,.10)' : 'rgba(255,248,220,.55)';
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
    g.addColorStop(0, 'rgba(32,20,11,.58)');
    g.addColorStop(0.68, 'rgba(38,23,12,.30)');
    g.addColorStop(1, 'rgba(38,23,12,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
}

export function doorwayPlaque(label) {
  return painted(640, 160, (c, w, h) => {
    c.fillStyle = '#241c17';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#b49257';
    c.lineWidth = 5;
    c.strokeRect(9, 9, w - 18, h - 18);
    c.strokeStyle = '#5c4b36';
    c.lineWidth = 2;
    c.strokeRect(17, 17, w - 34, h - 34);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#e4ca8d';
    c.font = 'bold 76px "AppleMyungjo","Noto Serif CJK KR",serif';
    c.fillText(label, w * 0.5, h * 0.52);
  });
}

export function windowLight() {
  return painted(512, 512, (c, w, h) => {
    c.fillStyle = '#f8e6b8';
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = 'rgba(0,0,0,.8)';
    for (let x = 0; x < w; x += 42) c.fillRect(x, 0, 4.5, h);
    for (let y = 0; y < h; y += 66) c.fillRect(0, y, w, 4.5);
    for (let x = 0; x < w; x += 168) c.fillRect(x, 0, 8, h);
    c.globalCompositeOperation = 'destination-in';
    const f = c.createRadialGradient(w * 0.46, h * 0.48, 24, w * 0.46, h * 0.48, w * 0.58);
    f.addColorStop(0, 'rgba(0,0,0,.92)');
    f.addColorStop(0.56, 'rgba(0,0,0,.7)');
    f.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = f;
    c.fillRect(0, 0, w, h);
  });
}
