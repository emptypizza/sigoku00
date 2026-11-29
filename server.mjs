import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { HALL_CUSHIONS, COURTYARD_SPAWN } from './src/art/hall-layout.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const visitors = new Map();
const solo = process.argv.includes('--solo');
const port = Number(process.env.PORT || (solo ? 4181 : 4180));
const practices = new Set(['bow', 'pray', 'chant', 'meditate']);
const allowedModes = new Set(['idle', 'walk', 'sprint', 'jump', 'fall', 'hang', 'climb', 'sit']);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.glb': 'model/gltf-binary',
};
const list = () =>
  Array.from(visitors.values(), (v) => ({ id: v.id, appearance: v.appearance, ...v.state }));
function broadcast() {
  const data = 'data: ' + JSON.stringify(list()) + '\n\n';
  for (const v of visitors.values()) v.stream?.write(data);
}
function remove(v) {
  if (!visitors.delete(v.id)) return;
  v.stream?.end();
  broadcast();
}
function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
async function readBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 3500) throw new Error('body');
  }
  return JSON.parse(body || '{}');
}
async function api(req, res, url, route) {
  if (route === 'events' && req.method === 'GET') {
    const v = visitors.get(url.searchParams.get('id'));
    if (!v || url.searchParams.get('key') !== v.token) return json(res, 403, {});
    v.stream?.end();
    v.stream = res;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.on('close', () => {
      if (v.stream === res) remove(v);
    });
    broadcast();
    return;
  }
  if (
    req.method !== 'POST' ||
    (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)
  )
    return json(res, 403, {});
  const body = await readBody(req);
  if (route === 'join') {
    const v = {
      id: randomUUID(),
      token: randomUUID(),
      appearance: body.appearance === 'girl' ? 'girl' : 'boy',
      seen: Date.now(),
      seat: null,
      mat: null,
      state: {
        area: 'courtyard',
        mat: null,
        ...COURTYARD_SPAWN,
        yaw: Math.PI,
        mode: 'idle',
        phase: 0,
        breath: 0,
        cycles: 0,
        stage: 0,
        seat: null,
        surfaceId: 'courtyard',
      },
    };
    visitors.set(v.id, v);
    json(res, 201, { id: v.id, token: v.token });
    broadcast();
    return;
  }
  const v = visitors.get(body.id);
  if (!v || v.token !== body.token) return json(res, 403, {});
  v.seen = Date.now();
  if (route === 'leave') {
    remove(v);
    return json(res, 200, {});
  }
  if (route === 'seat') {
    if (!body.claim) v.seat = null;
    else if (v.seat === null) {
      const used = new Set([...visitors.values()].map((peer) => peer.seat));
      const preferred = body.preferred === 1 ? 1 : 0;
      v.seat = [preferred, 1 - preferred].find((index) => !used.has(index)) ?? null;
    }
    return json(res, 200, { seat: v.seat });
  }
  if (route === 'mat') {
    if (!body.claim) v.mat = null;
    else if (v.mat === null && Array.isArray(body.order)) {
      const used = new Set([...visitors.values()].map((peer) => peer.mat));
      v.mat =
        body.order.find(
          (i) => Number.isInteger(i) && i >= 0 && i < HALL_CUSHIONS.length && !used.has(i),
        ) ?? null;
    }
    return json(res, 200, { mat: v.mat });
  }
  if (route === 'move') {
    const s = body.state;
    if (s && typeof s === 'object' && s.area === undefined) s.area = 'island';
    if (
      !s ||
      !['island', 'courtyard', 'hall'].includes(s.area) ||
      !(allowedModes.has(s.mode) || (s.area === 'hall' && practices.has(s.mode))) ||
      (s.mode === 'sit' && s.area !== 'island') ||
      !['x', 'y', 'z', 'yaw', 'phase', 'breath', 'cycles', 'stage'].every(
        (k) => Number.isFinite(s[k]) && Math.abs(s[k]) < 10000,
      ) ||
      typeof s.surfaceId !== 'string' ||
      s.surfaceId.length > 30
    )
      return json(res, 400, {});
    // An in-flight sitting sample may arrive just after an explicit release.
    if (s.mode === 'sit' && (v.seat === null || s.seat !== v.seat)) return json(res, 200, {});
    if (practices.has(s.mode) && (v.mat === null || s.mat !== v.mat)) return json(res, 200, {});
    const seatedMeditation = s.mode === 'meditate' || s.mode === 'sit';
    const gesture = s.gesture === undefined ? 0 : s.gesture;
    if (seatedMeditation && (!Number.isInteger(gesture) || gesture < 0 || gesture > 4))
      return json(res, 400, {});
    v.state = {
      area: s.area,
      mat: s.area === 'hall' && s.mat === v.mat ? v.mat : null,
      x: s.x,
      y: s.y,
      z: s.z,
      yaw: s.yaw,
      mode: s.mode,
      phase: s.phase,
      breath: s.breath,
      cycles: s.cycles,
      stage: s.stage,
      surfaceId: s.surfaceId,
      seat: s.mode === 'sit' ? v.seat : null,
      ...(seatedMeditation ? { gesture } : {}),
    };
    json(res, 200, {});
    broadcast();
    return;
  }
  json(res, 404, {});
}
const heartbeat = setInterval(() => {
  for (const v of visitors.values()) {
    if (!v.stream && Date.now() - v.seen > 15000) remove(v);
    else v.stream?.write(': breeze\n\n');
  }
}, 10000);
heartbeat.unref();
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let route = decodeURIComponent(url.pathname).replace(/^\/sigoku00(?=\/)/, '');
    if (!solo && route.startsWith('/api/')) return await api(req, res, url, route.slice(5));
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, {});
    if (route === '/') route = '/index.html';
    if (
      !/^\/(index\.html|style\.css|(?:assets|src|vendor)\/[\w./-]+)$/.test(route) ||
      route.split('/').includes('..')
    )
      return json(res, 404, {});
    let file = await readFile(path.join(root, route));
    if (route === '/index.html' && !solo)
      file = file
        .toString()
        .replace('name="island-mode" content="solo"', 'name="island-mode" content="shared"');
    res.writeHead(200, {
      'Content-Type': mime[path.extname(route)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(req.method === 'HEAD' ? undefined : file);
  } catch (e) {
    if (!res.headersSent) json(res, e.code === 'ENOENT' ? 404 : 400, {});
    else res.end();
  }
});
server.listen(port, process.env.HOST || '127.0.0.1', () =>
  console.log(
    (solo ? '혼자 걷기' : '공유 수련') +
      ' http://' +
      (process.env.HOST || '127.0.0.1') +
      ':' +
      server.address().port +
      '/',
  ),
);
