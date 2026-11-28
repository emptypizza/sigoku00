import * as THREE from 'three';
import { createRunner, LANDMARKS, SURFACES } from './course.js';
import { createWorld, createAvatar, poseAvatar, disposeAvatar } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { connectIsland } from './shared.js';
import { mountIcons, icon } from './icons.js';
import { locations, locationOf, taskOf, miniMap, compassDisplay } from './navigation.js';

const el = (id) => document.getElementById(id);
const canvas = el('world'),
  sheet = el('sheet'),
  action = el('action'),
  boot = el('boot');
const shared = document.querySelector('meta[name="island-mode"]').content === 'shared';
const runner = createRunner(),
  player = runner.state,
  audio = createAudio();
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(54, 1, 0.07, 1000);
const peers = new Map(),
  history = [];
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
} catch {
  boot.innerHTML = '이 섬은 WebGL 2가 필요합니다.<br>브라우저의 그래픽 가속을 켜고 새로고침해 주세요.';
  throw new Error('WebGL 2 unavailable');
}
renderer.outputColorSpace = THREE.SRGBColorSpace;
const appearance = crypto.getRandomValues(new Uint8Array(1))[0] & 1 ? 'girl' : 'boy';
player.appearance = appearance;
const world = createWorld(scene),
  local = createAvatar(scene, { variant: 'local', appearance });
const showMap = miniMap(el('map')),
  showCompass = compassDisplay(el('bearings'));
let yaw = 0,
  tilt = 0,
  cameraSnap = true,
  seatMix = 0,
  noticeTimer,
  seatPending = false;
let lastTime = performance.now(),
  paintedAt = 0,
  lastUi = '',
  lastMode = '',
  uiAction,
  network;
const eye = new THREE.Vector3(),
  look = new THREE.Vector3(),
  focus = new THREE.Vector3();

function resize() {
  renderer.setPixelRatio(
    Math.min(devicePixelRatio, matchMedia('(pointer:coarse)').matches ? 1.65 : 1.8),
  );
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  camera.aspect = canvas.clientWidth / canvas.clientHeight;
  camera.fov = camera.aspect < 0.8 ? 65 : 54;
  camera.updateProjectionMatrix();
  cameraSnap = true;
}
function announce(message) {
  const box = el('notice');
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => box.classList.remove('show'), 2350);
}
function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
function updateSound() {
  const label = audio.muted ? '소리 켜기' : '소리 끄기',
    b = el('sound');
  b.setAttribute('aria-label', label);
  b.title = label;
  b.setAttribute('aria-pressed', String(!audio.muted));
  b.firstElementChild.innerHTML = icon(audio.muted ? 'mute' : 'sound');
}
function openSheet(html) {
  input.reset();
  el('sheet-body').innerHTML = html;
  if (!sheet.open) sheet.showModal();
}
function journal() {
  if (sheet.open) return;
  const current = locationOf(player),
    touch = matchMedia('(pointer:coarse)').matches;
  const items = locations
    .map(
      ([name, , hint], i) =>
        '<li class="' +
        (current === i ? 'active' : '') +
        '"><b>' +
        name +
        '</b> ' +
        (current === i ? '· 현재 위치' : '') +
        '<small>' +
        hint +
        '</small></li>',
    )
    .join('');
  openSheet(
    '<h2>산책 수첩</h2><h3>첫 코스 · 바람마루</h3><ol>' +
      items +
      '</ol><h3>조작법</h3><p>' +
      (touch
        ? '왼쪽 화면을 짧게 밀어 걷고, 끝까지 밀어 질주합니다. 스틱을 유지한 채 오른손으로 점프를 누르세요. 오른쪽 빈 화면을 밀면 둘러볼 수 있습니다.'
        : 'WASD · ㅈㅁㄴㅇ · 방향키로 이동합니다. Shift를 누르면 질주하고, Space로 도약합니다. F로 대화하거나 앉고, 마우스를 드래그해 둘러봅니다.') +
      '</p><button type="button" class="sheet-btn" id="restart-run">포구에서 다시 시작</button>',
  );
  el('restart-run').onclick = () => {
    sheet.close();
    restart();
  };
}
function stand() {
  if (runner.stand()) {
    network?.seat(false);
    input.reset();
    announce('전망석에서 일어났습니다.');
  }
}
async function interact() {
  if (sheet.open || seatPending) return;
  const near = runner.nearby();
  if (near === 'talk') {
    openSheet(
      '<h2>포구의 선배</h2><p>“저 천이 보이는 바위까지 뛰어 봐.”</p><button class="sheet-btn" id="walk-on">계속 걷기</button>',
    );
    el('walk-on').onclick = () => sheet.close();
  } else if (near === 'stand') stand();
  else if (near === 'sit') {
    seatPending = true;
    input.reset();
    const preferred = player.x > 0 ? 1 : 0;
    try {
      const seat = shared ? await network.seat(true, preferred) : preferred;
      if (seat === null) {
        announce('지금은 빈 전망석이 없습니다.');
        return;
      }
      if (!runner.sit(seat)) network?.seat(false);
    } finally {
      seatPending = false;
    }
  }
}
function restart() {
  if (player.seat !== null) network?.seat(false);
  runner.restart();
  input.reset();
  yaw = tilt = seatMix = 0;
  cameraSnap = true;
  announce('검은돌 포구로 돌아왔습니다.');
  canvas.focus();
}
function savePhoto() {
  renderer.render(scene, camera);
  canvas.toBlob((blob) => {
    if (!blob) {
      announce('사진을 저장하지 못했습니다. 다시 시도해 주세요.');
      return;
    }
    const href = URL.createObjectURL(blob),
      link = document.createElement('a');
    link.href = href;
    link.download = '바람매듭-바람마루.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 10000);
    announce('바람마루 풍경을 PNG로 저장했습니다.');
  }, 'image/png');
}
const input = createInput({
  canvas,
  jumpButton: el('jump'),
  sheet,
  onAction: interact,
  onEscape: () => {
    if (sheet.open) sheet.close();
    else stand();
  },
  onJournal: journal,
  onGesture: () => audio.start(),
  onLook: (dx, dy) => {
    yaw -= dx * 0.006;
    tilt = THREE.MathUtils.clamp(tilt + dy * 0.006, -0.45, 0.78);
  },
});
mountIcons();
updateSound();
el('sound').onclick = () => {
  audio.toggle();
  updateSound();
  canvas.focus();
};
el('journal-open').onclick = el('map-open').onclick = journal;
// Opening the dialog already cleared the controls. Its deferred close event may
// arrive after the first new movement key has been pressed on the canvas.
sheet.addEventListener('close', () => canvas.focus());
action.onclick = () => {
  audio.start();
  interact();
  if (!sheet.open) canvas.focus();
};
el('photo').onclick = savePhoto;
el('again').onclick = restart;

