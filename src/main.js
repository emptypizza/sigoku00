import * as THREE from 'three';
import { createRunner, LANDMARKS, SURFACES } from './course.js';
import { createWorld, createAvatar, poseAvatar, disposeAvatar } from './world.js';
import { createHall } from './art/hall.js';
import { createTemple } from './temple.js';
import { PRACTICES } from './practice.js';
import { createPracticeAudio } from './practice-audio.js';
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
  audio = createAudio(),
  practiceAudio = createPracticeAudio();
const hallScene = new THREE.Scene(),
  islandScene = new THREE.Scene(),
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
  boot.innerHTML =
    '이 섬은 WebGL 2가 필요합니다.<br>브라우저의 그래픽 가속을 켜고 새로고침해 주세요.';
  throw new Error('WebGL 2 unavailable');
}
renderer.outputColorSpace = THREE.SRGBColorSpace;
const appearance = crypto.getRandomValues(new Uint8Array(1))[0] & 1 ? 'girl' : 'boy';
const hall = createHall(hallScene);
const temple = createTemple({
  reserve: (claim, order) => (shared ? network.mat(claim, order) : (order[0] ?? null)),
  emit: ritualEvents,
  announce,
});
let player = temple.state,
  scene = hallScene,
  world,
  walked = false,
  altarReady = false;

runner.state.area = 'island';
temple.state.appearance = runner.state.appearance = appearance;
const local = createAvatar(scene, { variant: 'local', appearance });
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
  if (scene === hallScene) {
    const totals = temple.practice.state.totals;
    const rows = [
      ['절하기', '합장하고 몸을 낮춰 두 손과 이마를 대고 일어납니다.', totals.bow + '배'],
      ['기도하기', '합장한 뒤 마음속으로 발원하며 염주를 한 알씩 넘깁니다.', totals.pray + '알'],
      [
        '염불 외기',
        '선창을 듣고 목탁 여섯 박에 맞춰 나무아미타불을 따라 외웁니다.',
        totals.chant + '구절',
      ],
      [
        '정좌 명상',
        '허리를 세우고 손을 포갠 뒤 천천히 세 번 숨을 고릅니다.',
        totals.meditate + '호흡',
      ],
    ];
    openSheet(
      '<h2>청연당 수행 수첩</h2><ol>' +
        rows
          .map(
            ([name, help, count]) =>
              '<li><b>' + name + '</b> · ' + count + '<small>' + help + '</small></li>',
          )
          .join('') +
        '</ol><p>원하는 만큼 머물다 포구로 나가면 섬의 첫 산책이 이어집니다.</p>',
    );
    return;
  }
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
  if (scene === hallScene) {
    if (temple.practice.state.kind) temple.act();
    else if (!temple.desired) {
      if (temple.atDoor()) travel();
      else choosePractice('bow');
    }
    return;
  }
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
    else if (scene === hallScene) endPractice();
    else stand();
  },
  onJournal: journal,
  onGesture: startSound,
  enabled: () => boot.hidden,
  onLook: (dx, dy) => {
    yaw -= dx * 0.006;
    tilt = THREE.MathUtils.clamp(tilt + dy * 0.006, -0.45, 0.78);
  },
});
const kinds = ['bow', 'pray', 'chant', 'meditate'];
const riteIcons = ['bow', 'beads', 'moktak', 'meditate'];
function startSound() {
  audio.start();
  if (scene === hallScene) practiceAudio.unlock();
}
function ritualEvents(events) {
  if (!events?.length) return;
  practiceAudio.handle(events, audio.muted);
  for (const name of events) {
    history.push({ name, t: Math.round(performance.now()), area: 'hall', mat: temple.state.mat });
    if (history.length > 160) history.shift();
  }
}
function choosePractice(kind) {
  if (scene !== hallScene || sheet.open || !boot.hidden) return;
  startSound();
  input.reset();
  temple.select(kind);
  canvas.focus({ preventScroll: true });
}
function endPractice() {
  if (!temple.desired && !temple.practice.state.kind) return;
  temple.stop();
  practiceAudio.stop();
  input.reset();
  canvas.focus({ preventScroll: true });
}
function travel() {
  if (seatPending || sheet.open) return;
  startSound();
  if (scene === hallScene) {
    endPractice();
    practiceAudio.stop();
    if (!world) world = createWorld(islandScene);
    scene = islandScene;
    player = runner.state;
    setText(el('travel-label'), '청연당으로');
    walked = true;
  } else {
    if (!['idle', 'walk', 'sprint', 'sit'].includes(player.mode)) {
      announce('발이 땅에 닿으면 청연당으로 돌아갈 수 있어요.');
      return;
    }
    if (player.mode === 'sit') stand();
    temple.reset();
    player = temple.state;
    scene = hallScene;
    setText(el('travel-label'), playerIsAtPier() ? '포구로 나가기' : '산책 계속하기');
  }
  scene.add(local.group, local.shadow);
  input.reset();
  yaw = tilt = seatMix = 0;
  cameraSnap = true;
  uiAction = undefined;
  lastUi = '';
  document.body.classList.toggle('in-hall', scene === hallScene);
  document.body.classList.remove('performing', 'complete', 'seated');
  el('notice').classList.remove('show');
  paintUI();
  canvas.focus({ preventScroll: true });
}
function playerIsAtPier() {
  return runner.state.stage === 0 && runner.state.surfaceId === 'pier';
}
el('travel').onclick = travel;
document
  .querySelectorAll('[data-practice]')
  .forEach((button) => (button.onclick = () => choosePractice(button.dataset.practice)));
