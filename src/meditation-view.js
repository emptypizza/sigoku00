import { directions } from './meditation.js';

export function createMeditationView({ choose, strike, stand }) {
  const root = document.querySelector('#meditation');
  const find = (id) => root.querySelector('#med-' + id);
  const title = find('title'),
    instruction = find('instruction'),
    choices = find('choices');
  const rhythm = find('rhythm'),
    pad = find('pad'),
    orb = find('orb'),
    count = find('count');
  const message = find('message'),
    buttons = [...pad.querySelectorAll('button')];
  const leave = find('stand');
  let previousStage = null;
  const text = (node, value) => {
    if (node.textContent !== value) node.textContent = value;
  };
  rhythm.onclick = () => choose('rhythm');
  find('free').onclick = () => choose('free');
  leave.onclick = stand;
  for (const b of buttons) {
    b.onpointerdown = (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      strike(b.dataset.medDir);
    };
    b.onclick = (event) => {
      if (!event.detail) strike(b.dataset.medDir);
    };
  }
  function paint(session, summit, sheetOpen) {
    const s = session?.state;
    const stage = s?.stage || null;
    const changed = previousStage !== stage;
    previousStage = stage;
    root.hidden = !stage;
    document.body.classList.toggle('meditating', Boolean(stage));
    document.body.classList.toggle('med-finished', stage === 'rest');
    if (!stage) return;
    const selecting = stage === 'choose',
      resting = stage === 'rest';
    const guided = stage === 'lead' || stage === 'play';
    const previewing = session.preview > 0;
    choices.hidden = !(selecting || (resting && !summit));
    pad.hidden = !guided;
    orb.hidden = stage !== 'free';
    count.hidden = !guided && stage !== 'free';
    text(
      title,
      selecting
        ? '정좌 명상'
        : resting
          ? '세 호흡을 마쳤습니다'
          : guided
            ? '리듬 명상'
            : '자유 호흡',
    );
    let help = '박자를 따르거나, 편한 숨으로 머무르세요.';
    if (guided)
      help = s.retry ? '같은 호흡을 한 번 더 따라가세요.' : '원이 닿을 때 해당 방향을 누르세요.';
    if (stage === 'free') help = s.phase < 0.5 ? '천천히 들이쉬세요' : '가볍게 내쉬세요';
    if (resting)
      help = summit ? '지나온 길을 바라보세요.' : '더 머무르거나, 자리에서 일어날 수 있어요.';
    if (previewing) help = '한 박 쉬고 이어갑니다';
    if (s.paused) help = '잠시 멈췄습니다';
    text(instruction, help);
    text(count, stage === 'free' && !summit ? s.cycles + '호흡' : '호흡  ' + s.cycles + ' / 3');
    if (guided) {
      const remaining = previewing ? session.preview : s.untilBeat;
      pad.style.setProperty('--guide', String(s.opacity));
      pad.style.setProperty(
        '--ring',
        String(1 + Math.max(-0.16, Math.min(1, remaining / session.period)) * 0.9),
      );
      buttons.forEach((b) => {
        const i = directions.indexOf(b.dataset.medDir);
        b.classList.toggle('current', i === s.beat);
        b.classList.toggle('hit', i === s.feedbackBeat && s.feedback === 'hit');
        b.classList.toggle('miss', i === s.feedbackBeat && s.feedback === 'miss');
      });
    } else if (!orb.hidden)
      orb.firstElementChild.style.transform = 'scale(' + (0.42 + 0.58 * s.breath) + ')';
    const names = ['위', '왼쪽', '오른쪽', '아래'];
    if (guided) text(message, names[s.beat] + ' 박자 · ' + s.cycles + '호흡');
    else text(message, resting ? '세 호흡을 마쳤습니다.' : '');
    if (changed && !sheetOpen) {
      if (!choices.hidden) rhythm.focus({ preventScroll: true });
      else if (resting) leave.focus({ preventScroll: true });
    }
  }
  return { paint };
}