function receivePeers(states) {
  const seen = new Set();
  for (const s of states) {
    seen.add(s.id);
    if (!peers.has(s.id))
      peers.set(s.id, {
        rig: createAvatar(scene, { variant: 'visitor', appearance: s.appearance }),
        draw: { ...s },
        target: s,
      });
    const peer = peers.get(s.id);
    peer.target = s;
  }
  for (const [id, peer] of peers)
    if (!seen.has(id)) {
      disposeAvatar(peer.rig);
      peers.delete(id);
    }
}
if (shared) {
  el('presence').textContent = '동행 연결 중';
  network = connectIsland({
    appearance,
    onPeers: receivePeers,
    onStatus: (s) => setText(el('presence'), s),
    onDisconnect: () => {
      if (player.seat !== null) runner.stand();
    },
  });
}
function renderPeers(dt, t) {
  for (const peer of peers.values()) {
    const s = peer.target,
      d = peer.draw;
    const snap =
      s.mode !== d.mode ||
      ['hang', 'climb', 'sit'].includes(s.mode) ||
      Math.hypot(s.x - d.x, s.z - d.z) > 3;
    const blend = snap ? 1 : 1 - Math.exp(-24 * dt);
    const x = d.x + (s.x - d.x) * blend,
      y = d.y + (s.y - d.y) * blend,
      z = d.z + (s.z - d.z) * blend;
    Object.assign(d, s, { x, y, z });
    poseAvatar(peer.rig, d, t);
  }
}

