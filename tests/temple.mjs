// Play the public-facing controls. Telemetry and media events are observed only.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { traceWalk, walkToZ } from './courtyard-walk.mjs';

const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const scenario = process.argv[2] || 'solo';
assert.ok(['solo', 'shared'].includes(scenario), 'Choose solo or shared');
const url =
  process.argv[3] || (scenario === 'shared' ? 'http://127.0.0.1:4180/' : 'http://127.0.0.1:4181/sigoku00/');
const output = process.argv[4] || 'docs/courtyard-playtest';
const prefix = process.argv[5] || scenario;
const desktop = { width: 1280, height: 800 };
const phone = { width: 390, height: 844 };
const keys = { bow: '1', pray: '2', chant: '3', meditate: '4' };
const notes = [];
const errors = [];
const browsers = [];
const first = performance.now();
const wait = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 40_000 });
const snap = (p) => p.evaluate(() => window.islandSnapshot());
const mode = (p, expected) =>
  wait(p, (expected) => window.islandSnapshot().player.mode === expected, expected);
const total = (p, kind, minimum) =>
  wait(p, ([kind, n]) => window.islandSnapshot().practice.totals[kind] >= n, [kind, minimum]);
const finished = (p) => wait(p, () => !window.islandSnapshot().practice.busy);
const peer = (p, kind, mat) =>
  wait(
    p,
    ([kind, mat]) =>
      window
        .islandSnapshot()
        .peers.some((player) => player.mode === kind && (mat === undefined || mat === player.mat)),
    [kind, mat],
  );
const shot = (p, name) =>
  p.screenshot({ path: join(output, prefix + '-' + name + '.jpg'), type: 'jpeg', quality: 86 });
