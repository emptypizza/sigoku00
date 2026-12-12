import { MERIT_MIN, MERIT_MAX, MERIT_START, formatMerit, isMerit, meritChange } from './merit.js?v=1.5.1';

export function createMeritView(root, announce) {
  const meter = root.querySelector('meter');
  const number = root.querySelector('#merit-value');
  const deltaText = root.querySelector('#merit-delta');
  let clearChange;
  meter.min = MERIT_MIN;
  meter.max = MERIT_MAX;

  function paint(value, reason, appliedDelta) {
    if (!isMerit(value)) return;
    // Another tab may have changed the saved balance since this tab's last update.
    const delta = Number.isInteger(appliedDelta) ? appliedDelta : value - meter.value;
    const band = value < 0 ? 'evil' : value > 0 ? 'good' : 'neutral';
    const label = value < 0 ? '악' : value > 0 ? '선' : '중립';
    const signed = formatMerit(value);
    meter.value = value;
    meter.setAttribute('aria-valuetext', label + ' ' + signed + '점');
    number.textContent = signed;
    const journalValue = root.ownerDocument.getElementById('journal-merit-value');
    if (journalValue) journalValue.textContent = signed;
    root.dataset.band = band;
    const position = (100 * (value - MERIT_MIN)) / (MERIT_MAX - MERIT_MIN);
    root.style.setProperty('--level', position + '%');
    clearTimeout(clearChange);
    delete root.dataset.change;
    deltaText.textContent = '';
    if (!reason) return;
    if (delta) {
      deltaText.textContent = formatMerit(delta);
      root.dataset.change = delta > 0 ? 'gain' : 'loss';
      clearChange = setTimeout(() => {
        delete root.dataset.change;
        deltaText.textContent = '';
      }, 1700);
    }
    if (reason === 'strike') {
      announce(delta ? '폭력으로 공덕이 내려갔습니다.' : '악의 한계에 닿았습니다. 명상으로 공덕을 쌓아 보세요.', 'merit-down');
    } else if (reason === 'patience') {
      announce(delta ? '인내로 공덕이 올라갑니다' : '선의 한계에 닿았습니다.', 'merit-up');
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
