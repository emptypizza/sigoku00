import { WORLD_SURFACES, LANDMARKS } from './course.js';

export const locations = [
  ['검은돌 포구', 'BLACKSTONE HARBOR', '돌담 사이로 난 길을 따라 개울까지 걸어가세요.'],
  ['바람개울', 'WINDBROOK', '바위 끝까지 걸어가 귤색 천을 향해 뛰세요.'],
  ['삼나무 벼랑', 'CEDAR BLUFF', '천이 묶인 바위턱을 향해 정면으로 달려 뛰세요.'],
  ['바람마루', 'WIND CREST', '능선 끝의 전망석에 앉아 세 번 숨을 고르세요.'],
];
export function locationOf(player) {
  if (player.z <= -120 || player.complete) return 3;
  if (player.z <= -72) return 2;
  if (player.z <= -35) return 1;
  return 0;
}
export function taskOf(p) {
  if (p.complete) return '수련을 마쳤습니다. 이곳의 풍경을 간직할 수 있어요.';
  if (p.mode === 'sit') return '멀리 포구를 바라보며 천천히 숨을 고르세요.';
  if (p.mode === 'hang' || p.mode === 'climb') return '양손으로 턱을 짚고 몸을 끌어올립니다.';
  if (p.stage === 1 && p.z < -48) return '도움닫기 후 질주 도약으로 넓은 틈을 건너세요.';
  if (p.stage >= 2 && p.surfaceId === 'farBank')
    return '개울을 건넜어요. 삼나무 사이로 난 길을 따라가세요.';
  if (p.stage >= 3 && p.z < -110) return locations[3][2];
  return locations[locationOf(p)][2];
}

export function compassDisplay(element) {
  const labels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let i = -12; i <= 84; i++) {
    const tick = document.createElement('span');
    tick.className = 'bearing ' + (i % 9 === 0 ? 'major' : 'tick');
    tick.style.left = i * 9 + 'px';
    if (i % 9 === 0) tick.textContent = labels[(((i / 9) % 8) + 8) % 8];
    element.append(tick);
  }
  return (yaw) => {
    const degrees = ((((-yaw * 180) / Math.PI) % 360) + 360) % 360;
    element.style.transform = 'translateX(' + -degrees * 1.8 + 'px)';
  };
}

// A north-up relief map. The outlines and dots of the trail use the physics surfaces.
export function miniMap(canvas) {
  const base = document.createElement('canvas'),
    size = canvas.width;
  base.width = base.height = size;
  const ctx = base.getContext('2d');
  function project(x, z) {
    return [size * (0.49 + x / 220), size * (0.12 + (z + 183) / 297)];
  }
  function path(points) {
    ctx.beginPath();
    points.forEach(([x, z], i) => {
      const [u, v] = project(x, z);
      if (i) ctx.lineTo(u, v);
      else ctx.moveTo(u, v);
    });
    ctx.closePath();
  }
  ctx.fillStyle = '#2b4948';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 7; i++) {
    const pts = [];
    const radius = 111 - i * 13;
    for (let k = 0; k < 100; k++) {
      const a = (k * Math.PI) / 50,
        r =
          radius *
          (1 +
            0.13 * Math.sin(3 * a + 1.8) +
            0.09 * Math.cos(a * 7 + 0.5) +
            0.035 * Math.sin(12 * a));
      pts.push([Math.cos(a) * r * 0.57 - 5, Math.sin(a) * r * 1.05 - 92]);
    }
    path(pts);
    ctx.fillStyle = i % 2 ? '#42594b' : '#485d50';
    ctx.fill();
    ctx.strokeStyle = 'rgba(211,211,166,.3)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  for (const s of WORLD_SURFACES) {
    path(s.polygon);
    ctx.fillStyle = ['temple-floor', 'temple-stage', 'temple-wings'].includes(s.id)
      ? '#d09369'
      : '#a59b75';
    ctx.fill();
  }
  const dots = [LANDMARKS.spawn, { x: 0, z: -54 }, LANDMARKS.ledge, LANDMARKS.seats[0]].map((p) =>
    project(p.x, p.z),
  );
  ctx.strokeStyle = '#f4d19a';
  ctx.setLineDash([4, 5]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(...dots[0]);
  for (const p of dots.slice(1)) ctx.lineTo(...p);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const [x, y] of dots) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ecc896';
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();
  }
  const screen = canvas.getContext('2d');
  let key = '';
  return (p, yaw) => {
    const [x, y] = project(p.x, p.z);
    const next = [Math.round(x), Math.round(y), Math.round(yaw * 12)].join(',');
    if (next === key) return;
    key = next;
    screen.drawImage(base, 0, 0);
    screen.save();
    screen.translate(x, y);
    screen.rotate(-yaw);
    screen.shadowBlur = 6;
    screen.shadowColor = '#292d26';
    screen.fillStyle = '#ffd09c';
    screen.strokeStyle = '#563c2d';
    screen.lineWidth = 2;
    screen.beginPath();
    screen.moveTo(0, -11);
    screen.lineTo(8, 8);
    screen.lineTo(0, 5);
    screen.lineTo(-8, 8);
    screen.closePath();
    screen.fill();
    screen.stroke();
    screen.restore();
  };
}
