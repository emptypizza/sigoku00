// Move through the courtyard with normal browser controls. The game's snapshot is read only.
import assert from 'node:assert/strict';

export const readWorld = (page) => page.evaluate(() => window.islandSnapshot());
const sessions = new WeakMap();
async function touchSession(page) {
  if (!sessions.has(page)) sessions.set(page, page.context().newCDPSession(page));
  return sessions.get(page);
}
async function moveFinger(page, dx, dy, walking) {
  const cdp = await touchSession(page);
  const { width, height } = page.viewportSize();
  const finger = {
    x: Math.round(width * (walking ? 0.24 : 0.72)),
    y: Math.round(height * 0.44),
    id: 7,
  };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ ...finger, x: finger.x + dx, y: finger.y + dy }],
  });
  return () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
export async function walkToZ(page, target, touch = false) {
  const { player, camera } = await readWorld(page);
  const sign = Math.sign(target - player.z);
  if (Math.abs(target - player.z) < 0.12) return;
  const along = Math.cos(camera.yaw);
  assert.ok(Math.abs(along) > 0.985, 'camera is aligned with the courtyard path');
  const key = sign * along < 0 ? 'w' : 's';
  let release;
  if (touch) release = await moveFinger(page, 0, key === 'w' ? -45 : 45, true);
  else {
    await page.locator('#world').focus();
    await page.keyboard.down('Shift');
    await page.keyboard.down(key);
    release = async () => {
      await page.keyboard.up(key);
      await page.keyboard.up('Shift');
    };
  }
  try {
    await page.waitForFunction(
      ({ sign, target }) => sign * (window.islandSnapshot().player.z - target) >= 0,
      { sign, target },
      { timeout: 30_000, polling: 'raf' },
    );
  } finally {
    await release();
  }
  await page.waitForFunction(() => window.islandSnapshot().player.mode === 'idle', null, { timeout: 5000 });
}
export async function faceCourse(page, touch = false) {
  // Camera yaw is changed exclusively by dragging the canvas. Keep each swipe on screen.
  for (let i = 0; i < 20; i++) {
    const { camera } = await readWorld(page);
    const angle = Math.atan2(Math.sin(camera.yaw), Math.cos(camera.yaw));
    if (Math.abs(angle) < 0.018) return;
    const { width, height } = page.viewportSize();
    const distance = Math.min(Math.abs(angle) / 0.006, width * 0.17) * Math.sign(angle);
    if (touch) {
      const release = await moveFinger(page, distance, 0, false);
      await release();
    } else {
      const x = width * 0.67,
        y = height * 0.43;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + distance, y, { steps: 3 });
      await page.mouse.up();
    }
  }
  throw new Error('The course heading was not reached with camera drags');
}
export async function traceWalk(page, target, touch, expectedAreas) {
  const assetRequests = [];
  const onRequest = (r) => {
    if (
      ['document', 'stylesheet', 'script', 'image', 'font'].includes(r.resourceType()) ||
      /\.(glb|gltf|bin|ktx2)(?:$|\?)/i.test(r.url())
    )
      assetRequests.push(r.url());
  };
  page.on('request', onRequest);
  const initial = await readWorld(page);
  const nav = await page.evaluate(() => ({ origin: performance.timeOrigin, url: location.href }));
  await page.evaluate(() => {
    const canvas = document.querySelector('#world');
    const boot = document.querySelector('#boot');
    const log = {
      areas: [],
      areaChanges: [],
      frames: 0,
      maxStep: 0,
      maxVerticalStep: 0,
      overlays: 0,
      replacedCanvas: false,
      changedWorld: false,
    };
    const identities = window.islandSnapshot().world;
    let previous, animation;
    const observe = () => {
      const { player: p, world, camera } = window.islandSnapshot();
      log.frames++;
      if (
        !world ||
        !identities ||
        world.scene !== identities.scene ||
        world.avatar !== identities.avatar ||
        world.camera !== identities.camera
      )
        log.changedWorld = true;
      if (!boot.hidden) log.overlays++;
      if (document.querySelector('#world') !== canvas) log.replacedCanvas = true;
      if (previous) {
        log.maxStep = Math.max(log.maxStep, Math.hypot(p.x - previous.x, p.y - previous.y, p.z - previous.z));
        log.maxVerticalStep = Math.max(log.maxVerticalStep, Math.abs(p.y - previous.y));
      }
      if (log.areas.at(-1) !== p.area) {
        log.areas.push(p.area);
        const cameraStep = previous
          ? Math.hypot(
              camera.x - previous.camera.x,
              camera.y - previous.camera.y,
              camera.z - previous.camera.z,
            )
          : 0;
        log.areaChanges.push({
          area: p.area,
          x: p.x,
          y: p.y,
          z: p.z,
          cameraStep,
          from: previous && { ...previous },
        });
      }
      previous = { area: p.area, x: p.x, y: p.y, z: p.z, camera: { x: camera.x, y: camera.y, z: camera.z } };
    };
    const collect = () => {
      observe();
      animation = requestAnimationFrame(collect);
    };
    collect();
    window.finishCourtyardTrace = () => {
      cancelAnimationFrame(animation);
      observe();
      return log;
    };
  });
  let trace;
  try {
    await walkToZ(page, target, touch);
  } finally {
    page.removeListener('request', onRequest);
    trace = await page.evaluate(() => window.finishCourtyardTrace());
  }
  const final = await readWorld(page);
  assert.deepEqual(await page.evaluate(() => ({ origin: performance.timeOrigin, url: location.href })), nav);
  assert.ok(initial.world?.scene && initial.world?.avatar && initial.world?.camera);
  assert.deepEqual(final.world, initial.world);
  assert.deepEqual(trace.areas, expectedAreas);
  assert.equal(trace.changedWorld, false);
  assert.ok(
    trace.areaChanges.every((change) => change.cameraStep < 1.5),
    'camera follows without a cut at area boundaries',
  );
  assert.equal(trace.replacedCanvas, false);
  assert.equal(trace.overlays, 0);
  assert.deepEqual(assetRequests, []);
  assert.ok(
    trace.frames > 15 && trace.maxStep < 0.8 && trace.maxVerticalStep < 0.35,
    'each sampled movement through the doorway and path is continuous: ' + JSON.stringify(trace),
  );
  return { fromZ: initial.player.z, toZ: final.player.z, ...trace, world: initial.world, assetRequests };
}