function record(profile, action, details) {
  notes.push({ profile, action, ...details });
  console.log(profile, action, details);
}
async function open(browser, touch) {
  const viewport = touch ? phone : desktop;
  const context = await browser.newContext({
    viewport,
    locale: 'ko-KR',
    deviceScaleFactor: 1,
    hasTouch: touch,
    isMobile: touch,
  });
  const page = await context.newPage();
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + new URL(response.url()).pathname);
  });
  const digests = new Map();
  const coreModules = [
    'src/main.js',
    'src/temple.js',
    'src/course.js',
    'src/art/hall-layout.js',
    'src/art/hall.js',
    'src/art/temple-grounds.js',
    'src/art/novice.js',
    'src/practice.js',
    'src/practice-audio.js',
  ];
  page.on('response', (response) => {
    const module = coreModules.find((name) => new URL(response.url()).pathname.endsWith('/' + name));
    if (module)
      digests.set(
        module,
        response.body().then((bytes) => createHash('sha256').update(bytes).digest('hex')),
      );
  });
  const api = new Set();
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname;
    if (path.includes('/api/')) api.add(path.split('/api/')[1]);
  });
  await page.addInitScript(() => {
    const observations = { taps: 0, keys: 0 };
    const tracks = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const result = start.apply(this, args);
      const buffer = this.buffer;
      if (!buffer) return result;
      const samples = buffer.getChannelData(0);
      let peak = 0;
      for (let i = 0; i < samples.length; i += Math.max(1, Math.floor(samples.length / 256))) {
        peak = Math.max(peak, Math.abs(samples[i]));
      }
      const track = {
        duration: buffer.duration,
        loop: this.loop,
        peak,
        started: this.context.currentTime,
        ctx: this.context,
        ended: false,
      };
      tracks.push(track);
      this.addEventListener(
        'ended',
        () => {
          track.ended = true;
        },
        { once: true },
      );
      return result;
    };
    window.readTempleInputs = () => ({
      ...observations,
      tracks: tracks.map((r) => ({
        duration: r.duration,
        loop: r.loop,
        peak: r.peak,
        seconds: r.ctx.currentTime - r.started,
        running: r.ctx.state === 'running',
        ended: r.ended,
      })),
    });
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (e.isTrusted && e.pointerType === 'touch') observations.taps++;
      },
      true,
    );
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.isTrusted) observations.keys++;
      },
      true,
    );
  });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('#boot').waitFor({ state: 'hidden', timeout: 60_000 });
  await wait(page, () => {
    const game = window.islandSnapshot?.();
    return game?.player.area === 'courtyard' && game.altarReady;
  });
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  assert.equal((await snap(page)).mode, scenario);
  assert.equal(await page.locator('[data-practice="bow"]').isVisible(), false);
  assert.equal(await page.locator('#travel').isVisible(), false);
  assert.ok(Math.abs((await snap(page)).player.z - 22) < 0.05);
  assert.equal(digests.size, coreModules.length);
  const hashes = {};
  for (const [name, hash] of digests) {
    hashes[name] = await hash;
    if (process.env.CHECK_WORKSPACE_HASHES === '1') {
      const bytes = await readFile(new URL('../' + name, import.meta.url));
      assert.equal(
        hashes[name],
        createHash('sha256').update(bytes).digest('hex'),
        name + ' 배포본과 작업본 SHA-256',
      );
    }
  }
  return { page, api, hashes, touch, profile: touch ? 'touch' : 'keyboard', viewport };
}
async function select(actor, kind) {
  if (actor.touch) await actor.page.locator('[data-practice="' + kind + '"]').tap();
  else await actor.page.keyboard.press(keys[kind]);
  await mode(actor.page, kind);
  if (kind === 'meditate') await activate(actor, '#med-free');
}
async function next(actor) {
  if (actor.touch) await actor.page.locator('#practice-next').tap();
  else await actor.page.keyboard.press('f');
}
async function stand(actor) {
  if (actor.touch) {
    const meditating = (await snap(actor.page)).practice.kind === 'meditate';
    await actor.page.locator(meditating ? '#med-stand' : '#practice-stop').tap();
  }
  else await actor.page.keyboard.press('Escape');
  await mode(actor.page, 'idle');
  assert.equal((await snap(actor.page)).player.mat, null);
}
async function activate(actor, selector) {
  const el = actor.page.locator(selector);
  if (actor.touch) await el.tap();
  else {
    for (let i = 0; i < 30 && !(await el.evaluate((node) => node === document.activeElement)); i++) {
      await actor.page.keyboard.press('Tab');
    }
    assert.ok(await el.evaluate((node) => node === document.activeElement), selector + '에 Tab 키로 접근');
    await actor.page.keyboard.press('Enter');
  }
}
async function layout(page, selectors) {
  const problems = await page.evaluate(
    (selectors) =>
      selectors.flatMap((s) => {
        const el = document.querySelector(s),
          r = el.getBoundingClientRect();
        const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return r.width > 0 &&
          r.height > 0 &&
          r.top >= 0 &&
          r.left >= 0 &&
          r.bottom <= innerHeight + 1 &&
          r.right <= innerWidth + 1 &&
          el.contains(at)
          ? []
          : [s];
      }),
    selectors,
  );
  assert.deepEqual(problems, []);
}
// The loop is the full recorded chant. The short leader and wooden block use separate decoded buffers.
async function chantTrack(page, playing) {
  await wait(
    page,
    (wantPlaying) =>
      window
        .readTempleInputs()
        .tracks.some(
          (track) =>
            track.loop &&
            track.duration > 60 &&
            track.ended !== wantPlaying &&
            track.running &&
            track.peak > 0 &&
            track.seconds > 0.25,
        ),
    playing,
  );
  return page.evaluate(() =>
    window.readTempleInputs().tracks.find((track) => track.loop && track.duration > 60),
  );
}
async function rituals(actor) {
  const { page, profile, touch, api, viewport } = actor;
  const start = (await snap(page)).player;
  await shot(page, profile + '-courtyard');
  if (!touch) {
    await page.keyboard.press('1');
    assert.equal((await snap(page)).practice.kind, null, 'performances begin only inside the hall');
  }
  const entrance = await traceWalk(page, 36, touch, ['courtyard', 'hall']);
  record(profile, '앞마당에서 계단과 문턱을 걸어 불당에 들어감', entrance);
  await layout(
    page,
    Object.keys(keys).map((k) => '[data-practice="' + k + '"]'),
  );
  await shot(page, profile + '-hall');
  await select(actor, 'bow');
  await wait(page, () => {
    const p = window.islandSnapshot().practice;
    return p.busy && p.phase > 0.38 && p.phase < 0.69;
  });
  assert.equal((await snap(page)).practice.totals.bow, 0);
  await shot(page, profile + '-bow');
  await total(page, 'bow', 1);
  await next(actor);
  await total(page, 'bow', 2);
  record(profile, '한 배를 마치고 다시 한 배', { bows: (await snap(page)).practice.totals.bow });
  await stand(actor);

  await select(actor, 'pray');
  for (let i = 1; i <= 108; i++) {
    await finished(page);
    await next(actor);
    await total(page, 'pray', i);
  }
  assert.equal((await snap(page)).practice.totals.pray, 108);
  await wait(page, () => document.querySelector('#rite-counter').textContent.includes('1바퀴'));
  const beads = await page.locator('#rite-counter').innerText();
  assert.match(beads, /108.*1바퀴/);
  record(profile, '염주 108알 한 바퀴', { counter: beads });
  await shot(page, profile + '-beads');
  await stand(actor);

  await select(actor, 'chant');
  await layout(page, ['#chant-listen', '#practice-next', '#practice-stop']);
  await activate(actor, '#chant-listen');
  const recording = await chantTrack(page, true);
  await activate(actor, '#chant-listen');
  await chantTrack(page, false);
  await page.evaluate(() => {
    const phrase = document.querySelector('#chant-phrase');
    const letters = [];
    const observer = new MutationObserver(() => {
      const current = phrase.hidden ? '' : phrase.querySelector('.lit')?.textContent;
      if (current && letters.at(-1) !== current) letters.push(current);
    });
    observer.observe(phrase, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    window.readChantLetters = () => {
      observer.disconnect();
      return letters;
    };
  });
  await next(actor);
  await wait(
    page,
    () =>
      Boolean(document.querySelector('#chant-phrase:not([hidden]) .lit')) &&
      window.islandSnapshot().practice.phase > 0.49 &&
      window.islandSnapshot().practice.busy,
  );
  await shot(page, profile + '-chant');
  await total(page, 'chant', 1);
  const letters = await page.evaluate(() => window.readChantLetters());
  assert.deepEqual(letters, Array.from('나무아미타불'));
  const tracks = await page.evaluate(() => window.readTempleInputs().tracks);
  const leader = tracks.find((t) => !t.loop && Math.abs(t.duration - 2.4) < 0.04 && t.peak > 0);
  const strikes = tracks.filter((t) => !t.loop && t.duration < 1 && t.peak > 0);
  assert.ok(leader, '선창 녹음 재생');
  assert.ok(strikes.length >= 6, '여섯 음절에 맞춘 목탁');
  record(profile, '녹음 재생·정지, 선창 뒤 염불 한 구절', {
    recording,
    letters,
    leaderSeconds: leader.duration,
    strikes: strikes.length,
    phrases: (await snap(page)).practice.totals.chant,
  });
  await stand(actor);

  await select(actor, 'meditate');
  assert.equal(await page.locator('#practice-next').isVisible(), false);
  await wait(page, () => window.islandSnapshot().practice.breath > 0.75);
  await shot(page, profile + '-meditate');
  await total(page, 'meditate', 3);
  record(profile, '정좌하고 세 호흡', { breaths: (await snap(page)).practice.totals.meditate });
  await stand(actor);
  const completed = (await snap(page)).practice.totals;
  const exit = await traceWalk(page, 12, touch, ['hall', 'courtyard', 'island']);
  assert.equal((await snap(page)).player.appearance, start.appearance);
  assert.equal((await snap(page)).player.surfaceId, 'pier');
  await shot(page, profile + '-pier');
  const returnTrip = await traceWalk(page, 36, touch, ['island', 'courtyard', 'hall']);
  record(profile, '불당에서 마당을 지나 포구로 걸어 나온 뒤 문턱으로 재입장', { exit, returnTrip });
  assert.deepEqual((await snap(page)).practice.totals, completed);
  const audit = await page.evaluate(() => window.readTempleInputs());
  if (touch) {
    assert.ok(audit.taps >= 108);
    assert.equal(audit.keys, 0);
  } else {
    assert.ok(audit.keys >= 108);
    assert.equal(audit.taps, 0);
  }
  assert.deepEqual([...api], []);
  record(profile, '섬에 나갔다 청연당으로 돌아옴', {
    appearance: start.appearance,
    viewport,
    totals: completed,
    modules: actor.hashes,
    trustedTouches: audit.taps,
    trustedKeys: audit.keys,
    apiRequests: [...api],
  });
}
async function shared(a, b) {
  const A = a.page,
    B = b.page;
  await Promise.all([peer(A, 'idle', null), peer(B, 'idle', null)]);
  assert.equal((await snap(A)).peers.length, 1);
  assert.equal((await snap(B)).peers.length, 1);
  // Stand to one side so the observer can see the visitor's feet through the doorway.
  await B.keyboard.down('d');
  await wait(B, () => window.islandSnapshot().player.x < -1.02);
  await B.keyboard.up('d');
  await walkToZ(B, 32.2);
  const entrance = await traceWalk(A, 36, false, ['courtyard', 'hall']);
  await wait(B, () =>
    window.islandSnapshot().peers.some((p) => p.area === 'hall' && p.mode === 'idle' && p.z >= 36),
  );
  await wait(A, () => window.islandSnapshot().peers.some((p) => p.area === 'courtyard' && p.z > 32));
  const outdoorObserver = await snap(B);
  const indoorActor = await snap(A);
  const seen = outdoorObserver.peers[0];
  assert.ok(seen.contacts?.length === 2 && Math.abs(seen.z - indoorActor.player.z) < 0.15);
  await shot(B, 'doorway-from-courtyard');
  record('shared', '마당에 선 WebKit에서 문 안의 Chrome 동자승 관찰', {
    observer: outdoorObserver.player,
    visitor: seen,
    entrance,
  });
  await traceWalk(B, 36, false, ['courtyard', 'hall']);
  await Promise.all([select(a, 'bow'), select(b, 'pray')]);
  const matA = (await snap(A)).player.mat,
    matB = (await snap(B)).player.mat;
  assert.ok(Number.isInteger(matA) && Number.isInteger(matB) && matA !== matB);
  await Promise.all([peer(B, 'bow', matA), peer(A, 'pray', matB)]);
  await next(b);
  await wait(A, () => window.islandSnapshot().peers.some((p) => p.mode === 'pray' && p.cycles === 1));
  await finished(A);
  await next(a);
  await wait(B, () =>
    window.islandSnapshot().peers.some((p) => p.mode === 'bow' && p.phase > 0.42 && p.phase < 0.62),
  );
  const low = (await snap(B)).peers.find((p) => p.mat === matA).contacts[0].palm.y;
  await shot(B, 'two-visitors');
  await wait(B, () => window.islandSnapshot().peers.some((p) => p.mode === 'bow' && p.phase > 0.97));
  const high = (await snap(B)).peers.find((p) => p.mat === matA).contacts[0].palm.y;
  assert.ok(high - low > 0.35, '다른 브라우저에서 상대의 손이 방석에 내려갔다 다시 올라온다');
  record('shared', '동시 수행과 서로 다른 방석', {
    chromeMat: matA,
    webkitMat: matB,
    received: ['bow', 'pray'],
    peerBeads: 1,
    remotePalmY: { lowered: low, raised: high },
  });
  await Promise.all([stand(a), stand(b)]);
  await Promise.all([peer(A, 'idle', null), peer(B, 'idle', null)]);
  await Promise.all([select(a, 'chant'), select(b, 'meditate')]);
  await Promise.all([next(a), peer(A, 'meditate', (await snap(B)).player.mat)]);
  await wait(B, () => window.islandSnapshot().peers.some((p) => p.mode === 'chant' && p.phase > 0.45));
  await wait(A, () => window.islandSnapshot().peers.some((p) => p.mode === 'meditate' && p.breath > 0.48));
  await shot(A, 'chant-and-meditation');
  record('shared', '상대 염불 진행과 명상 호흡 수신', { received: ['chant', 'meditate'] });
  const released = (await snap(A)).player.mat;
  await stand(a);
  const exit = await traceWalk(A, 12, false, ['hall', 'courtyard', 'island']);
  await wait(B, () => window.islandSnapshot().peers.some((p) => p.area === 'island' && p.mode === 'idle'));
  await wait(A, () => window.islandSnapshot().peers.some((p) => p.area === 'hall' && p.mode === 'meditate'));
  const returnTrip = await traceWalk(A, 36, false, ['island', 'courtyard', 'hall']);
  await select(a, 'bow');
  assert.equal((await snap(A)).player.mat, released);
  await peer(B, 'bow', released);
  assert.ok(a.api.has('mat') && b.api.has('mat'));
  record('shared', '포구와 불당에 떨어져서도 동행을 추적하고 돌아온 방석 재사용', {
    mat: released,
    exit,
    returnTrip,
    api: [...a.api].sort(),
  });
}
try {
  await mkdir(output, { recursive: true });
  const chrome = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  browsers.push(chrome);
  const engines = { chrome: chrome.version() };
  if (scenario === 'shared') {
    const web = await webkit.launch();
    browsers.push(web);
    engines.webkit = web.version();
    const [a, b] = await Promise.all([open(chrome, false), open(web, false)]);
    await shared(a, b);
  } else {
    // Keep both active views in separate contexts; keyboard and touch inputs are independent.
    const actors = await Promise.all([open(chrome, false), open(chrome, true)]);
    await Promise.all(actors.map(rituals));
  }
  assert.deepEqual(errors, []);
  await writeFile(
    join(output, prefix + '.json'),
    JSON.stringify(
      {
        url,
        scenario,
        engines,
        testedAt: new Date().toISOString(),
        altarReadyAtEntry: true,
        seconds: Math.round((performance.now() - first) / 1000),
        observations: notes,
        errors,
      },
      null,
      2,
    ) + '\n',
  );
} finally {
  await Promise.all(browsers.map((b) => b.close()));
}
