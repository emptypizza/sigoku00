// One clock drives the shrinking ring, the input window and the avatar's breath.
export const directions = ['up', 'left', 'right', 'down'];
const windowSeconds = 0.3;
const epsilon = 1e-8;

export function createMeditation(breathSeconds, { continuousFree = false } = {}) {
  const period = breathSeconds / directions.length;
  const state = {};
  let answered, hits, sounded, restoreGuide, feedbackTime, resumeTime;
  function reset(stage) {
    Object.assign(state, {
      stage,
      style: null,
      paused: false,
      beat: 0,
      untilBeat: period,
      phase: 0,
      breath: 0,
      cycles: 0,
      gesture: 0,
      retry: false,
      opacity: 1,
      feedback: '',
      feedbackBeat: 0,
    });
    answered = sounded = false;
    hits = restoreGuide = feedbackTime = resumeTime = 0;
  }
  reset(null);

  function choose(style) {
    if (
      state.paused ||
      !['choose', 'rest'].includes(state.stage) ||
      !['free', 'rhythm'].includes(style)
    )
      return [];
    reset(style === 'rhythm' ? 'lead' : 'free');
    state.style = style;
    return style === 'rhythm' ? ['meditation-pulse'] : [];
  }
  function feedback(ok) {
    state.feedback = ok ? 'hit' : 'miss';
    state.feedbackBeat = state.beat;
    feedbackTime = 0.38;
    answered = true;
    if (ok) {
      hits++;
      state.gesture = state.beat + 1;
    } else {
      restoreGuide = 2; // This cue and the next one are fully visible.
      state.opacity = 1;
    }
    return ok ? 'meditation-correct' : 'meditation-miss';
  }
  function press(direction) {
    if (state.paused || resumeTime > 0 || state.stage !== 'play' || answered) return [];
    // A late tap still belongs to the expired beat until the next target is closer.
    // It must not spend the player's first attempt on two different beats.
    if (state.untilBeat > period / 2) return [];
    return [
      feedback(
        directions[state.beat] === direction &&
          Math.abs(state.untilBeat) <= windowSeconds + epsilon,
      ),
    ];
  }
  function credit(events) {
    state.cycles++;
    events.push('breath');
    if (state.style === 'rhythm' && state.cycles % 3 !== 0) events.push('meditation-cadence');
    if (state.cycles % 3 === 0) {
      if (state.style !== 'free' || !continuousFree) {
        state.stage = 'rest';
        state.gesture = state.phase = state.breath = 0;
      }
      events.push('meditation-round');
    }
  }
  function nextBeat(events) {
    if (!answered) events.push(feedback(false));
    state.retry = state.beat === 3 && hits < 3;
    if (state.beat === 3) {
      if (hits >= 3) credit(events);
      hits = 0;
    }
    state.beat = (state.beat + 1) % 4;
    state.untilBeat += period;
    answered = sounded = false;
    restoreGuide = Math.max(0, restoreGuide - 1);
    state.opacity = restoreGuide ? 1 : [1, 0.7, 0.45][Math.min(2, state.cycles)];
  }
  function setPaused(value) {
    if (!state.stage || state.paused === value) return;
    state.paused = value;
    if (!value && ['lead', 'play', 'free'].includes(state.stage)) resumeTime = period;
  }
  function step(dt) {
    const events = [];
    if (
      state.paused ||
      !['lead', 'play', 'free'].includes(state.stage) ||
      !(dt > 0) ||
      !Number.isFinite(dt)
    )
      return events;
    if (resumeTime > 0) {
      const wait = Math.min(dt, resumeTime);
      resumeTime -= wait;
      dt -= wait;
      if (dt <= 0) return events;
    }
    if (feedbackTime > 0) {
      feedbackTime -= dt;
      if (feedbackTime <= 0) state.feedback = '';
    }
    if (state.stage === 'free') {
      let phase = state.phase + dt / breathSeconds;
      while (phase >= 1 - epsilon && state.stage === 'free') {
        phase = Math.max(0, phase - 1);
        credit(events);
      }
      if (state.stage === 'free') state.phase = phase;
    } else {
      state.untilBeat -= dt;
      if (state.stage === 'lead' && state.untilBeat <= windowSeconds + epsilon)
        state.stage = 'play';
      while (state.untilBeat < -windowSeconds - epsilon && state.stage === 'play') nextBeat(events);
      if (state.stage === 'play' && !sounded && state.untilBeat <= 0) {
        sounded = true;
        events.push('meditation-pulse');
      }
      if (state.stage !== 'rest') {
        state.phase = Math.max(0, Math.min(1, (state.beat + 1 - state.untilBeat / period) / 4));
      }
    }
    state.breath = (1 - Math.cos(state.phase * 2 * Math.PI)) / 2;
    return events;
  }
  return {
    state,
    period,
    choose,
    press,
    step,
    setPaused,
    get preview() {
      return resumeTime;
    },
    open: () => reset('choose'),
    close: () => reset(null),
  };
}
