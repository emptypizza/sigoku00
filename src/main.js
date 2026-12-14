import * as THREE from 'three';
import { createRunner, WORLD_SURFACES, nearestCushion, fieldSeat, FIELD_CUSHIONS } from './course.js';
import { createWorld, createAvatar, poseAvatar, disposeAvatar } from './world.js';
import { addFieldCushions } from './art/field-cushions.js';
import { createAuraLayer } from './art/merit-aura.js';
import { createPunchFx } from './art/punch-fx.js';
import { HALL_ORIGIN } from './art/hall-layout.js';
import { createHall } from './art/hall.js';
import { createTemple } from './temple.js';
import { PRACTICES } from './practice.js';
import { createPracticeAudio } from './practice-audio.js';
import { createMeditationView } from './meditation-view.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { connectIsland } from './shared.js?v=1.7.2';
import { createMeritView } from './merit-view.js?v=1.7.2';
import { MERIT_MIN, MERIT_MAX, formatMerit, isMerit } from './merit.js?v=1.7.2';
import { createMeritSave } from './merit-save.js?v=1.7.2';
import { createTimeAttackView } from './time-attack-view.js';
import { HP_MAX } from './time-attack.js';
import { pickNoviceName, sanitizeRoomId } from './names.js';
import { createNameplates } from './nameplates.js';
import { createEmoteUI } from './emote-ui.js';
import { attachSupport } from '../support/tea.js?v=1.7.2';
import { mountIcons, icon } from './icons.js';
import { locations, locationOf, taskOf, miniMap, compassDisplay } from './navigation.js';

const el = (id) => document.getElementById(id);
const canvas = el('world'),
  sheet = el('sheet'),
  action = el('action'),
  boot = el('boot');
const urlParams = new URLSearchParams(location.search);
const shared =
  urlParams.get('mode') !== 'solo' &&
  document.querySelector('meta[name="island-mode"]').content === 'shared';
const runner = createRunner(),
  audio = createAudio(),
  practiceAudio = createPracticeAudio();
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
  boot.innerHTML =
    '이 섬은 WebGL 2가 필요합니다.<br>브라우저의 그래픽 가속을 켜고 새로고침해 주세요.';
  throw new Error('WebGL 2 unavailable');
}
renderer.outputColorSpace = THREE.SRGBColorSpace;
const appearance = crypto.getRandomValues(new Uint8Array(1))[0] & 1 ? 'girl' : 'boy';
const player = runner.state;
player.appearance = appearance;
let noviceName = pickNoviceName();
player.name = noviceName;
let transportMode = shared ? 'connecting' : 'solo';
let activeRoom = null;
let selfId = null;
let punchArm = -1;
let lastPunchAt = -Infinity;
let hitStreak = 0;
let lastHitAt = -Infinity;
const nameplates = createNameplates(el('nameplates'));
const wsUrl = shared
  ? urlParams.get('ws') || document.querySelector('meta[name="island-ws"]')?.content || ''
  : '';
const meritSave = createMeritSave(wsUrl);
const merit = createMeritView(el('merit'), announce);
if (!shared) merit.welcome(meritSave.readLocal('solo'));
function localMerit(reason) {
  if (!hp.healLocal()) return;
  merit.local(reason);
  meritSave.writeLocal(transportMode, merit.value);
}
const world = createWorld(scene);
addFieldCushions(scene);
const auras = createAuraLayer(scene);
const hall = createHall(scene);
const punchFx = createPunchFx(scene);
const local = createAvatar(scene, { variant: 'local', appearance });
const temple = createTemple({
  state: player,
  reserve: (claim, order) => (shared ? network.mat(claim, order) : (order[0] ?? null)),
  emit: ritualEvents,
  announce,
});
const meditationView = createMeditationView({
  choose: chooseMeditation,
  strike,
  stand: () => (player.mode === 'meditate' ? endPractice() : stand()),
});
let meditationClock = performance.now(),
  windowBlurred = false;
let altarReady = false;
hall.ready.then((ok) => {
  altarReady = ok;
});
const showMap = miniMap(el('map')),
  showCompass = compassDisplay(el('bearings'));
