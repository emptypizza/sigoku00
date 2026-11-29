// Exercise the seated game from the courtyard spawn. Telemetry only reads frames and peer poses.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { faceCourse, readWorld, walkToZ } from './courtyard-walk.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const [
  url = 'http://127.0.0.1:4181/sigoku00/',
  site = 'hall',
  profile = 'desktop',
  out = '/tmp/island-meditation',
] = process.argv.slice(2);
const sizes = { desktop: [1440, 900], portrait: [390, 844], landscape: [844, 390] };
assert.ok(Object.hasOwn(sizes, profile) && ['hall', 'summit', 'shared'].includes(site));
const [width, height] = sizes[profile];
const mobile = profile !== 'desktop';
const files = site + '-' + profile;
const buttons = ['up', 'left', 'right', 'down'];
const arrows = ['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown'];
const wasd = ['w', 'a', 'd', 's'];
const korean = ['ㅈ', 'ㅁ', 'ㅇ', 'ㄴ'];
const issues = [],
  api = new Set(),
  moduleHashes = new Map(),
  checks = [],
  browsers = [];
const wait = (p, pred, data, timeout = 12000) =>
  p.waitForFunction(pred, data, { timeout, polling: 'raf' });
const med = (p) => p.evaluate(() => window.islandSnapshot().meditation);
const stage = (p, expected) =>
  wait(p, (value) => window.islandSnapshot().meditation?.stage === value, expected);
const shot = (p, name) =>
  p.screenshot({ path: join(out, files + '-' + name + '.jpg'), type: 'jpeg', quality: 84 });
const record = (check, details = {}) => {
  checks.push({ check, ...details });
  console.log(check, details);
};

