import assert from 'node:assert/strict';
import test from 'node:test';
import { createPractice } from '../src/practice.js';

test('a full bow counts on returning upright, cancelled bows do not count', () => {
  const p = createPractice();
  assert.deepEqual(p.start('bow'), ['bow-start']);
  assert.deepEqual(p.act(), []);
  p.step(2);
  assert.ok(p.state.phase > 0.45 && p.state.phase < 0.5);
  p.stop();
  p.step(10);
  assert.equal(p.state.totals.bow, 0);
  p.start('bow');
  assert.deepEqual(p.step(4.21), ['bow-end']);
  assert.equal(p.view().counter, '1배');
  assert.deepEqual(p.step(3), []);
  assert.deepEqual(p.act(), ['bow-start']);
  assert.deepEqual(p.step(4.21), ['bow-end']);
  p.stop();
  p.start('bow');
  assert.equal(p.state.count, 2);
});

test('prayer counts one bead per input and marks every 108 beads', () => {
  const p = createPractice();
  p.start('pray');
  p.step(120);
  assert.equal(p.state.count, 0);
  for (let i = 1; i < 108; i++) assert.deepEqual(p.act(), ['bead']);
  assert.deepEqual(p.act(), ['bead', 'bead-round']);
  assert.equal(p.view().counter, '염주 108 / 108알 · 1바퀴');
  p.stop();
  p.start('pray');
  p.act();
  assert.equal(p.state.count, 109);
  assert.equal(p.view().counter, '염주 1 / 108알 · 1바퀴');
});

test('each chant follows an intentional start, a recorded lead and six response beats', () => {
  const p = createPractice();
  assert.deepEqual(p.start('chant'), []);
  p.step(15);
  assert.equal(p.state.count, 0);
  assert.deepEqual(p.act(), ['chant-start']);
  assert.equal(p.view().syllable, -1);
  assert.deepEqual(p.step(2.4), ['chant-response', 'chant-beat']);
  assert.equal(p.view().syllable, 0);
  const beats = [];
  for (let i = 0; i < 65; i++) beats.push(...p.step(0.05));
  assert.equal(beats.filter((e) => e === 'chant-beat').length, 5);
  assert.equal(beats.at(-1), 'chant-end');
  assert.equal(p.view().counter, '1구절');
  p.act();
  p.step(2.6);
  p.start('meditate');
  assert.equal(p.state.totals.chant, 1);
});

test('meditation follows inhale and exhale and counts three entire cycles', () => {
  const p = createPractice();
  assert.deepEqual(p.start('meditate'), ['meditate-start']);
  p.meditation.choose('free');
  p.step(1.5);
  assert.ok(Math.abs(p.state.breath - 0.5) < 1e-9);
  p.step(1.5);
  assert.equal(p.state.breath, 1);
  assert.equal(p.state.count, 0);
  assert.equal(p.view().caption, '숨이 나갑니다');
  assert.deepEqual(p.step(3), ['breath']);
  assert.deepEqual(p.step(12), ['breath', 'breath', 'meditation-round']);
  assert.equal(p.state.totals.meditate, 3);
  p.stop();
  p.step(60);
  assert.equal(p.state.totals.meditate, 3);
});