let yaw = player.yaw,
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
const hp = createTimeAttackView({
  save: meritSave,
  onEnd: endRound,
  onRetry: retryRound,
  requestTime: () => network?.requestTime(),
  onLow: () => audio.timeCue(false),
});
const support = attachSupport(el('support'), { solo: !shared, hp });
const emotes = createEmoteUI({
  player, local, peers, appearance, canvas, sheet, solo: !shared,
  selfId: () => selfId,
  canPlay: () => boot.hidden && !hp.over && !seatPending && !temple.active &&
    transportMode !== 'connecting',
  send: (kind) => network?.emote(kind, player),
});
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
function announce(message, tone = '') {
  const box = el('notice');
  box.textContent = message;
  box.classList.remove('merit-down', 'merit-up');
  if (tone) box.classList.add(tone);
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
  emotes.clear();
  input.reset();
  el('sheet-body').innerHTML = html;
  const settings = el('emote-settings');
  el('journal-tea').hidden = !settings;
  if (settings) emotes.settings(settings);
  el('sheet-body').scrollTop = 0;
  if (!sheet.open) sheet.showModal();
  updateMeditationPause();
}
function journal() {
  if (sheet.open) return;
  const saveInfo =
    meritSave.scope === 'memory' ? '브라우저 저장이 차단되어 이 페이지를 닫으면 공덕을 이어갈 수 없습니다.' :
    meritSave.scope === 'sessionStorage' ? '현재 탭에서 새로고침할 때만 공덕이 이어집니다.' :
    transportMode === 'connecting' ? '도량에 연결하고 있습니다.' :
    transportMode === 'worker' ? '공덕은 이 브라우저로 다시 접속하면 이어집니다.' :
    '혼자 수련과 직접 연결의 공덕은 각각 이 브라우저에 저장됩니다.';
  const badge =
    (shared ? '<p class="novice-badge">이번 걸음의 이름 · <b>' + noviceName + '</b></p>' : '') +
    '<section id="emote-settings"></section>' +
    '<p class="journal-merit"><b>공덕 <span id="journal-merit-value">' + formatMerit(merit.value) + '</span>' +
    '</b> · 악 ' + formatMerit(MERIT_MIN) + ' ↔ 0 ↔ ' + formatMerit(MERIT_MAX) + ' 선<br>펀치 적중 −10 · 피격 +5 · 명상 한 호흡 +5<br>' +
    '악은 붉은 오라, 선은 금빛 오라로 보입니다. 0점에서는 오라가 사라집니다.<br>' + saveInfo + '</p>' +
    '<p><b>타임 어택 · HP <span id="journal-hp">' +
    (hp.hp === null ? '연결 중' : hp.hp + ' / ' + HP_MAX + ' · ' + hp.time) +
    '</span></b><br>접속 중에만 1분마다 HP가 1 줄어듭니다. 타격 적중, 피격 인내, 명상 한 호흡마다 HP를 1 회복합니다. HP가 0이 되면 도전이 끝납니다. 공덕은 유지되며 HP 60으로 다시 시작할 수 있습니다.</p>';
  if (player.area === 'hall') {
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
        '리듬 명상은 위·왼쪽·오른쪽·아래 네 박자 중 세 박자를 맞히면 한 호흡입니다. 자유 호흡은 원에 맞춰 편히 숨을 고릅니다.',
        totals.meditate + '호흡',
      ],
    ];
    openSheet(
      '<h2>운림당 수행 수첩</h2>' +
        badge +
        '<ol>' +
        rows
          .map(
            ([name, help, count]) =>
              '<li><b>' + name + '</b> · ' + count + '<small>' + help + '</small></li>',
          )
          .join('') +
        '</ol><p>열린 기둥 밖 구름무대로 나와 목교 계단을 내려가면 검은돌 포구로 이어집니다.</p>',
    );
    return;
  }
  const current = locationOf(player),
    touch = matchMedia('(pointer:coarse)').matches;
  const items = locations
    .map(
      ([name, , hint], i) =>
        '<li class="' +
        (player.area === 'island' && current === i ? 'active' : '') +
        '"><b>' +
        name +
        '</b> ' +
        (player.area === 'island' && current === i ? '· 현재 위치' : '') +
        '<small>' +
        hint +
        '</small></li>',
    )
    .join('');
  openSheet(
    '<h2>산책 수첩</h2>' +
      badge +
      '<p>전망길에서 참배 목교를 오르면 절벽 위 구름무대와 본당 운림당입니다. 산책로는 전망길 반대편 나무 부두에서 시작합니다.</p><p>길가의 연꽃 방석에서 F 또는 ‘방석 명상’을 누르세요. 잠시 쉬어도 산책은 그 자리에서 이어집니다. 완주는 바람마루 전망석에서 세 호흡을 마치면 됩니다.</p><h3>첫 코스 · 바람마루</h3><ol>' +
      items +
      '</ol><h3>조작법</h3><p>' +
      (touch
        ? '왼쪽 화면을 짧게 밀어 걷고, 끝까지 밀어 질주합니다. 오른손 버튼으로 점프와 펀치를 누르세요. 오른쪽 빈 화면을 밀면 둘러볼 수 있습니다.'
        : 'WASD · ㅈㅁㄴㅇ · 방향키로 이동합니다. Shift를 누르면 질주하고, Space로 도약하며, F로 행동합니다. E(또는 J)로 펀치하고 마우스를 드래그해 둘러봅니다.') +
      '</p><button type="button" class="sheet-btn" id="restart-run">포구에서 다시 시작</button>',
  );
  el('restart-run').onclick = () => {
    sheet.close();
    restart();
  };
}
function stand(silent = false) {
  const onPad = fieldSeat(player.seat);
  if (runner.stand()) {
    network?.seat(false);
    practiceAudio.stop();
    input.reset();
    canvas.focus({ preventScroll: true });
    network?.post(player, true);
    if (silent !== true) announce(onPad ? '방석에서 일어났습니다.' : '전망석에서 일어났습니다.');
  }
}
async function interact() {
  if (hp.over || sheet.open || seatPending) return;
  if (player.area === 'hall') {
    if (temple.practice.state.kind) temple.act();
    else if (!temple.desired) {
      choosePractice('bow');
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
  else if (near === 'sit' || near === 'cushion') {
    if (transportMode === 'connecting') {
      announce('도량에 연결되면 자리를 고를 수 있습니다.');
      return;
    }
    seatPending = true;
    input.reset();
    const pad = nearestCushion(player);
    const preferred = near === 'cushion' ? pad.id : player.x > 0 ? 1 : 0;
    network?.post(player, true);
    try {
      const seat = shared ? await network.seat(true, preferred) : preferred;
      if (seat === null) {
        announce(near === 'cushion' ? '지금은 이 방석을 사용할 수 없습니다.' : '지금은 빈 전망석이 없습니다.');
        return;
      }
      if (hp.over || sheet.open || !runner.sit(seat)) network?.seat(false);
      else {
        network?.post(player, true);
        meditationClock = performance.now();
        updateMeditationPause();
        paintUI();
      }
    } finally {
      seatPending = false;
    }
  }
}
function restart() {
  emotes.clear();
  if (player.seat !== null) {
    network?.seat(false);
    practiceAudio.stop();
  }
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
function findPunchTarget(fx, fz) {
  let best = null;
  let bestDist = Infinity;
  for (const [id, peer] of peers) {
    const dx = peer.draw.x - player.x;
    const dz = peer.draw.z - player.z;
    const dy = Math.abs(peer.draw.y - player.y);
    const dist = Math.hypot(dx, dz);
    if (dist > 1.85 || dy > 1.35) continue;
    const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
    if (dist > 0.45 && dot < 0.2) continue;
    if (dist < bestDist) {
      bestDist = dist;
      best = { id, peer, dx, dz, dist };
    }
  }
  return best;
}

function triggerPunch() {
  if (
    hp.over ||
    !boot.hidden ||
    sheet.open ||
    seatPending ||
    activeMeditation() ||
    temple.active ||
    ['hang', 'climb', 'sit'].includes(player.mode)
  )
    return;
  const now = performance.now();
  if (now - lastPunchAt < 360) return;
  lastPunchAt = now;
  const t = now / 1000;
  startSound();
  punchArm = -punchArm;
  local.punch = { start: t, arm: punchArm };
  audio.punchSwing();

  const fx = -Math.sin(player.yaw || 0),
    fz = -Math.cos(player.yaw || 0);
  punchFx.spawnSwing(player.x + fx * 0.62, player.y + 1.02, player.z + fz * 0.62, player.yaw || 0);

  const hit = findPunchTarget(fx, fz);
  network?.punch({
    arm: punchArm,
    targetId: hit ? hit.id : null,
    x: player.x,
    y: player.y,
    z: player.z,
    yaw: player.yaw,
  });

  history.push({
    name: hit ? 'punch-hit' : 'punch',
    t: Math.round(now),
    target: hit ? hit.peer.name : null,
    x: player.x,
    y: player.y,
    z: player.z,
  });
  if (history.length > 160) history.shift();

  if (hit) {
    const len = hit.dist > 0.05 ? hit.dist : 1;
    const dirX = hit.dist > 0.05 ? hit.dx / len : fx;
    const dirZ = hit.dist > 0.05 ? hit.dz / len : fz;
    hit.peer.rig.hit = { start: t, dirX, dirZ };
    const mid = Math.min(hit.dist * 0.65, 0.85);
    punchFx.spawnHit(player.x + fx * mid, hit.peer.draw.y + 0.92, player.z + fz * mid);
    audio.punchHit();
    if (transportMode === 'p2p') localMerit('strike');
  }
}

function handleRemotePunch(evt) {
  if (!evt || typeof evt !== 'object') return;
  const now = performance.now();
  const t = now / 1000;
  const attacker = peers.get(evt.id);
  if (attacker) {
    attacker.rig.punch = { start: t, arm: evt.arm === -1 ? -1 : 1 };
    const yawA = attacker.draw.yaw || 0;
    const afx = -Math.sin(yawA),
      afz = -Math.cos(yawA);
    punchFx.spawnSwing(
      attacker.draw.x + afx * 0.62,
      attacker.draw.y + 1.02,
      attacker.draw.z + afz * 0.62,
      yawA,
    );
    if (Math.hypot(attacker.draw.x - player.x, attacker.draw.z - player.z) < 16) {
      audio.punchSwing();
    }
  }

  if (selfId && evt.targetId === selfId) {
    const dirX = Number.isFinite(evt.dirX) ? evt.dirX : -Math.sin(player.yaw || 0);
    const dirZ = Number.isFinite(evt.dirZ) ? evt.dirZ : -Math.cos(player.yaw || 0);
    local.hit = { start: t, dirX, dirZ };
    audio.punchHit();

    hitStreak = now - lastHitAt <= 2500 ? hitStreak + 1 : 1;
    lastHitAt = now;
    const cultivating = temple.active || player.mode === 'sit' || Boolean(activeMeditation());
    punchFx.spawnHit(
      player.x - dirX * 0.2,
      player.y + (cultivating ? 0.66 : 0.94),
      player.z - dirZ * 0.2,
    );

    if (cultivating && hitStreak >= 2) {
      if (temple.active) endPractice();
      if (player.mode === 'sit') stand(true);
      paintUI();
      runner.impulse(dirX, dirZ, 5.8);
      hitStreak = 0;
      network?.post(player, true);
    } else if (!cultivating) {
      if (runner.impulse(dirX, dirZ, 4.8)) network?.post(player, true);
    }

    history.push({
      name: 'punched',
      t: Math.round(now),
      streak: hitStreak,
      x: player.x,
      y: player.y,
      z: player.z,
    });
    if (history.length > 160) history.shift();
    if (transportMode === 'p2p') localMerit('patience');
  } else if (evt.targetId && peers.has(evt.targetId)) {
    const victim = peers.get(evt.targetId);
    victim.rig.hit = {
      start: t,
      dirX: Number.isFinite(evt.dirX) ? evt.dirX : 0,
      dirZ: Number.isFinite(evt.dirZ) ? evt.dirZ : 1,
    };
    punchFx.spawnHit(victim.draw.x, victim.draw.y + 0.9, victim.draw.z);
    if (Math.hypot(victim.draw.x - player.x, victim.draw.z - player.z) < 16) {
      audio.punchHit();
    }
  }
}

const input = createInput({
  canvas,
  jumpButton: el('jump'),
  punchButton: el('punch'),
  sheet,
  onAction: interact,
  onPunch: triggerPunch,
  isMeditating: () => Boolean(activeMeditation()),
  onMeditationKey(code) {
    const direction = {
      ArrowUp: 'up',
      KeyW: 'up',
      ArrowLeft: 'left',
      KeyA: 'left',
      ArrowRight: 'right',
      KeyD: 'right',
      ArrowDown: 'down',
      KeyS: 'down',
    }[code];
    if (direction) strike(direction);
    else if (code === 'KeyF' && player.mode === 'sit') stand();
  },
  onEscape: () => {
    if (sheet.open) sheet.close();
    else if (player.area === 'hall') endPractice();
    else stand();
  },
  onJournal: journal,
  onEmoteKey: emotes.key,
  onGesture: startSound,
  enabled: () => boot.hidden && !hp.over && !support.open,
  onLook: (dx, dy) => {
    if (player.meditationStage && (player.mode === 'meditate' || player.mode === 'sit')) return;
    yaw -= dx * 0.006;
    tilt = THREE.MathUtils.clamp(tilt + dy * 0.006, -0.45, 0.78);
  },
});
const kinds = ['bow', 'pray', 'chant', 'meditate'];
const riteIcons = ['bow', 'beads', 'moktak', 'meditate'];
function startSound() {
  audio.start();
  practiceAudio.unlock();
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
  if (hp.over || player.area !== 'hall' || sheet.open || !boot.hidden) return;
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
document
  .querySelectorAll('[data-practice]')
  .forEach((button) => (button.onclick = () => choosePractice(button.dataset.practice)));
window.addEventListener('keydown', (event) => {
  if (
    emotes.open ||
    player.area !== 'hall' ||
    activeMeditation() ||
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
for (const place of ['journal', 'over']) {
  support.bindEntry(el(place + '-support'), el(place + '-free'));
}
// Opening the dialog already cleared the controls. Its deferred close event may
// arrive after the first new movement key has been pressed on the canvas.
sheet.addEventListener('close', () => {
  if (hp.over) return;
  updateMeditationPause();
  const session = activeMeditation();
  if (session?.state.stage === 'choose') el('med-rhythm').focus();
  else canvas.focus();
});
window.addEventListener('blur', () => {
  windowBlurred = true;
  updateMeditationPause();
});
window.addEventListener('focus', () => {
  windowBlurred = false;
  updateMeditationPause();
});
window.addEventListener('pagehide', () => {
  windowBlurred = true;
  updateMeditationPause();
});
window.addEventListener('pageshow', () => {
  windowBlurred = false;
  updateMeditationPause();
});
document.addEventListener('visibilitychange', updateMeditationPause);
action.onclick = () => {
  audio.start();
  interact();
  if (!sheet.open) canvas.focus();
};
el('photo').onclick = savePhoto;
el('again').onclick = restart;

function receivePeers(states) {
  const seen = new Set();
  let changed = false;
  for (const s of states) {
    seen.add(s.id);
    if (!peers.has(s.id)) {
      changed = true;
      peers.set(s.id, {
        rig: createAvatar(scene, {
          variant: 'visitor',
          appearance: s.appearance,
        }),
        name: s.name || '',
        draw: { ...s },
        target: s,
      });
    }
    const peer = peers.get(s.id);
    peer.name = s.name || peer.name;
    peer.target = s;
  }
  for (const [id, peer] of peers)
    if (!seen.has(id)) {
      changed = true;
      auras.remove(peer.rig);
      disposeAvatar(peer.rig);
      peers.delete(id);
    }
  if (changed) emotes.rosterChanged();
}
function endRound() {
  if (hp.over) return;
  emotes.reset();
  nameplates.clearSpeech();
  network?.leave();
  support.close();
  input.reset();
  if (sheet.open) sheet.close();
  if (player.mode === 'sit') runner.stand();
  temple.stop();
  practiceAudio.stop();
  audio.timeCue(true);
  clearTimeout(noticeTimer);
  el('notice').classList.remove('show');
  hp.gameOver(formatMerit(merit.value));
  paintUI();
}

function retryRound() {
  network?.leave();
  receivePeers([]);
  runner.restart(false);
  yaw = player.yaw;
  tilt = seatMix = hitStreak = 0;
  lastHitAt = lastPunchAt = -Infinity;
  local.hit = local.punch = null;
  cameraSnap = true;
  input.reset();
  if (shared) connectNetwork(true);
  else {
    hp.startLocal('solo', true);
    canvas.focus({ preventScroll: true });
  }
}

function connectNetwork(retry = false) {
  el('presence').textContent = '동행 연결 중';
  network = connectIsland({
    wsUrl: retry && transportMode === 'p2p' ? '' : wsUrl,
    retry,
    protocols: meritSave.protocols,
    room: sanitizeRoomId(urlParams.get('room')),
    appearance,
    name: noviceName,
    onWelcome(welcome) {
      emotes.reset();
      const { id, name, room, transport, merit: initialMerit } = welcome;
      selfId = id;
      noviceName = player.name = name;
      activeRoom = room;
      transportMode = transport;
      merit.welcome(transport === 'worker' ? initialMerit : meritSave.readLocal('p2p'));
      if (transport === 'worker') hp.online(welcome, true);
      else hp.startLocal('p2p', retry);
      if (retry && !hp.over) canvas.focus({ preventScroll: true });
      if (!hp.over) network?.post(player);
    },
    onPeers: receivePeers,
    onPunch: handleRemotePunch,
    onEmote: emotes.receive,
    onMerit(update) {
      merit.confirmed(update);
      hp.online(update);
    },
    onClock(update) {
      // A second tab shares this profile. Restore its balance without
      // replaying that tab's action or awarding another heal.
      if (isMerit(update.merit) && update.merit !== merit.value) merit.welcome(update.merit);
      hp.online(update);
    },
    onGameOver(message) {
      transportMode = 'worker';
      merit.welcome(message.merit);
      hp.online(message, true);
      endRound();
    },
    onRetryFailed: hp.retryFailed,
    onStatus: (s) => setText(el('presence'), s),
    onDisconnect: () => {
      emotes.reset();
      hp.pause();
      transportMode = 'connecting';
      if (runner.state.seat !== null) stand();
      if (player.area === 'hall') endPractice();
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
    Object.assign(d, s, { x, y, z, gesture: s.gesture ?? 0 });
    poseAvatar(peer.rig, d, t);
    auras.pose(peer.rig, d, d.aura);
  }
}

// Clip the sight line at the timber walls, keeping the front opening clear in both directions.
function clearTempleWalls(eye) {
  if (player.z < HALL_ORIGIN.z - 5.5) return;
  const dx = eye.x - player.x,
    dz = eye.z - player.z;
  let allowed = 1;
  function hit(s, along, lo, hi) {
    if (s >= 0 && s <= 1 && along >= lo && along <= hi) allowed = Math.min(allowed, s);
  }
  if (Math.abs(dz) > 0.001) {
    const front = (HALL_ORIGIN.z - 4 - player.z) / dz;
    const x = player.x + dx * front;
    hit(front, x, -11.35, -3.5);
    hit(front, x, 3.5, 11.35);
    const back = (HALL_ORIGIN.z + 11.25 - player.z) / dz;
    hit(back, player.x + dx * back, -11.35, 11.35);
  }
  if (Math.abs(dx) > 0.001) {
    for (const wallX of [-11.12, 11.12]) {
      const t = (wallX - player.x) / dx;
      hit(t, player.z + dz * t, HALL_ORIGIN.z - 4, HALL_ORIGIN.z + 11.25);
    }
  }
  if (allowed === 1) return;
  const distance = Math.hypot(dx, dz);
  const t = Math.max(0, allowed - 0.22 / distance);
  eye.x = player.x + dx * t;
  eye.z = player.z + dz * t;
  // Slide along the screen if the wall leaves no room directly behind the novice.
  if (distance * t < 1.45) {
    if (Math.abs(eye.x) > 10.5) eye.z += player.z < HALL_ORIGIN.z + 3 ? 1.8 : -1.8;
    else eye.x += player.x > 0 ? -1.8 : 1.8;
  }
}

const meditationStartEye = new THREE.Vector3(),
  meditationStartLook = new THREE.Vector3();
const reducedCameraMotion = matchMedia('(prefers-reduced-motion: reduce)');
let meditationShot = '',
  meditationShotTime = 0;

function frameMeditation(dt, inside) {
  const stage = player.meditationStage;
  const opening = stage === 'choose',
    resting = stage === 'rest';
  // Lead, play and free share a shot. A hit, a gesture or a visitor joining never moves it.
  const shot = (inside ? 'hall-' : 'summit-') + (opening ? 'entry' : resting ? 'rest' : 'hands');
  if (shot !== meditationShot) {
    meditationShot = shot;
    meditationShotTime = 0;
    meditationStartEye.copy(camera.position);
    meditationStartLook.copy(focus);
  }
  const portrait = camera.aspect <= 0.75; // Matches the cue panel's bottom placement.
  const side = inside && player.x >= 0 ? -1 : 1;
  const onPad = fieldSeat(player.seat);
  const angle = onPad ? Math.sign(player.x) * Math.cos(player.yaw) * (opening ? 0.46 : 0.23)
    : inside
    ? opening
      ? 0.12
      : resting
        ? 0.94
        : 0.57
    : opening
      ? 1.51
      : resting
        ? 2.95
        : 2.19;
  const azimuth = player.yaw + Math.PI + side * angle;
  const sx = Math.sin(azimuth),
    sz = Math.cos(azimuth);
  const distance = onPad ? (opening ? 3.25 : 2.78) + (portrait ? 0.46 : 0)
    : inside
    ? (opening ? 2.8 : resting ? 3.45 : 1.94) + (portrait ? 0.46 : 0)
    : (opening ? 3.1 : resting ? 6.1 : 3.35) + (portrait && !resting ? 0.34 : 0);
  const subjectY = inside ? 0.62 : resting ? 0.91 : 0.65;
  const elevation = onPad ? 0.26 : inside ? 0.16 : resting ? 0.26 : opening ? 0.28 : 0.43;
  const pitchSin = Math.sin(elevation),
    pitchCos = Math.cos(elevation);
  // Shift eye and target together in the view plane; the avatar stays the same size and angle.
  const halfHeight = distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const offsetX = portrait ? 0 : -halfHeight * camera.aspect * (resting ? 0.24 : 0.39);
  const offsetY = portrait ? -halfHeight * 0.34 : 0;
  look.set(
    player.x + sz * offsetX - sx * pitchSin * offsetY,
    player.y + subjectY + pitchCos * offsetY,
    player.z - sx * offsetX - sz * pitchSin * offsetY,
  );
  eye.set(
    look.x + sx * pitchCos * distance,
    look.y + pitchSin * distance,
    look.z + sz * pitchCos * distance,
  );
  if (inside) clearTempleWalls(eye);
  meditationShotTime += dt;
  const blend =
    cameraSnap || reducedCameraMotion.matches || stage === 'play'
      ? 1
      : THREE.MathUtils.smoothstep(meditationShotTime, 0, resting ? 1.1 : 0.72);
  camera.position.lerpVectors(meditationStartEye, eye, blend);
  focus.lerpVectors(meditationStartLook, look, blend);
  camera.lookAt(focus);
  cameraSnap = false;
  if (!inside) {
    showCompass(azimuth);
    showMap(player, player.yaw);
  }
}

function cameraFollow(dt) {
  const inside = player.area === 'hall';
  if (player.meditationStage && (player.mode === 'meditate' || player.mode === 'sit')) {
    seatMix = 1;
    frameMeditation(dt, inside);
    return;
  }
  meditationShot = '';
  const practice = inside && Boolean(temple.practice.state.kind);
  const summit = player.mode === 'sit';
  seatMix += ((practice || summit ? 1 : 0) - seatMix) * (1 - Math.exp(-dt * 2.8));
  // Use position to blend the near interior shot through the open doorway.
  const threshold = THREE.MathUtils.smoothstep(player.z, HALL_ORIGIN.z - 7.2, HALL_ORIGIN.z - 0.75);
  const companion =
    practice &&
    [...peers.values()].find(
      (p) =>
        p.target.area === 'hall' &&
        p.target.mat !== null &&
        Math.hypot(p.target.x - player.x, p.target.z - player.z) < 5,
    );
  const angle = companion
    ? 0.96
    : { bow: 1.48, pray: 2.17, chant: 2.17, meditate: 1.42 }[player.mode] || 1.42;
  const side = player.x >= 0 ? -1 : 1;
  const turn = inside ? side * angle : summit ? Math.PI + 0.33 : 0;
  const viewYaw = yaw + seatMix * turn;
  const narrow = camera.aspect < 0.8;
  const court =
    THREE.MathUtils.smoothstep(player.z, 12, 16.5) *
    (1 - THREE.MathUtils.smoothstep(player.z, 26, 35));
  const distance =
    THREE.MathUtils.lerp(narrow ? 4.7 : 4.85, narrow ? 3.4 : 3.95, threshold) +
    court * (narrow ? 1.8 : 4.0) +
    seatMix * (summit ? (narrow ? 2 : 3.4) : -0.32);
  const raised = ['hang', 'climb'].includes(player.mode) ? 0.6 : 0;
  const elev = 0.3 + tilt - court * 0.14 + (summit ? seatMix * 0.22 : 0);
  const horizontal = distance * THREE.MathUtils.lerp(Math.cos(elev), 1, threshold);
  const height = THREE.MathUtils.lerp(
    1.17 + Math.sin(elev) * distance + raised,
    2.25 - 0.58 * seatMix + Math.sin(tilt) * 1.85,
    threshold,
  );
  const shoulder = (narrow ? 0.18 : 0.68) * (1 - seatMix) * (1 - threshold) * (1 - court);
  eye.set(
    player.x + Math.sin(viewYaw) * horizontal + Math.cos(viewYaw) * shoulder,
    player.y + height,
    player.z + Math.cos(viewYaw) * horizontal - Math.sin(viewYaw) * shoulder,
  );
  for (const s of WORLD_SURFACES) {
    if (
      s.polygon.every(([x, z], i) => {
        const [nx, nz] = s.polygon[(i + 1) % s.polygon.length];
        return (nx - x) * (eye.z - z) - (nz - z) * (eye.x - x) < 0;
      })
    )
      eye.y = Math.max(eye.y, s.heightAt(eye.x, eye.z) + 0.43);
  }
  clearTempleWalls(eye);
  const close = Math.hypot(eye.x - player.x, eye.z - player.z) < 2;
  const lead = close
    ? 0.22
    : THREE.MathUtils.lerp(1.75 + (summit ? seatMix * 2 : 0), 2.15 - 2.05 * seatMix, threshold);
  const aimHeight = THREE.MathUtils.lerp(
    1.32 + raised + (summit ? seatMix * 0.45 : 0) + court * 1.45,
    1.53 - 0.91 * seatMix,
    threshold,
  );
  look.set(
    player.x - Math.sin(viewYaw) * lead,
    player.y + aimHeight,
    player.z - Math.cos(viewYaw) * lead,
  );
  if (companion) {
    look.x += (companion.target.x - player.x) * 0.22 * seatMix;
    look.z += (companion.target.z - player.z) * 0.22 * seatMix;
  }
  const blend = cameraSnap ? 1 : 1 - Math.exp(-dt * 12);
  camera.position.lerp(eye, blend);
  focus.lerp(look, blend);
  camera.lookAt(focus);
  cameraSnap = false;
  if (!inside) {
    showCompass(viewYaw);
    showMap(player, player.yaw);
  }
}
function paintTemple() {
  const kind = temple.practice.state.kind || temple.desired;
  document.body.classList.toggle('performing', Boolean(kind));
  setText(el('place-title'), '운림당');
  setText(el('place-en'), 'UNLIMDANG HALL');
  setText(el('leg'), '본당');
  setText(
    el('objective'),
    kind
      ? '방석에 머무는 동안 마음을 가만히 살펴보세요.'
      : '방석에서 수행을 고르세요. 등 뒤 열린 기둥 너머는 구름무대입니다.',
  );
  setText(el('journal-open').lastElementChild, '수행 수첩');
  el('journal-open').title = '수행 수첩 (M)';
  el('practice-choices').hidden = Boolean(kind);
  el('active-practice').hidden = !kind;
  action.hidden = true;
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
  meditationView.paint(activeMeditation(), atSummit(), sheet.open);
  const indoors = player.area === 'hall';
  document.body.classList.toggle('in-hall', indoors);
  if (indoors) {
    lastUi = '';
    uiAction = undefined;
    return paintTemple();
  }
  document.body.classList.remove('performing');
  setText(el('journal-open').lastElementChild, '산책 수첩');
  el('journal-open').title = '산책 수첩 (M)';
  const yard = player.area === 'courtyard';
  const stage = yard && player.z >= 32.8;
  const i = locationOf(player),
    task = stage
      ? '난간 너머 단풍 절벽과 바다를 내려다보거나, 열린 본당 운림당으로 들어가세요.'
      : yard
        ? matchMedia('(pointer:coarse)').matches
          ? '왼쪽 화면을 앞으로 밀어 목교 계단을 오르세요. 반대편은 포구입니다.'
          : '목교 계단을 올라 절벽 위 구름무대와 운림당으로 들어가세요. 반대편은 포구입니다.'
        : taskOf(player),
    signature = [player.area, stage, i, task, player.complete].join('|');
  if (lastUi !== signature) {
    setText(el('place-title'), stage ? '청운사 구름무대' : yard ? '청운사 전망길' : locations[i][0]);
    setText(
      el('place-en'),
      stage ? 'CLOUD STAGE' : yard ? 'CHEONGUNSA OVERLOOK' : locations[i][1],
    );
    setText(el('objective'), task);
    setText(
      el('leg'),
      stage ? '절벽 무대' : yard ? '산사 초입' : player.complete ? '수련 완료' : '첫 산책',
    );
    document.body.classList.toggle('complete', player.complete);
    document.querySelector('.finish').hidden = !player.complete;
    lastUi = signature;
  }
  let near = runner.nearby();
  if (near === 'cushion') {
    const id = nearestCushion(player).id;
    for (const peer of peers.values()) if (peer.target.seat === id) near = 'occupied';
  }
  if (uiAction !== near) {
    action.classList.toggle('field-action', near === 'cushion' || near === 'occupied');
    action.hidden = !near;
    setText(
      action.querySelector('span'),
      { talk: '말 걸기', sit: '숨 고르기', cushion: '방석 명상', occupied: '방석 사용 중', stand: '일어나기' }[near] || '',
    );
    uiAction = near;
  }
  document.body.classList.toggle('seated', player.mode === 'sit');
  setText(el('elevation'), '해발 ' + Math.round(player.y) + ' m');
}
function atSummit() {
  return player.mode === 'sit' && !fieldSeat(player.seat);
}
function activeMeditation() {
  if (player.mode === 'meditate') return temple.practice.meditation;
  if (player.mode === 'sit') return runner.meditation;
  return null;
}
function tickMeditation(now) {
  // Input can arrive between rendered frames. Advance to that same clock before judging it.
  const time = Math.max(meditationClock, now);
  const dt = (time - meditationClock) / 1000;
  meditationClock = time;
  return player.mode === 'meditate' ? temple.step(dt) : runner.step(dt);
}
function updateMeditationPause() {
  const session = activeMeditation();
  if (!session) return;
  const paused = windowBlurred || document.hidden || sheet.open;
  if (session.state.paused === paused) return;
  const now = performance.now();
  processEvents(tickMeditation(now), now, player.mode === 'meditate');
  session.setPaused(paused);
  input.reset();
  if (paused) practiceAudio.stop();
  meditationView.paint(session, atSummit(), sheet.open);
}
function chooseMeditation(style) {
  const session = activeMeditation();
  if (!session || session.state.paused || sheet.open) return;
  startSound();
  input.reset();
  meditationClock = performance.now();
  const events = session.choose(style);
  processEvents(
    events.concat(tickMeditation(meditationClock)),
    meditationClock,
    player.mode === 'meditate',
  );
  paintUI();
  canvas.focus({ preventScroll: true });
}
function strike(direction) {
  const session = activeMeditation();
  if (!session || session.state.paused || sheet.open) return;
  const now = performance.now();
  const events = tickMeditation(now);
  events.push(...session.press(direction));
  // Publish the new hand pose immediately without advancing the beat a second time.
  events.push(...tickMeditation(now));
  processEvents(events, now, player.mode === 'meditate');
  meditationView.paint(session, atSummit(), sheet.open);
}
function processEvents(events, now, practicing) {
  if (events.includes('breath')) {
    if (transportMode === 'worker') network.post(player, true);
    else if (transportMode === 'solo' || transportMode === 'p2p') localMerit('breath');
  }
  if (practicing) ritualEvents(events);
  else if (player.mode === 'sit' && events.length) practiceAudio.handle(events, audio.muted);
  for (const name of practicing ? [] : events) {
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
  audio.update(player, events, now / 1000);
}
function frame(now) {
  const dt = Math.max(0, Math.min(0.1, (now - lastTime) / 1000));
  lastTime = now;
  hp.update();
  if (hp.over && boot.hidden) {
    requestAnimationFrame(frame);
    return;
  }
  const previousArea = player.area,
    practicing = temple.active;
  const wasSeated = activeMeditation();
  const controls = sheet.open || seatPending || wasSeated ? {} : input.read(yaw);
  const events = wasSeated
    ? tickMeditation(now)
    : practicing
      ? temple.step(dt)
      : runner.step(dt, controls);
  if (!wasSeated) {
    meditationClock = now;
    if (activeMeditation()) {
      input.reset();
      updateMeditationPause();
    }
  }
  processEvents(events, now, practicing);
  emotes.tick(now);
  player.aura = Math.sign(merit.value);
  network?.post(player);
  auras.update(now / 1000, reducedCameraMotion.matches);
  renderPeers(dt, now / 1000);
  hall.update(now / 1000);
  world.update(now / 1000, dt, player);
  poseAvatar(local, player, now / 1000);
  auras.pose(local, player, player.aura);
  cameraFollow(dt);
  punchFx.update(dt, camera);
  renderer.render(scene, camera);
  nameplates.update(
    camera,
    shared || local.speech ? { rig: local, state: player, name: noviceName } : null,
    peers,
    Boolean(activeMeditation()),
  );
  if (
    previousArea !== player.area ||
    now - paintedAt > 70 ||
    events.length ||
    lastMode !== player.mode
  ) {
    paintUI();
    paintedAt = now;
    lastMode = player.mode;
  } else if (wasSeated) meditationView.paint(wasSeated, atSummit(), sheet.open);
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
    transport: transportMode,
    room: activeRoom,
    name: noviceName,
    merit: merit.value,
    hp: hp.hp,
    hpMax: HP_MAX,
    timeLeft: hp.time,
    gameOver: hp.over,
    aura: auras.sign(local),
    cushionCount: FIELD_CUSHIONS.length,
    nearbyCushion: nearestCushion(player)?.id ?? null,
    meritMin: MERIT_MIN,
    meritMax: MERIT_MAX,
    player,
    nearby: player.area === 'hall' ? 'practice' : runner.nearby(),
    practice: temple.practice.state,
    meditation: activeMeditation()
      ? { ...activeMeditation().state, preview: activeMeditation().preview }
      : null,
    altarReady,
    world: { scene: scene.uuid, avatar: local.group.uuid, camera: camera.uuid },
    contacts: contacts(local),
    expression: local.emote?.kind ?? null,
    peers: [...peers.values()].map((p) => ({
      ...p.draw,
      name: p.name,
      aura: auras.sign(p.rig),
      contacts: contacts(p.rig),
      expression: p.rig.emote?.kind ?? null,
    })),
    events: history,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw, tilt },
  });
window.addEventListener('resize', resize);
if (shared) connectNetwork();
else hp.startLocal('solo');
resize();
paintUI();
// The courtyard is playable as soon as the renderer has drawn it. Museum assets
// begin loading with the world and never interrupt movement at the entrance.
requestAnimationFrame((now) => {
  frame(now);
  boot.hidden = true;
  el('island').inert = false;
  if (!hp.over) canvas.focus({ preventScroll: true });
});
