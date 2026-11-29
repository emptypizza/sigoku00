import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';

async function* peerUpdates(stream) {
  let pending = '';
  for await (const text of stream.pipeThrough(new TextDecoderStream())) {
    pending += text;
    let end;
    while ((end = pending.indexOf('\n\n')) !== -1) {
      const message = pending.slice(0, end);
      pending = pending.slice(end + 2);
      if (message.startsWith('data: ')) yield JSON.parse(message.slice(6));
    }
  }
}

test('only a seated visitor’s hand gesture is shared while meditating', { timeout: 12000 }, async t => {
  const server = spawn(process.execPath, ['server.mjs'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1' },
  });
  const eventsAbort = new AbortController();
  t.after(async () => {
    eventsAbort.abort();
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  });
  const [line] = await once(server.stdout, 'data');
  const base = String(line).match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  const post = (route, data) => fetch(base + 'api/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const actor = await (await post('join', { appearance: 'boy' })).json();
  const observer = await (await post('join', { appearance: 'girl' })).json();
  const params = new URLSearchParams({ id: observer.id, key: observer.token });
  const stream = await fetch(base + 'api/events?' + params, { signal: eventsAbort.signal });
  const updates = peerUpdates(stream.body);
  const readActor = async () => (await updates.next()).value.find(peer => peer.id === actor.id);
  const state = {
    x: 1, y: 2, z: 3, yaw: 0, phase: 0.4, breath: 0.9, cycles: 2, stage: 0,
    area: 'hall', mode: 'meditate', mat: 1, surfaceId: 'hall',
    meditationStage: 'play', score: 8,
  };
  const move = (patch = {}) => post('move', { ...actor, state: { ...state, ...patch } });
  assert.ok(await readActor());
  await post('mat', { ...actor, claim: true, order: [1] });
  for (const gesture of [1, 2, 3, 4, 0]) {
    assert.equal((await move({ gesture })).status, 200);
    const peer = await readActor();
    assert.equal(peer.gesture, gesture);
    assert.equal(peer.phase, state.phase);
    assert.equal(peer.breath, state.breath);
    assert.equal(peer.cycles, state.cycles);
    assert.equal(peer.meditationStage, undefined);
    assert.equal(peer.score, undefined);
  }
  for (const invalid of [-1, 5, 1.2, '1', null]) {
    assert.equal((await move({ gesture: invalid })).status, 400);
  }
  assert.equal((await move()).status, 200);
  assert.equal((await readActor()).gesture, 0, 'older seated clients rest their hands in their lap');

  await post('mat', { ...actor, claim: false });
  await post('seat', { ...actor, claim: true, preferred: 0 });
  assert.equal((await move({ area: 'island', mode: 'sit', mat: null, seat: 0, gesture: 3 })).status, 200);
  assert.equal((await readActor()).gesture, 3);
  await post('seat', { ...actor, claim: false });
  assert.equal((await move({ area: 'island', mode: 'idle', mat: null, gesture: 3 })).status, 200);
  assert.ok(!Object.hasOwn(await readActor(), 'gesture'));
});