async function open(touch) {
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
  });
  browsers.push(browser);
  const context = await browser.newContext({
    viewport: { width, height },
    screen: { width, height },
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: 1,
    locale: 'ko-KR',
  });
  const p = await context.newPage();
  p.on('pageerror', (e) => issues.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.status() + ' ' + r.url());
    const module = ['src/main.js', 'src/meditation.js', 'src/art/novice.js'].find((name) =>
      new URL(r.url()).pathname.endsWith('/' + name),
    );
    if (module)
      moduleHashes.set(
        module,
        r.body().then((bytes) => createHash('sha256').update(bytes).digest('hex')),
      );
  });
  p.on('request', (r) => {
    if (new URL(r.url()).pathname.includes('/api/'))
      api.add(new URL(r.url()).pathname.split('/api/')[1]);
  });
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.locator('#boot').waitFor({ state: 'hidden', timeout: 60000 });
  await wait(p, () => window.islandSnapshot?.().altarReady, null, 60000);
  assert.equal((await readWorld(p)).player.area, 'courtyard');
  return p;
}
async function pressButton(p, selector, touch = mobile) {
  const el = p.locator(selector);
  if (touch) return el.tap();
  await el.focus();
  await p.keyboard.press('Enter');
}
async function takeMat(p, touch = mobile) {
  if ((await readWorld(p)).player.area !== 'hall') await walkToZ(p, 36, touch);
  if (touch) await p.locator('[data-practice="meditate"]').tap();
  else await p.keyboard.press('4');
  await stage(p, 'choose');
  const s = await readWorld(p);
  assert.equal(s.player.mode, 'meditate');
  assert.ok(Number.isInteger(s.player.mat));
  return s.player.mat;
}
async function approachSummit(p) {
  await faceCourse(p, mobile);
  await walkToZ(p, 9, mobile);
  const cdp = mobile ? await p.context().newCDPSession(p) : null;
  const origin = { x: Math.round(width * 0.22), y: Math.round(height * 0.65), id: 1 };
  const left = { ...origin, y: origin.y - 49 };
  const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  for (const [launch, targetStage] of [
    [-47.72, 1],
    [-60.46, 2],
    [-109.1, 3],
  ]) {
    if (mobile) {
      await send('touchStart', origin);
      await send('touchMove', left);
    } else {
      await p.keyboard.down('Shift');
      await p.keyboard.down('w');
    }
    if (targetStage === 1) {
      await wait(p, () => window.islandSnapshot().player.z < -46.0, null, 60000);
      if (mobile) {
        left.y = origin.y - 28;
        await send('touchMove', left);
      } else await p.keyboard.up('Shift');
    }
    await wait(p, (z) => window.islandSnapshot().player.z <= z, launch, 60000);
    if (mobile) {
      const r = await p.locator('#jump').boundingBox();
      await send('touchStart', left, { x: r.x + r.width / 2, y: r.y + r.height / 2, id: 2 });
    } else await p.keyboard.press('Space');
    await wait(p, () => window.islandSnapshot().player.mode === 'jump');
    if (mobile) {
      await send('touchEnd');
      left.y = origin.y - 49;
    } else {
      await p.keyboard.up('w');
      await p.keyboard.up('Shift');
    }
    await wait(
      p,
      (n) =>
        window.islandSnapshot().player.stage === n && window.islandSnapshot().player.mode === 'idle',
      targetStage,
    );
  }
  await walkToZ(p, -175.5, mobile);
  if (mobile) await p.locator('#action').tap();
  else await p.keyboard.press('f');
  await stage(p, 'choose');
  assert.equal((await readWorld(p)).player.mode, 'sit');
}
async function layout(p, selectors) {
  const results = await p.evaluate(
    (selectors) =>
      selectors.map((s) => {
        const el = document.querySelector(s),
          r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return {
          s,
          reachable: el.contains(hit),
          x: r.x,
          y: r.y,
          w: r.width,
          h: r.height,
          inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
        };
      }),
    selectors,
  );
  for (const r of results) {
    assert.ok(
      r.inView && r.reachable,
      'Control must fit the viewport and receive touches: ' + JSON.stringify(r),
    );
    if (mobile && r.s.includes('med-dir'))
      assert.ok(r.w >= 43 && r.h >= 43, 'Direction button thumb target');
  }
  return results.map(({ s, w, h }) => [s, Math.round(w), Math.round(h)]);
}
async function startRound(p, touch = mobile) {
  await pressButton(p, '#med-rhythm', touch);
  await stage(p, 'lead');
}
async function cue(p, beat) {
  await wait(
    p,
    (beat) => {
      const m = window.islandSnapshot().meditation;
      return (
        m.stage === 'play' && !m.paused && m.beat === beat && m.untilBeat <= 0.13 && m.untilBeat >= -0.12
      );
    },
    beat,
  );
}
async function direction(p, beat, target = beat, keys = arrows, touch = mobile) {
  await cue(p, beat);
  if (touch) {
    const r = await p.locator('[data-med-dir="' + buttons[target] + '"]').boundingBox();
    await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
  } else if (keys === korean) {
    const cdp = await p.context().newCDPSession(p);
    const physical = wasd[target].toUpperCase();
    for (const type of ['rawKeyDown', 'keyUp']) {
      await cdp.send('Input.dispatchKeyEvent', {
        type,
        code: 'Key' + physical,
        key: type === 'keyUp' ? wasd[target] : korean[target],
        windowsVirtualKeyCode: physical.charCodeAt(0),
      });
    }
    await cdp.detach();
  } else await p.keyboard.press(keys[target]);
  const m = await med(p);
  assert.equal(
    m.feedback,
    beat === target ? 'hit' : 'miss',
    'feedback on ' + buttons[beat] + ' input ' + buttons[target],
  );
}
async function waitCycles(p, count) {
  await wait(p, (n) => window.islandSnapshot().meditation.cycles === n, count);
}
async function pauseJournal(p) {
  await p.keyboard.press('m');
  await p.locator('#sheet[open]').waitFor();
  await wait(p, () => window.islandSnapshot().meditation.paused);
  const before = await med(p);
  await p.waitForTimeout(1150);
  const after = await med(p);
  assert.equal(after.beat, before.beat);
  assert.equal(after.untilBeat, before.untilBeat);
  await p.keyboard.press('Escape');
  await wait(
    p,
    () => !document.querySelector('#sheet').open && !window.islandSnapshot().meditation.paused,
  );
  const resume = await med(p);
  await p.waitForTimeout(350);
  assert.equal((await med(p)).untilBeat, resume.untilBeat, 'Preview before the resumed cue');
  record('Journal freezes the beat and returns to a preview');
}
async function playRound(p) {
  await layout(p, ['#med-rhythm', '#med-free', '#med-stand']);
  await p.waitForTimeout(850);
  const opening = await readWorld(p);
  assert.equal(opening.meditation.cycles, 0, 'Choosing a style grants no breath');
  assert.equal(opening.contacts.length, 2);
  const palmAheadOfHeel =
    opening.contacts.reduce(
      (sum, { foot, palm }) =>
        sum -
        (palm.x - foot.x) * Math.sin(opening.player.yaw) -
        (palm.z - foot.z) * Math.cos(opening.player.yaw),
      0,
    ) / opening.contacts.length;
  assert.ok(
    palmAheadOfHeel > 0.18,
    'Settled heels are behind the hands along the novice’s facing direction',
  );
  record('Fresh seat before selecting a style', {
    mat: opening.player.mat,
    seat: opening.player.seat,
    avatar: opening.player.appearance,
    yaw: opening.player.yaw,
    palmAheadOfHeel,
    feet: opening.contacts.map((c) => c.foot),
    palms: opening.contacts.map((c) => c.palm),
  });
  await shot(p, 'seiza');
  await startRound(p);
  await wait(p, () => {
    const m = window.islandSnapshot().meditation;
    return m.stage === 'lead' && m.untilBeat < 1.08 && m.untilBeat > 0.6 && m.opacity === 1;
  });
  await shot(p, 'first-guide');
  if (site === 'hall' && !mobile) {
    await pauseJournal(p);
    await cue(p, 0);
    await p.keyboard.down('w');
    assert.equal((await med(p)).feedback, 'hit');
    await cue(p, 1);
    await p.keyboard.down('w'); // trusted autoRepeat must not consume the next cue
    await direction(p, 1, 1, wasd);
    await p.keyboard.up('w');
    await direction(p, 2, 3);
    await p.keyboard.press('ArrowRight');
    assert.equal((await med(p)).feedback, 'miss', 'A correction does not score twice on the same cue');
    await cue(p, 3); // deliberately miss this cue
    await cue(p, 0);
    assert.equal((await med(p)).cycles, 0, 'A phrase with only two correct beats repeats');
    record('Held key, wrong direction, double input and omitted beat yield no breath');
  }
  const targets = buttons.map((name) => '[data-med-dir="' + name + '"]');
  const sizes = await layout(p, targets);
  for (let cycle = 0; cycle < 3; cycle++) {
    for (let beat = 0; beat < 4; beat++) {
      if (cycle === 2 && beat === 1) {
        await wait(p, () => {
          const m = window.islandSnapshot().meditation;
          return m.beat === 1 && m.untilBeat < 0.83 && m.untilBeat > 0.52 && m.opacity === 0.45;
        });
        await shot(p, 'faint-guide');
      }
      if (cycle === 1 && beat === 0) {
        await direction(p, beat, 3);
        assert.equal((await med(p)).opacity, 1);
      } else {
        const keyboard = [arrows, wasd, korean][cycle];
        await direction(p, beat, beat, keyboard);
      }
      if (cycle === 0 && beat === 0) {
        await p.waitForTimeout(140);
        await shot(p, 'cue');
      }
      if (cycle === 1 && beat === 1)
        assert.equal((await med(p)).opacity, 1, 'Guidance returns on the following cue');
    }
    await waitCycles(p, cycle + 1);
    const m = await med(p);
    if (cycle < 2) assert.equal(m.opacity, cycle === 0 ? 0.7 : 0.45);
  }
  await stage(p, 'rest');
  const done = await readWorld(p);
  for (const key of ['x', 'y', 'z', 'mat', 'seat'])
    assert.equal(done.player[key], opening.player[key], 'Seated gestures retain ' + key);
  assert.equal(done.player.falls, opening.player.falls);
  record('Three credited breaths, three-of-four accepted, fading and restored guide', {
    stage: done.meditation.stage,
    cycles: done.meditation.cycles,
    buttonSizes: sizes,
    mode: done.player.mode,
    mat: done.player.mat,
    seat: done.player.seat,
  });
  await p.waitForTimeout(1150);
  await shot(p, 'rest');
  if (site === 'summit') {
    assert.ok(done.player.complete);
    const pending = p.waitForEvent('download');
    await pressButton(p, '#photo');
    const file = join(out, files + '-photo.png');
    await (await pending).saveAs(file);
    const bytes = await readFile(file);
    assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
    assert.ok(bytes.length > 20000);
    assert.equal(bytes.readUInt32BE(16), width);
    assert.equal(bytes.readUInt32BE(20), height);
    await pressButton(p, '#again');
    await wait(
      p,
      () =>
        window.islandSnapshot().player.surfaceId === 'pier' &&
        window.islandSnapshot().player.stage === 0,
    );
    record('Completed at summit, downloaded rendered PNG and restarted at pier', {
      bytes: bytes.length,
    });
  } else {
    await pressButton(p, '#med-free');
    await stage(p, 'free');
    await waitCycles(p, 1);
    await pressButton(p, '#med-stand');
    await wait(
      p,
      () =>
        window.islandSnapshot().player.mode === 'idle' && window.islandSnapshot().player.mat === null,
    );
    const n = (await readWorld(p)).practice.totals.meditate;
    await takeMat(p);
    await startRound(p);
    await direction(p, 0);
    if (mobile) await p.locator('#med-stand').tap();
    else await p.keyboard.press('Escape');
    await wait(
      p,
      () =>
        window.islandSnapshot().player.mode === 'idle' && window.islandSnapshot().player.mat === null,
    );
    assert.equal(
      (await readWorld(p)).practice.totals.meditate,
      n,
      'Midphrase exit awards no extra breath',
    );
    record('Continued in free mode, stood and canceled another round midphrase', { total: n });
  }
}
async function sharedHall(a, b) {
  // Independent browsers retain their own document focus and audio clocks.
  const matA = await takeMat(a, false);
  await walkToZ(b, 36.8);
  await b.keyboard.down('d');
  await wait(b, () => window.islandSnapshot().player.x < -3.7);
  await b.keyboard.up('d');
  async function orbit(dx) {
    await b.mouse.move(700, 490);
    await b.mouse.down();
    await b.mouse.move(700 + dx, 490, { steps: 16 });
    await b.mouse.up();
    await b.waitForTimeout(450);
  }
  await orbit(-262);
  await shot(b, 'side-seiza');
  await orbit(262);
  await b.keyboard.down('a');
  await wait(b, () => window.islandSnapshot().player.x > -1.8);
  await b.keyboard.up('a');
  await walkToZ(b, 39.4);
  const matB = await takeMat(b, false);
  assert.notEqual(matA, matB);
  await pressButton(b, '#med-free', false);
  await stage(b, 'free');
  await wait(
    b,
    (id) => window.islandSnapshot().peers.some((p) => p.mat === id && p.mode === 'meditate'),
    matA,
  );
  await b.evaluate((id) => {
    const seen = new Map();
    window.remoteGestures = () => [...seen.values()];
    let sampling = true;
    window.stopGestureObservation = () => {
      sampling = false;
    };
    function tick() {
      const peer = window.islandSnapshot().peers.find((p) => p.mat === id);
      if (peer && peer.gesture > 0)
        seen.set(peer.gesture, {
          gesture: peer.gesture,
          mode: peer.mode,
          mat: peer.mat,
          palms: peer.contacts.map((c) => c.palm),
        });
      if (sampling) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }, matA);
  await startRound(a, false);
  for (let i = 0; i < 4; i++) await direction(a, i, i, arrows, false);
  await waitCycles(a, 1);
  await wait(b, () => window.remoteGestures().length === 4);
  const poses = await b.evaluate(() => window.remoteGestures());
  await b.evaluate(() => window.stopGestureObservation());
  await shot(b, 'observer');
  assert.deepEqual(
    poses.map((v) => v.gesture),
    [1, 2, 3, 4],
  );
  const palmSpan = Math.max(
    ...poses.flatMap((a) =>
      poses.map((b) =>
        Math.hypot(
          a.palms[0].x - b.palms[0].x,
          a.palms[0].y - b.palms[0].y,
          a.palms[0].z - b.palms[0].z,
        ),
      ),
    ),
  );
  assert.ok(palmSpan > 0.04, 'Observer saw rendered hand positions change');
  await a.keyboard.press('Escape');
  await wait(b, () => window.islandSnapshot().peers.some((p) => p.mat === null && p.mode === 'idle'));
  assert.equal((await readWorld(b)).player.mat, matB);
  record('Two independent browsers, different mats, four remote gestures and released mat', {
    matA,
    matB,
    palmSpan,
    poses,
  });
}
try {
  await mkdir(out, { recursive: true });
  const page = await open(mobile);
  if (site === 'shared') {
    const observer = await open(false);
    await sharedHall(page, observer);
    assert.ok(api.has('mat') && api.has('move'));
  } else {
    if (site === 'hall') await takeMat(page);
    else await approachSummit(page);
    await playRound(page);
    assert.equal((await readWorld(page)).mode, 'solo');
    assert.equal(api.size, 0, 'Solo session sent network game requests');
  }
  assert.deepEqual(issues, []);
  const report = {
    url,
    site,
    profile,
    testedAt: new Date().toISOString(),
    modules: Object.fromEntries(
      await Promise.all([...moduleHashes].map(async ([name, hash]) => [name, await hash])),
    ),
    viewport: { width, height },
    browser: browsers[0].version(),
    api: [...api].sort(),
    checks,
    errors: issues,
  };
  await writeFile(join(out, files + '.json'), JSON.stringify(report, null, 2) + '\n');
} finally {
  await Promise.all(browsers.map((b) => b.close()));
}
