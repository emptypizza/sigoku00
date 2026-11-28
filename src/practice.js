// Timings follow the figure and the audible wood-block pulse, in seconds.
export const PRACTICES = Object.freeze({
  bow: { title: '절하기', description: '두 손을 모으고 부처님께 한 배 올립니다.' },
  pray: { title: '기도하기', description: '마음에 한 사람을 떠올리고 염주를 한 알씩 넘깁니다.' },
  chant: { title: '염불 외기', description: '법당의 염불을 들은 뒤 여섯 글자를 따라 외웁니다.' },
  meditate: {
    title: '정좌하기',
    description: '등을 곧게 세우고 한 번의 들숨과 날숨을 지켜봅니다.',
  },
});

const bowTime = 4.2;
const beadTime = 0.48;
const leaderTime = 2.4;
const beatTime = 0.52;
const chantTime = leaderTime + beatTime * 6;
const breathTime = 6;
const phrase = Array.from('나무아미타불');

// Shared by the timed response and the novice's mallet arm.
export const chantBeatAt = (phase) => (phase * chantTime - leaderTime) / beatTime;

export function createPractice() {
  const state = {
    kind: null,
    phase: 0,
    breath: 0,
    count: 0,
    busy: false,
    totals: { bow: 0, pray: 0, chant: 0, meditate: 0 },
  };
  let elapsed = 0;
  function count() {
    state.totals[state.kind] += 1;
    state.count = state.totals[state.kind];
  }
  function stop() {
    const events = state.kind ? ['stop'] : [];
    Object.assign(state, { kind: null, phase: 0, breath: 0, busy: false, count: 0 });
    elapsed = 0;
    return events;
  }
  function act() {
    if (!state.kind || state.kind === 'meditate' || (state.busy && state.kind !== 'pray'))
      return [];
    elapsed = 0;
    state.phase = 0;
    state.busy = true;
    if (state.kind === 'pray') {
      count();
      return state.count % 108 === 0 ? ['bead', 'bead-round'] : ['bead'];
    }
    return [state.kind + '-start'];
  }
  function start(kind) {
    if (!Object.hasOwn(PRACTICES, kind)) return [];
    const events = stop();
    state.kind = kind;
    state.count = state.totals[kind];
    if (kind === 'bow') events.push(...act());
    if (kind === 'meditate') events.push('meditate-start');
    return events;
  }
  function step(dt) {
    if (!state.kind || !Number.isFinite(dt) || dt <= 0) return [];
    const previous = elapsed;
    elapsed += dt;
    const events = [];
    if (state.kind === 'meditate') {
      const cycles = Math.floor(elapsed / breathTime);
      if (cycles) {
        const previousRounds = Math.floor(state.count / 3);
        state.totals.meditate += cycles;
        state.count = state.totals.meditate;
        elapsed %= breathTime;
        events.push('breath');
        if (Math.floor(state.count / 3) > previousRounds) events.push('meditation-round');
      }
      state.phase = elapsed / breathTime;
      state.breath = (1 - Math.cos(state.phase * Math.PI * 2)) / 2;
      return events;
    }
    if (!state.busy) return [];
    const length = state.kind === 'bow' ? bowTime : state.kind === 'pray' ? beadTime : chantTime;
    state.phase = Math.min(1, elapsed / length);
    if (state.kind === 'chant') {
      if (previous < leaderTime && elapsed >= leaderTime) events.push('chant-response');
      const previousBeat = Math.floor((previous - leaderTime) / beatTime);
      const beat = Math.floor((elapsed - leaderTime) / beatTime);
      if (beat >= 0 && beat < 6 && beat !== previousBeat) events.push('chant-beat');
    }
    if (state.phase < 1) return events;
    state.busy = false;
    if (state.kind !== 'pray') {
      count();
      events.push(state.kind + '-end');
    }
    return events;
  }
  function view() {
    const { kind, phase, count: n, busy } = state;
    if (!kind) return { caption: '', instruction: '', action: null, counter: '', progress: 0 };
    const syllable =
      kind === 'chant' && busy && elapsed >= leaderTime
        ? Math.min(5, Math.max(0, Math.floor(chantBeatAt(phase))))
        : -1;
    let caption,
      instruction,
      action = null,
      counter,
      progress = phase;
    if (kind === 'bow') {
      caption = !busy
        ? '한 배를 올렸습니다'
        : phase < 0.14
          ? '합장합니다'
          : phase < 0.33
            ? '무릎을 꿇습니다'
            : phase < 0.69
              ? '이마와 두 손을 낮춥니다'
              : phase < 0.88
                ? '상체를 일으킵니다'
                : '두 손을 모아 섭니다';
      instruction = busy
        ? '숨을 내쉬며 몸을 낮추고 천천히 일어섭니다.'
        : '다음 절을 올리거나 자리에서 나올 수 있습니다.';
      if (!busy) action = '한 배 더 올리기';
      counter = n + '배';
    } else if (kind === 'pray') {
      const bead = n ? ((n - 1) % 108) + 1 : 0;
      caption = !n
        ? '마음에 한 사람을 떠올립니다'
        : bead === 108
          ? '염주 한 바퀴를 돌았습니다'
          : '그 사람의 평안을 빕니다';
      instruction = '두 손 사이의 염주를 한 알씩 넘겨 보세요.';
      counter =
        '염주 ' + bead + ' / 108알' + (n >= 108 ? ' · ' + Math.floor(n / 108) + '바퀴' : '');
      progress = bead / 108;
      action = '염주 한 알 넘기기';
    } else if (kind === 'chant') {
      const responding = syllable >= 0;
      caption = !busy
        ? n
          ? '한 구절을 마쳤습니다'
          : '나무아미타불'
        : responding
          ? '목탁에 맞춰 외웁니다'
          : '법당의 염불을 듣습니다';
      instruction = responding
        ? '지금은 ‘' + phrase[syllable] + '’입니다. 마음속으로 외워도 좋습니다.'
        : '법당 소리가 잦아들면 목탁에 맞춰 ‘나무아미타불’을 외웁니다.';
      counter = n + '구절';
      if (!busy) action = n ? '한 구절 더 외기' : '한 구절 외기';
    } else {
      caption = phase < 0.5 ? '숨이 들어옵니다' : '숨이 나갑니다';
      instruction = '두 손을 포개고 곧게 앉아, 편한 숨으로 원을 따라갑니다.';
      counter = n + '호흡' + (n >= 3 ? ' · 세 호흡 ' + Math.floor(n / 3) + '회' : '');
      progress = state.breath;
    }
    return { caption, instruction, action, counter, progress, syllable };
  }
  return { state, start, act, step, stop, view };
}
