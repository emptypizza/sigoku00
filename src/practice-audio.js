const chantUrl = new URL('../assets/practice/temple-chant.mp3', import.meta.url).href;
const leaderUrl = new URL('../assets/practice/chant-lead.wav', import.meta.url).href;
const moktakUrl = new URL('../assets/practice/moktak.mp3', import.meta.url).href;

export function createPracticeAudio() {
  let ctx,
    master,
    moktak,
    recording,
    fallback,
    muted = false,
    listening = false;
  let playRequest = 0,
    listenOffset = 0,
    listenStarted = 0;
  const buffers = new Map();
  const cues = new Map();

  function load(url) {
    if (!buffers.has(url)) {
      const pending = fetch(url)
        .then((response) => {
          if (!response.ok) throw new Error('Sound unavailable');
          return response.arrayBuffer();
        })
        .then((data) => ctx.decodeAudioData(data))
        .catch(() => {
          if (buffers.get(url) === pending) buffers.delete(url);
          return null;
        });
      buffers.set(url, pending);
    }
    return buffers.get(url);
  }
  function unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!ctx && Context) {
      ctx = new Context();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.65;
      master.connect(ctx.destination);
      load(moktakUrl).then((buffer) => {
        moktak = buffer;
      });
      load(leaderUrl);
    }
    if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
  }
  function endRecording() {
    playRequest++;
    if (recording) {
      if (listening)
        listenOffset = (listenOffset + ctx.currentTime - listenStarted) % recording.buffer.duration;
      recording.stop();
      recording = null;
    }
    if (fallback) fallback.pause();
    listening = false;
    // The full field recording uses substantially more decoded memory than the two cues.
    buffers.delete(chantUrl);
  }
  function playRecording(mode) {
    endRecording();
    unlock();
    const request = ++playRequest;
    const url = mode === 'leader' ? leaderUrl : chantUrl;
    listening = mode === 'listen';
    if (!ctx) {
      fallback ||= new Audio();
      fallback.src = url;
      fallback.loop = listening;
      fallback.volume = 0.5;
      fallback.muted = muted;
      fallback.play().catch(() => {
        if (playRequest === request) endRecording();
      });
      return;
    }
    const start = ctx.currentTime;
    load(url).then((buffer) => {
      if (request !== playRequest) return;
      if (!buffer) {
        endRecording();
        return;
      }
      const offset = listening ? listenOffset : ctx.currentTime - start;
      if (offset >= buffer.duration) return;
      const source = ctx.createBufferSource(),
        gain = ctx.createGain();
      source.buffer = buffer;
      source.loop = listening;
      gain.gain.value = listening ? 1.22 : 0.54;
      source.connect(gain);
      gain.connect(master);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      recording = source;
      listenStarted = ctx.currentTime;
      source.start(0, offset);
    });
  }
  function setMuted(value) {
    if (Boolean(value) === muted) return;
    muted = Boolean(value);
    if (muted) stopCues();
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.65, ctx.currentTime, 0.018);
    if (fallback) fallback.muted = muted;
  }
  function connectCue(source, gain) {
    source.connect(gain);
    gain.connect(master);
    cues.set(source, gain);
    source.onended = () => {
      cues.delete(source);
      source.disconnect();
      gain.disconnect();
    };
  }
  function stopCues() {
    for (const [source, gain] of cues) {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.004);
      source.stop(now + 0.02);
    }
    cues.clear();
  }
  function stop() {
    endRecording();
    stopCues();
  }
  function tone(hz, amplitude, length, delay = 0) {
    if (!ctx || muted) return;
    const start = ctx.currentTime + delay;
    const voice = ctx.createOscillator();
    const gain = ctx.createGain();
    voice.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(amplitude, start + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    connectCue(voice, gain);
    voice.start(start);
    voice.stop(start + length + 0.02);
  }
  function strike() {
    if (muted || !ctx) return;
    if (!moktak) {
      tone(580, 0.18, 0.12);
      tone(1210, 0.064, 0.075);
      return;
    }
    const sound = ctx.createBufferSource();
    const gain = ctx.createGain();
    sound.buffer = moktak;
    gain.gain.value = 0.58;
    connectCue(sound, gain);
    sound.start();
  }
  function bowl() {
    tone(384, 0.115, 1.15);
    tone(773, 0.038, 0.8);
    tone(1347, 0.012, 0.44);
  }
  function handle(events, mute) {
    if (mute !== undefined) setMuted(mute);
    if (!events?.length) return;
    for (const event of events) {
      if (event === 'stop') {
        stop();
        continue;
      }
      unlock();
      if (event === 'chant-start') playRecording('leader');
      if (event === 'chant-response' || event === 'chant-end') endRecording();
      if (event === 'chant-beat') strike();
      if (event === 'bead') {
        tone(1090, 0.082, 0.051);
        tone(770, 0.059, 0.064, 0.026);
      }
      if (event === 'meditation-pulse') tone(392, 0.085, 0.105);
      if (event === 'meditation-correct') {
        tone(587, 0.095, 0.15);
        tone(880, 0.046, 0.20, 0.055);
      }
      if (event === 'meditation-miss') tone(220, 0.072, 0.16);
      if (event === 'meditation-cadence' && !events.includes('meditation-round') && !events.includes('complete')) {
        tone(392, 0.075, 0.24);
        tone(494, 0.070, 0.25, 0.10);
        tone(587, 0.070, 0.35, 0.21);
      }
      if (['bead-round', 'bow-end', 'meditate-start'].includes(event)) bowl();
      if (event === 'meditation-round' && !events.includes('complete')) bowl();
    }
  }
  return {
    unlock,
    handle,
    setMuted,
    stop,
    get listening() {
      return listening;
    },
    toggleListening() {
      if (listening) endRecording();
      else playRecording('listen');
      return listening;
    },
  };
}
