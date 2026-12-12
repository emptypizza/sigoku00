// Render the actual rig and facial geometry at a repeatable moment in each gesture.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = new URL('/emote-portraits', process.argv[2] || 'http://127.0.0.1:4408');
assert.equal(url.hostname, '127.0.0.1');
const out = process.argv[3] || '/tmp/windknot-emotes';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 784 }, deviceScaleFactor: 1 });
  await page.route(url.href, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><meta charset="utf-8">
    <script type="importmap">{"imports":{"three":"./vendor/three.module.min.js"}}</script>
    <style>
      *{box-sizing:border-box}body{margin:0;padding:20px 28px;background:#102827;color:#ffeac0;
        font:600 16px system-ui,"Apple SD Gothic Neo",sans-serif}
      header{display:flex;align-items:center;justify-content:space-between;margin-bottom:18px}
      h1{font:700 27px "AppleMyungjo",serif;margin:0}small{font:600 13px ui-monospace,monospace;
        letter-spacing:.12em;color:#dec497}main{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
      section{text-align:center;overflow:hidden;border:1px solid #785e3e;border-radius:17px;
        background:radial-gradient(ellipse at 50% 42%,#71948b,#35544d 77%)}
      canvas{display:block;width:100%;height:264px}div{display:flex;align-items:center;
        justify-content:center;gap:12px;background:#1f3936;padding:9px}
      svg{width:39px;height:39px}b{color:#ffe1a1}span{color:#f8f5e8;font-size:14px}
    </style><header><h1>바람매듭　·　마음 전하기</h1><small>WINDKNOT　 /　 01 — 08</small></header><main></main>`,
  }));
  await page.goto(url.href);
  for (const appearance of ['boy', 'girl']) {
    const seen = await page.evaluate(async (appearance) => {
      const THREE = await import('three');
      const { createAvatar, poseAvatar, disposeAvatar } = await import('./src/art/novice.js');
      const { EMOTES } = await import('./src/emotes.js');
      const { portrait } = await import('./src/emote-icons.js');
      const main = document.querySelector('main');
      main.replaceChildren();
      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-0.91, 0.91, 0.95, -0.95, 0.05, 12);
      camera.position.set(0, 2.01, -5);
      camera.lookAt(0, 1.84, 0);
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setSize(508, 528);
      const sun = new THREE.DirectionalLight(0xffe3be, 2.1);
      sun.position.set(4, 5, -5);
      const rim = new THREE.DirectionalLight(0xffeabb, 1.55);
      rim.position.set(-3, 4, 2);
      scene.add(sun, rim, new THREE.HemisphereLight(0xfff3dc, 0xa9c1c9, 1.85));
      const rig = createAvatar(scene, { appearance });
      const state = { x: 0, y: 1, z: 0, mode: 'idle', yaw: 0, area: 'island' };
      const original = JSON.stringify(state);
      const faces = new Set();
      for (const { id, label, text } of EMOTES) {
        rig.emote = { kind: id, start: 0 };
        poseAvatar(rig, state, id === 'wow' ? 0.21 : 0.59);
        faces.add(rig.head.userData.eyes.geometry.uuid);
        for (const attribute of Object.values(rig.head.userData.eyes.geometry.attributes))
          if (!attribute.array.every(Number.isFinite)) throw new Error("Invalid geometry in " + id);
        renderer.render(scene, camera);
        const card = document.createElement('section');
        card.innerHTML = '<canvas width="508" height="528"></canvas><div>' +
          portrait(id, appearance === 'girl') + '<b>' + label + '</b><span>' + text + '</span></div>';
        card.querySelector('canvas').getContext('2d').drawImage(renderer.domElement, 0, 0);
        main.append(card);
        poseAvatar(rig, state, 3);
        if (rig.emote || rig.head.userData.eyes.geometry !== rig.head.userData.neutral ||
            JSON.stringify(state) !== original) throw new Error('Pose did not reset for ' + id);
      }
      disposeAvatar(rig);
      renderer.dispose();
      return faces.size;
    }, appearance);
    assert.equal(seen, 8);
    await page.screenshot({ path: join(out, 'faces-' + appearance + '.png') });
    console.log(appearance, seen);
  }
} finally {
  await browser.close();
}