window.addEventListener('keydown', (event) => {
  if (
    scene !== hallScene ||
    sheet.open ||
    event.repeat ||
    event.altKey ||
    event.metaKey ||
    event.ctrlKey
  )
    return;
  const i = Number(event.key);
  if (i >= 1 && i <= 4) {
    event.preventDefault();
    choosePractice(kinds[i - 1]);
  }
});
el('practice-stop').onclick = endPractice;
el('practice-next').onclick = () => {
  startSound();
  temple.act();
  canvas.focus({ preventScroll: true });
};
el('chant-listen').onclick = () => {
  startSound();
  practiceAudio.toggleListening();
  canvas.focus({ preventScroll: true });
};
mountIcons();
updateSound();
practiceAudio.setMuted(audio.muted);
el('sound').onclick = () => {
  audio.toggle();
  practiceAudio.setMuted(audio.muted);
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
        rig: createAvatar(s.area === 'hall' ? hallScene : islandScene, {
          variant: 'visitor',
          appearance: s.appearance,
        }),
        draw: { ...s },
        target: s,
      });
    const peer = peers.get(s.id);
    if (peer.target.area !== s.area) {
      (s.area === 'hall' ? hallScene : islandScene).add(peer.rig.group, peer.rig.shadow);
      Object.assign(peer.draw, s);
    }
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
      if (runner.state.seat !== null) runner.stand();
      if (scene === hallScene) endPractice();
    },
  });
}
function renderPeers(dt, t) {
  for (const peer of peers.values()) {
    const s = peer.target,
      d = peer.draw;
    if (s.area !== player.area) continue;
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

function hallCamera(dt) {
  const active = Boolean(temple.practice.state.kind);
  const side = player.x <= 0 ? -1 : 1;
  seatMix += ((active ? 1 : 0) - seatMix) * (1 - Math.exp(-dt * 2.8));
  const companion = [...peers.values()].find(
    (p) =>
      p.target.area === 'hall' &&
      p.target.mat !== null &&
      Math.hypot(p.target.x - player.x, p.target.z - player.z) < 5,
  );
  const ritualAngle = companion
    ? 0.96
    : { bow: 1.48, pray: 2.17, chant: 2.17, meditate: 1.42 }[player.mode] || 1.42;
  const v = yaw + side * seatMix * ritualAngle;
  const narrow = camera.aspect < 0.8;
  const range = (narrow ? 3.4 : 3.95) - seatMix * (narrow ? 0.5 : 0.35);
  const height = (narrow ? 2.14 : 2.28) - 0.58 * seatMix + Math.sin(tilt) * 1.85;
  eye.set(
    THREE.MathUtils.clamp(player.x + Math.sin(v) * range, -10.7, 10.7),
    Math.max(0.45, height),
    THREE.MathUtils.clamp(player.z + Math.cos(v) * range, -6.65, 6.43),
  );
  // Keep the lens inside the hall when a paper screen lies between the avatar and the camera.
  if (eye.z > 3.64 && player.z < 3.64) {
    const k = (3.64 - player.z) / (eye.z - player.z);
    const wallX = player.x + k * (eye.x - player.x);
    if (Math.abs(wallX) > 3.12) {
      eye.x = wallX;
      eye.z = 3.64;
    }
  }
  let lead = 2.15 * (1 - seatMix) + 0.1 * seatMix;
  if (Math.hypot(eye.x - player.x, eye.z - player.z) < 1.85) {
    eye.x = player.x + (player.x > 0 ? -1 : 1) * 2.6;
    lead = 0.22;
  }
  look.set(player.x - Math.sin(v) * lead, 1.53 - 0.91 * seatMix, player.z - Math.cos(v) * lead);
  if (active && companion) {
    look.x += (companion.target.x - player.x) * 0.22 * seatMix;
    look.z += (companion.target.z - player.z) * 0.22 * seatMix;
  }
  const blend = cameraSnap ? 1 : 1 - Math.exp(-dt * 12);
  camera.position.lerp(eye, blend);
  focus.lerp(look, blend);
  camera.lookAt(focus);
  cameraSnap = false;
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
function paintTemple() {
  const kind = temple.practice.state.kind || temple.desired;
  document.body.classList.toggle('performing', Boolean(kind));
  setText(el('place-title'), '청연당');
  setText(el('place-en'), 'CHEONGYEONDANG');
  setText(el('leg'), '불당');
  setText(
    el('objective'),
    kind ? '방석에 머무는 동안 마음을 가만히 살펴보세요.' : '방석에서 함께할 수행을 고르세요.',
  );
  setText(el('journal-open').lastElementChild, '수행 수첩');
  el('journal-open').title = '수행 수첩 (M)';
  el('practice-choices').hidden = Boolean(kind);
  el('active-practice').hidden = !kind;
  const door = !kind && temple.atDoor();
  action.hidden = !door;
  if (door)
    setText(
      action.querySelector('span'),
      walked && !playerIsAtPier() ? '산책 계속하기' : '포구로 나가기',
    );
  if (!kind) return;
  if (el('rite-icon').dataset.kind !== kind) {
    el('rite-icon').innerHTML = icon(riteIcons[kinds.indexOf(kind)]);
    el('rite-icon').dataset.kind = kind;
  }
  setText(el('rite-name'), PRACTICES[kind].title);
  const view = temple.desired
    ? { caption: '방석으로 가는 중…', instruction: '', counter: '', progress: 0 }
    : temple.practice.view();
  setText(el('rite-caption'), view.caption || '');
  const phrase = el('chant-phrase');
  phrase.hidden = kind !== 'chant' || Boolean(temple.desired) || view.syllable === -1;
  if (!phrase.hidden)
    [...phrase.children].forEach((letter, i) =>
      letter.classList.toggle('lit', i === view.syllable),
    );
  const circle = el('breath-circle');
  circle.hidden = kind !== 'meditate' || Boolean(temple.desired);
  if (!circle.hidden)
    circle.firstElementChild.style.transform = 'scale(' + (0.45 + 0.55 * view.progress) + ')';
  el('chant-listen').disabled = kind === 'chant' && temple.practice.state.busy;
  setText(el('rite-counter'), view.counter || '');
  setText(el('rite-instruction'), view.instruction || '');
  document.querySelector('.rite-progress i').style.transform =
    'scaleX(' + Math.max(0, Math.min(1, view.progress || 0)) + ')';
  el('practice-next').hidden = !view.action;
  if (view.action) setText(el('practice-next'), view.action);
  el('chant-listen').hidden = Boolean(temple.desired) || kind !== 'chant';
  setText(el('chant-listen'), practiceAudio.listening ? '듣기 멈추기' : '법당 염불 듣기');
  el('chant-listen').setAttribute('aria-pressed', String(practiceAudio.listening));
}
function paintUI() {
  if (scene === hallScene) return paintTemple();
  setText(el('journal-open').lastElementChild, '산책 수첩');
  el('journal-open').title = '산책 수첩 (M)';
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
  const indoors = scene === hallScene;
  const events = indoors ? temple.step(dt, controls) : runner.step(dt, controls);
  if (indoors) ritualEvents(events);
  for (const name of indoors ? [] : events) {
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
  if (indoors) hall.update(now / 1000);
  else world.update(now / 1000, dt, player);
  poseAvatar(local, player, now / 1000);
  if (indoors) hallCamera(dt);
  else cameraFollow(dt);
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
    nearby: scene === hallScene ? (temple.atDoor() ? 'door' : 'practice') : runner.nearby(),
    practice: temple.practice.state,
    altarReady,
    contacts: contacts(local),
    peers: [...peers.values()]
      .filter((p) => p.target.area === player.area)
      .map((p) => ({ ...p.draw, contacts: contacts(p.rig) })),
    events: history,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw, tilt },
  });
window.addEventListener('resize', resize);
resize();
paintUI();
// Present the painted altar on the first playable frame. A slow connection can opt in early.
const enterEarly = el('enter-early');
const slowLoad = setTimeout(() => {
  enterEarly.hidden = false;
}, 5500);
function revealHall() {
  if (boot.hidden) return;
  clearTimeout(slowLoad);
  boot.hidden = true;
  el('island').inert = false;
  canvas.focus({ preventScroll: true });
}
enterEarly.onclick = revealHall;
hall.ready.then((ok) => {
  altarReady = ok;
  requestAnimationFrame(() => {
    revealHall();
    if (!ok) announce('불단의 미술 자료 일부를 불러오지 못했어요. 수행은 계속할 수 있습니다.');
  });
});
requestAnimationFrame(frame);
