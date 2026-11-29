import test from 'node:test';
import assert from 'node:assert/strict';
import { createMeditation, directions } from '../src/meditation.js';

function seated(seconds = 6, options) {
  const m = createMeditation(seconds, options);
  m.open();
  return m;
}

function playBreath(m, answers = directions) {
  const events = [];
  for (const direction of answers) {
    events.push(...m.step(m.state.untilBeat));
    if (direction) events.push(...m.press(direction));
    events.push(...m.step(0.301));
  }
  return events;
}

test('the cushion waits for a choice and gives a full first-beat lead-in', () => {
  const m = seated();
  assert.deepEqual(m.step(120), []);
  assert.equal(m.state.stage, 'choose');
  assert.equal(m.state.cycles, 0);
  assert.deepEqual(m.press('up'), []);
  m.choose('rhythm');
  m.step(1.19);
  assert.deepEqual(m.press('up'), []);
  assert.equal(m.state.stage, 'lead');
  m.step(0.01);
  assert.deepEqual(m.press('up'), ['meditation-correct']);
  assert.deepEqual(m.press('left'), []);
  m.step(0.601);
  m.step(m.state.untilBeat + 0.3);
  assert.deepEqual(m.press('left'), ['meditation-correct']);
  m.close();
  assert.equal(m.state.gesture, 0);
  assert.equal(m.state.stage, null);
});

test('one wrong or early answer uses the cue, and an unanswered cue expires', () => {
  const m = seated();
  m.choose('rhythm');
  m.step(m.period);
  assert.deepEqual(m.press('right'), ['meditation-miss']);
  assert.deepEqual(m.press('up'), []);
  m.step(0.301);
  assert.deepEqual(m.press('left'), []);
  m.step(m.state.untilBeat - 0.55);
  assert.deepEqual(m.press('left'), ['meditation-miss']);
  m.step(m.state.untilBeat + 0.301);
  assert.deepEqual(m.step(m.period), ['meditation-miss']);
  assert.equal(m.state.feedbackBeat, 2);
  assert.equal(m.state.beat, 3);
});

test('a late tap after an omitted beat cannot also consume the next beat', () => {
  const m = seated();
  m.choose('rhythm');
  assert.ok(m.step(m.period + 0.301).includes('meditation-miss'));
  assert.equal(m.state.feedbackBeat, 0);
  assert.deepEqual(m.press('up'), []);
  m.step(m.state.untilBeat);
  assert.deepEqual(m.press('left'), ['meditation-correct']);
});

for (const seconds of [6, 5.6]) {
  test('credited breaths persist across retries and finish once at ' + seconds + ' seconds', () => {
    const m = seated(seconds);
    m.choose('rhythm');
    assert.equal(m.period, seconds / 4);
    assert.ok(playBreath(m).includes('meditation-cadence'));
    assert.equal(m.state.cycles, 1);
    assert.equal(m.state.opacity, 0.7);
    assert.ok(!playBreath(m, [null, null, 'right', 'down']).includes('breath'));
    assert.equal(m.state.retry, true);
    assert.equal(m.state.cycles, 1);
    assert.ok(playBreath(m, ['up', 'left', null, 'down']).includes('breath'));
    assert.equal(m.state.cycles, 2);
    assert.equal(m.state.opacity, 0.45);
    m.step(m.state.untilBeat);
    assert.deepEqual(m.press('left'), ['meditation-miss']);
    assert.equal(m.state.opacity, 1);
    m.step(0.301);
    assert.equal(m.state.opacity, 1);
    const finish = playBreath(m, directions.slice(1));
    assert.ok(finish.includes('meditation-round'));
    assert.ok(!finish.includes('meditation-cadence'));
    assert.equal(m.state.stage, 'rest');
    assert.equal(m.state.gesture, 0);
    assert.equal(m.state.cycles, 3);
    assert.deepEqual(m.step(60), []);
    m.choose('rhythm');
    assert.equal(m.state.stage, 'lead');
    assert.equal(m.state.cycles, 0);
    assert.equal(m.state.opacity, 1);
  });
}

test('pause freezes cue time and feedback, then previews a beat before accepting input', () => {
  const m = seated();
  m.choose('rhythm');
  m.step(m.period - 0.1);
  const remaining = m.state.untilBeat;
  m.setPaused(true);
  m.step(80);
  assert.deepEqual(m.press('up'), []);
  assert.equal(m.state.untilBeat, remaining);
  m.setPaused(false);
  m.step(m.period / 2);
  m.setPaused(false);
  assert.deepEqual(m.press('up'), []);
  assert.equal(m.preview, m.period / 2);
  m.step(m.period / 2);
  assert.equal(m.state.untilBeat, remaining);
  assert.deepEqual(m.press('up'), ['meditation-correct']);
});

test('free breathing runs without input, pauses, and continues only in the hall', () => {
  for (const continuousFree of [true, false]) {
    const m = seated(6, { continuousFree });
    m.choose('free');
    m.step(3);
    assert.equal(m.state.breath, 1);
    m.setPaused(true);
    assert.deepEqual(m.step(60), []);
    m.setPaused(false);
    assert.deepEqual(m.step(m.period), []);
    assert.equal(m.state.phase, 0.5);
    const events = m.step(21);
    assert.equal(events.filter((e) => e === 'meditation-round').length, 1);
    assert.equal(m.state.cycles, continuousFree ? 4 : 3);
    assert.equal(m.state.stage, continuousFree ? 'free' : 'rest');
  }
});
