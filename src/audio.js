// These sounds are synthesized on the device. The surf loops through filtered noise.
export function createAudio() {
  let ctx,
    master,
    buffer,
    wind,
    swell,
    nextStep = 0,
    lastBreathHalf = -1;
  let muted = false;
  try {
    muted = localStorage.getItem('windknot-muted') === 'true';
  } catch {}
  function start() {
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      ctx = new Audio();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.33;
      master.connect(ctx.destination);
      buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const noise = buffer.getChannelData(0);
      for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
      const surf = ctx.createBufferSource();
      surf.buffer = buffer;
      surf.loop = true;
      wind = ctx.createBiquadFilter();
      wind.type = 'lowpass';
      wind.frequency.value = 730;
      swell = ctx.createGain();
      swell.gain.value = 0.2;
      surf.connect(wind);
      wind.connect(swell);
      swell.connect(master);
      surf.start();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
  function sound(kind, hz, amplitude, length, noise = false) {
    if (!ctx || muted) return;
    const t = ctx.currentTime,
      gain = ctx.createGain(),
      filter = ctx.createBiquadFilter();
    const src = noise ? ctx.createBufferSource() : ctx.createOscillator();
    if (noise) src.buffer = buffer;
    else {
      src.type = kind;
      src.frequency.setValueAtTime(hz, t);
      src.frequency.exponentialRampToValueAtTime(hz * 0.7, t + length);
    }
    filter.type = kind === 'cloth' ? 'bandpass' : 'lowpass';
    filter.frequency.value = kind === 'cloth' ? hz : hz * 2;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(amplitude, t + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
    src.stop(t + length + 0.01);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }
  function update(state, events, now) {
    if (!ctx || ctx.state !== 'running' || muted) return;
    swell.gain.setTargetAtTime(
      (state.area === 'hall' ? 0.012 : 0.14 + 0.055 * Math.sin(now * 0.52)) +
        (state.mode === 'sit' ? 0.08 : 0),
      ctx.currentTime,
      0.5,
    );
    if (
      ((state.mode === 'walk' || state.mode === 'sprint') && now >= nextStep) ||
      events.includes('land')
    ) {
      const hz = { wood: 200, stone: 520, earth: 280 }[state.material] || 300;
      sound(
        'triangle',
        hz * (0.85 + 0.3 * Math.random()),
        state.material === 'wood' ? 0.25 : 0.32,
        0.12,
        state.material !== 'wood',
      );
      nextStep = now + (state.mode === 'sprint' ? 0.28 : 0.45);
    }
    if (events.includes('respawn')) sound('sine', 920, 0.38, 0.48, true);
    if (events.includes('hang') || events.includes('climb'))
      sound('triangle', 560, 0.24, 0.19, true);
    if (state.mode === 'sit' && (!state.meditationStage || state.meditationStage === 'free')) {
      wind.frequency.setTargetAtTime(850 + 180 * state.breath, ctx.currentTime, 0.45);
      const half = state.phase < 0.5 ? 0 : 1;
      if (half !== lastBreathHalf) sound('cloth', 1600, 0.085, 0.48, true);
      lastBreathHalf = half;
    } else {
      lastBreathHalf = -1;
      wind.frequency.setTargetAtTime(730, ctx.currentTime, 0.45);
    }
    if (events.includes('complete')) sound('sine', 660, 0.13, 1.45);
  }
  function punchSwing() {
    start();
    if (!ctx || muted) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.9;
    filter.frequency.setValueAtTime(1080, t);
    filter.frequency.exponentialRampToValueAtTime(300, t + 0.15);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.24, t + 0.028);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
    src.stop(t + 0.17);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    sound('sine', 160, 0.12, 0.11, false);
  }
  function punchHit() {
    start();
    if (!ctx || muted) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    sound('triangle', 220, 0.38, 0.16, false);
    sound('cloth', 1350, 0.28, 0.1, true);
  }
  return {
    start,
    update,
    timeCue(over) {
      if (!ctx || muted || ctx.state !== 'running') return;
      sound('sine', over ? 262 : 494, 0.14, over ? 1.6 : 0.6);
      if (over) sound('sine', 392, 0.08, 1.1);
    },
    punchSwing,
    punchHit,
    get muted() {
      return muted;
    },
    toggle() {
      start();
      muted = !muted;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.33, ctx.currentTime, 0.035);
      try {
        localStorage.setItem('windknot-muted', String(muted));
      } catch {}
    },
  };
}
