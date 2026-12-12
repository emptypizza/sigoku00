import { MERIT_LOW, MERIT_MAX, MERIT_START, isMerit, meritChange } from './merit.js?v=1.2.0';

export function createMeritView(root, announce) {
  const meter = root.querySelector('meter');
  const number = root.querySelector('#merit-value');
  const state = root.querySelector('#merit-state');
  const deltaText = root.querySelector('#merit-delta');
  let clearChange;
  meter.max = MERIT_MAX;

  function paint(value, reason, appliedDelta) {
    if (!isMerit(value)) return;
    // Another tab may have changed the saved balance since this tab's last update.
    const delta = Number.isInteger(appliedDelta) ? appliedDelta : value - meter.value;
    const band = value <= MERIT_LOW ? 'low' : value === MERIT_MAX ? 'full' : 'normal';
    meter.value = value;
    meter.setAttribute('aria-valuetext', MERIT_MAX + '점 중 ' + value + '점');
    number.textContent = value;
    const journalValue = root.ownerDocument.getElementById('journal-merit-value');
    if (journalValue) journalValue.textContent = value;
    state.textContent = band === 'low' ? '낮음' : band === 'full' ? '충만' : '';
    root.dataset.band = band;
    root.toggleAttribute('data-empty', value === 0);
    root.style.setProperty('--level', (100 * value) / MERIT_MAX + '%');
    clearTimeout(clearChange);
    delete root.dataset.change;
    deltaText.textContent = '';
    if (!reason) return;
    if (delta) {
      deltaText.textContent = (delta > 0 ? '+' : '−') + Math.abs(delta);
      root.dataset.change = delta > 0 ? 'gain' : 'loss';
      clearChange = setTimeout(() => {
        delete root.dataset.change;
        deltaText.textContent = '';
      }, 1700);
    }
    if (reason === 'strike') {
      announce(delta ? '폭력으로 공덕이 내려갔습니다.' : '공덕이 바닥났습니다. 명상으로 회복해 보세요.', 'merit-down');
    } else if (reason === 'patience') {
      announce(delta ? '인내로 공덕이 올라갑니다' : '인내로 공덕이 가득 찼습니다.', 'merit-up');
    }
  }

  paint(MERIT_START);
  return {
    get value() { return meter.value; },
    welcome(value) {
      paint(isMerit(value) ? value : MERIT_START);
    },
    confirmed({ value, reason, delta }) {
      if (['strike', 'patience', 'breath'].includes(reason)) paint(value, reason, delta);
    },
    local(reason) {
      paint(meritChange(meter.value, reason).value, reason);
    },
  };
}