function cameraFollow(dt) {
  const desired = player.mode === 'sit' ? 1 : 0,
    a = 1 - Math.exp(-dt * 2);
  seatMix += (desired - seatMix) * a;
  const narrow = camera.aspect < 0.8,
    radius = narrow ? 4.7 : 4.85;
  const viewYaw = yaw + seatMix * (Math.PI + 0.33);
  const distance = radius + seatMix * (narrow ? 2 : 3.4);
  const raised = player.mode === 'hang' || player.mode === 'climb' ? 0.6 : 0;
  const elev = 0.3 + tilt + seatMix * 0.22;
  const horizontal = distance * Math.cos(elev);
  eye.set(
    player.x + Math.sin(viewYaw) * horizontal,
    player.y + 1.17 + Math.sin(elev) * distance + raised,
    player.z + Math.cos(viewYaw) * horizontal,
  );
  const shoulder = (narrow ? 0.18 : 0.68) * (1 - seatMix);
  eye.x += Math.cos(viewYaw) * shoulder;
  eye.z -= Math.sin(viewYaw) * shoulder;
  // Keep the camera above a solid walkable top when looking from a bluff.
  for (const s of SURFACES) {
    const inside = s.polygon.every(([x, z], i) => {
      const [nx, nz] = s.polygon[(i + 1) % s.polygon.length];
      return (nx - x) * (eye.z - z) - (nz - z) * (eye.x - x) < 0;
    });
    if (inside) eye.y = Math.max(eye.y, s.heightAt(eye.x, eye.z) + 0.43);
  }
  look.set(
    player.x - Math.sin(viewYaw) * (1.75 + seatMix * 2),
    player.y + 1.32 + raised + seatMix * 0.45,
    player.z - Math.cos(viewYaw) * (1.75 + seatMix * 2),
  );
  const blend = cameraSnap ? 1 : 1 - Math.exp(-dt * 12);
  camera.position.lerp(eye, blend);
  focus.lerp(look, blend);
  camera.lookAt(focus);
  cameraSnap = false;
  showCompass(viewYaw);
  showMap(player, player.yaw);
}
function paintUI() {
  const i = locationOf(player),
    task = taskOf(player),
    signature = [i, task, player.complete].join('|');
  if (lastUi !== signature) {
    setText(el('place-title'), locations[i][0]);
    setText(el('place-en'), locations[i][1]);
    setText(el('objective'), task);
    setText(el('leg'), player.complete ? '수련 완료' : '첫 산책');
    document.body.classList.toggle('complete', player.complete);
    document.querySelector('.finish').hidden = !player.complete;
    lastUi = signature;
  }
  const near = runner.nearby();
  if (uiAction !== near) {
    action.hidden = !near;
    setText(
      action.querySelector('span'),
      { talk: '말 걸기', sit: '숨 고르기', stand: '일어나기' }[near] || '',
    );
    uiAction = near;
  }
  document.body.classList.toggle('seated', player.mode === 'sit');
  const breathing = document.querySelector('.breathing');
  breathing.hidden = player.mode !== 'sit' || player.complete;
  if (!breathing.hidden) {
    setText(
      el('breath-text'),
      (player.phase < 0.5 ? '들이쉬기' : '내쉬기') + '　' + (player.cycles + 1) + ' / 3',
    );
    breathing.firstElementChild.style.transform = 'scale(' + (0.75 + 0.55 * player.breath) + ')';
  }
  setText(el('elevation'), '해발 ' + Math.round(player.y) + ' m');
}
function frame(now) {
  const dt = Math.max(0, Math.min(0.1, (now - lastTime) / 1000));
  lastTime = now;
  const controls = sheet.open || seatPending ? {} : input.read(yaw);
  const events = runner.step(dt, controls);
  for (const name of events) {
    history.push({
      name,
      t: Math.round(now),
      x: player.x,
      y: player.y,
      z: player.z,
      stage: player.stage,
    });
    if (history.length > 160) history.shift();
    if (name === 'respawn') {
      announce('다시 한 번. 마지막 안전 발판으로 돌아왔습니다.');
      cameraSnap = true;
    }
    if (name === 'complete') announce('바람마루 · 첫 수련을 마쳤습니다.');
  }
  network?.post(player);
  renderPeers(dt, now / 1000);
  audio.update(player, events, now / 1000);
  world.update(now / 1000, dt, player);
  poseAvatar(local, player, now / 1000);
  cameraFollow(dt);
  renderer.render(scene, camera);
  if (now - paintedAt > 70 || events.length || lastMode !== player.mode) {
    paintUI();
    paintedAt = now;
    lastMode = player.mode;
  }
  requestAnimationFrame(frame);
}
// Read-only telemetry lets browser playtests observe rendered visitors and contact events.
function contacts(rig) {
  const point = (mesh) => {
    const v = mesh.getWorldPosition(new THREE.Vector3());
    return { x: v.x, y: v.y, z: v.z };
  };
  return rig.limbs?.map((l) => ({ palm: point(l.palm), foot: point(l.foot) })) || [];
}
window.islandSnapshot = () =>
  structuredClone({
    mode: shared ? 'shared' : 'solo',
    player,
    nearby: runner.nearby(),
    peers: [...peers.values()].map((p) => ({ ...p.draw, contacts: contacts(p.rig) })),
    events: history,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw, tilt },
  });
window.addEventListener('resize', resize);
resize();
paintUI();
boot.hidden = true;
canvas.focus();
requestAnimationFrame(frame);
