import { publicLinks, GGHF_PROFILE, WINDKNOT } from './links.js?v=1.7.1';
import { icon } from '../src/icons.js?v=1.7.1';

// Use a fixed service and a canonical share link, even with ?room or ?ws overrides.
const endpoint = 'https://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/support';
const shareURL = 'https://emptypizza.github.io/sigoku00/support/';
const storageKey = 'sigoku00.tea.v1';
let fallback;

function readReceipt(day) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.day === day && /^[a-f\d-]{36}$/.test(saved.id)) return saved;
  } catch {}
  return fallback?.day === day ? fallback : null;
}

function saveReceipt(receipt) {
  fallback = receipt;
  try { localStorage.setItem(storageKey, JSON.stringify(receipt)); } catch {}
}

function dailyReceipt(day) {
  function claim() {
    const saved = readReceipt(day);
    if (saved) return saved;
    const fresh = { day, id: crypto.randomUUID(), sent: false };
    saveReceipt(fresh);
    return fresh;
  }
  return navigator.locks ? navigator.locks.request(storageKey, claim) : claim();
}

async function request(path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetch(endpoint + path, {
      method: body ? 'POST' : 'GET', body, signal: controller.signal,
      referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store', redirect: 'error',
    });
    if (!response.ok) throw new Error(String(response.status));
    const result = await response.json();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(result.day) ||
        (result.total !== null && (!Number.isSafeInteger(result.total) || result.total < 0)))
      throw new Error('support-response');
    return result;
  } finally {
    clearTimeout(timer);
  }
}

function externalLink(url, label) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.referrerPolicy = 'no-referrer';
  a.setAttribute('aria-label', label + ' (새 탭)');
  return a;
}

// Render only titles from the shared catalogue. No third-party frames, logos,
// tracking requests or payment data are needed in the game.
function projectLink({ project, name, url }) {
  const marks = { [WINDKNOT]: 'tea', nomadgirls: 'dunes', cakedebate: 'cake', 'airport-girl-momo': 'flight' };
  const status = project === 'airport-girl-momo' ? '개발 중단' : '';
  const a = externalLink(url, name + (status ? ' · ' + status : '') + ' · GGHF itch.io 후원');
  a.dataset.project = project;
  a.innerHTML = '<span class="tea-stamp">' + icon(marks[project]) + '</span><strong></strong>' +
    (status ? '<small>개발 중단</small>' : '') + icon('external');
  a.querySelector('strong').textContent = name;
  return a;
}

function template(dialog) {
  return `
    ${dialog ? '<button type="button" class="tea-close" aria-label="응원창 닫기" autofocus>' + icon('close') + '</button>' : ''}
    <div class="tea-scroll">
      <div class="tea-art" aria-hidden="true">
        <svg viewBox="0 0 600 210" fill="none">
          <g class="tea-steam" stroke="#fff3c6" stroke-linecap="round">
            <path d="M394 127C368 106 418 97 393 73" />
            <path d="M420 119C390 91 456 79 419 44" />
            <path d="M442 123C424 105 463 96 454 75" />
          </g>
          <g class="tea-glints" fill="#fff5b9">
            <path d="m357 88 3 8 7 2-7 2-3 8-3-8-7-2 7-2zM485 69l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
          </g>
        </svg>
      </div>
      <div class="tea-copy">
        <div class="tea-caption"><i></i><span>바람매듭</span><i></i></div>
        <h${dialog ? 2 : 1} id="tea-title" tabindex="-1">개발자에게 차 한 잔</h${dialog ? 2 : 1}>
        <p class="tea-note">청운사에 들러 주셔서 고맙습니다.<br>보내 주신 응원은 다음 산책길을 만드는 힘이 돼요.</p>
        <div class="tea-clock" hidden><span>접속 중에는 HP 시간이 흘러요</span><b></b></div>
        <div class="tea-home">
          <div class="tea-actions">
            <button type="button" id="tea-send" disabled>
              ${icon('tea')}<strong>찻잔을 준비하고 있어요</strong>
            </button>
            <p class="tea-feedback" role="status" aria-atomic="true"></p>
            <button type="button" class="tea-itch" aria-controls="tea-projects" hidden>
              ${icon('heart')}
              <span><strong>GGHF 작품 후원</strong><small></small></span>
              <b lang="en">itch.io</b>${icon('forward')}
            </button>
            <div class="tea-funds" hidden>
              <h3>개발자 개인 후원</h3>
              <p>외부 후원 페이지가 새 창에서 열려요. 금액과 수령인을 확인하고 진행해 주세요.</p>
              <div class="tea-links"></div>
            </div>
            <p class="tea-policy">응원은 무료예요. HP와 공덕에는 영향을 주지 않아요.</p>
          </div>
          <details class="tea-log">
            <summary>${icon('book')}<strong>제작 일지</strong><span>v1.7.1</span>${icon('forward')}</summary>
            <article>
              <h3>찻잔 옆 작은 하트 <small>v1.7.1</small></h3>
              <p>매일 건네는 찻잔은 계속 무료예요. 금전 후원을 원할 때는 작품명을 먼저 확인하고 itch.io에서 직접 금액을 정할 수 있게 했어요.</p>
              <h3>산책 끝에 놓인 찻잔 <small>v1.7.0</small></h3>
              <p>산책이 끝난 뒤에도 마음을 전할 방법을 생각했어요. 수첩과 마지막 풍경 아래에 작은 찻잔을 놓았습니다. 잔에 새긴 연꽃은 길가의 명상 방석에서 따왔어요.</p>
              <h3>말없이 건네는 인사 <small>v1.6.0</small></h3>
              <p>동자승이 손을 흔들어도 발걸음은 이어져요. 걷는 동작 위에 팔과 고개의 움직임을 얹었습니다. 명상하는 이에게는 작은 그림만 보이게 했어요.</p>
              <h3>다시 돌아올 수 있는 길 <small>v1.5.1</small></h3>
              <p>이 브라우저에서 마지막 게임 창을 닫으면 남은 시간이 멈춥니다. 다시 들어오면 공덕과 함께 그 시간도 이어져요.</p>
            </article>
          </details>
          <button type="button" class="tea-share">응원 페이지 주소 복사</button>
          <input class="tea-address" aria-label="응원 페이지 주소" readonly hidden>
          <span class="tea-copied" role="status"></span>
        </div>
        <section id="tea-projects" aria-labelledby="tea-title" hidden>
          <p class="tea-destination"></p>
          <div class="tea-project-list"></div>
          <p class="tea-checkout">itch.io 후원창이 새 탭에서 열려요.<br>결제 전 작품명과 금액(USD)을 확인하세요.</p>
          <div class="tea-navigation">
            <button type="button" class="tea-back">${icon('forward')}응원함으로</button>
          </div>
        </section>
      </div>
    </div>`;
}

export function mountTea(root) {
  const dialog = root.tagName === 'DIALOG';
  root.innerHTML = template(dialog);
  const get = (s) => root.querySelector(s);
  const send = get('#tea-send'), feedback = get('.tea-feedback'), funds = get('.tea-funds');
  const links = get('.tea-links'), policy = get('.tea-policy');
  let day = '', busy = false, total = 0;
  let online = false, midnight;
  function button(text, disabled = false) {
    get('#tea-send strong').textContent = text;
    send.disabled = disabled;
  }
  function render(sent) {
    root.classList.toggle('tea-sent', sent);
    button(sent ? '오늘의 차를 보냈어요' : '차 한 잔 보내기 · 무료', sent);
    const count = total ? ' · 누적 ' + total.toLocaleString('ko-KR') + '잔' : '';
    feedback.textContent = (sent ? '따뜻한 한 잔, 고맙습니다' : '하루 한 번 · 한국 자정 기준') + count;
  }
  const home = get('.tea-home'), picker = get('#tea-projects'), opener = get('.tea-itch');
  const projectList = get('.tea-project-list'), back = get('.tea-back');
  const profile = externalLink(GGHF_PROFILE, 'itch.io에서 GGHF 전체 작품 보기');
  profile.innerHTML = 'GGHF 전체 작품' + icon('external');
  get('.tea-navigation').append(profile);

  function chooseProject(open, focus = true) {
    const y = dialog ? get('.tea-scroll') : window;
    picker.hidden = !open;
    home.hidden = open;
    get('.tea-note').hidden = open;
    get('.tea-caption span').textContent = open ? 'itch.io' : '바람매듭';
    get('#tea-title').textContent = open ? 'GGHF 작품 후원' : '개발자에게 차 한 잔';
    if (focus) {
      // Never focus a payment link automatically, including during key repeat.
      if (open) {
        y.scrollTo(0, 0);
        picker.scrollTop = 0;
        get('#tea-title').focus({ preventScroll: true });
      } else {
        opener.focus({ preventScroll: true });
        opener.scrollIntoView({ block: 'nearest' });
      }
    }
  }
  opener.onclick = () => chooseProject(true);
  back.onclick = () => chooseProject(false);
  function dismissPicker(event) {
    if (picker.hidden) return;
    event.preventDefault();
    chooseProject(false);
  }
  if (dialog) root.addEventListener('cancel', dismissPicker);
  else document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') dismissPicker(event);
  });

  function showProviders(urls) {
    const list = publicLinks(urls);
    const games = list.filter(({ id }) => id === 'itch');
    const dedicated = games[0]?.project === WINDKNOT;
    opener.hidden = !games.length;
    get('.tea-itch small').textContent = dedicated ? '바람매듭 · 금액 선택' : '다른 게임 ' + games.length + '편 중 선택';
    get('.tea-destination').textContent = dedicated ?
      '바람매듭 개발을 후원할 수 있어요.' :
      '선택한 GGHF 게임에 후원해요. 바람매듭 전용 후원은 준비 중이에요.';
    projectList.replaceChildren(...games.map(projectLink));
    links.replaceChildren();
    for (const { id, name, url } of list) {
      if (id === 'itch') continue;
      const a = externalLink(url, name + '에서 후원하기');
      a.textContent = name + '에서 후원하기 ↗';
      links.append(a);
    }
    funds.hidden = !links.childElementCount;
    policy.textContent = list.length ?
      '후원은 선택이며 HP와 공덕에는 영향이 없어요.' :
      '지금은 무료 응원만 받아요. HP와 공덕에는 영향이 없어요.';
  }
  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey || !day || busy) return;
    const saved = readReceipt(day);
    if (saved?.sent) {
      total = Math.max(total, saved.total || 0);
      render(true);
    }
  });
  async function refresh() {
    if (busy) return;
    clearTimeout(midnight);
    busy = true;
    online = true;
    day = '';
    root.classList.remove('tea-sent');
    if (!picker.hidden) chooseProject(false, false);
    showProviders([]);
    policy.textContent = '응원은 자유예요. HP와 공덕에는 영향이 없어요.';
    button('찻잔을 준비하고 있어요', true);
    feedback.textContent = '';
    try {
      const result = await request('');
      showProviders(result.links);
      if (result.total === null) throw new Error('tea-unavailable');
      day = result.day;
      total = result.total;
      render(Boolean(readReceipt(day)?.sent));
      const delay = Date.parse(day + 'T00:00:00+09:00') + 86_400_000 - Date.now();
      if (delay > 0 && delay <= 86_400_000 && (!dialog || root.open))
        midnight = setTimeout(refresh, delay + 1000);
    } catch {
      button('다시 연결하기');
      feedback.textContent = '응원함에 연결하지 못했어요. 제작 일지는 읽을 수 있어요.';
    } finally {
      busy = false;
    }
  }
  send.onclick = async () => {
    if (busy || send.disabled) return;
    if (!day) return refresh();
    busy = true;
    button('응원을 전하고 있어요', true);
    try {
      // Share an idempotency token across tabs and retries. Never reuse a merit key.
      const receipt = await dailyReceipt(day);
      const result = await request('/tea', day + '/' + receipt.id);
      if (result.day !== day || !result.total || typeof result.added !== 'boolean') throw new Error('tea-response');
      saveReceipt({ ...receipt, sent: true, total: result.total });
      total = result.total;
      render(true);
    } catch (error) {
      if (error.message === '409') {
        busy = false;
        return refresh();
      }
      button('무료 응원 다시 보내기');
      feedback.textContent = error.message === '429' ?
        '응원이 몰리고 있어요. 잠시 후 다시 시도해 주세요.' :
        '전송을 확인하지 못했어요. 다시 시도해 주세요.';
    }
    busy = false;
  };
  get('.tea-share').onclick = async () => {
    const field = get('.tea-address');
    try {
      await navigator.clipboard.writeText(shareURL);
      get('.tea-copied').textContent = '주소를 복사했어요.';
    } catch {
      field.hidden = false;
      field.value = shareURL;
      field.select();
      get('.tea-copied').textContent = '위 주소를 복사해 주세요.';
    }
  };
  if (dialog) {
    get('.tea-close').onclick = () => root.close();
    root.addEventListener('close', () => clearTimeout(midnight));
  }
  return {
    refresh,
    show(solo) {
      chooseProject(false, false);
      get('.tea-log').open = false;
      get('.tea-copied').textContent = '';
      get('.tea-address').hidden = true;
      root.showModal();
      get('.tea-scroll').scrollTop = 0;
      home.scrollTop = 0;
      if (!solo || online) refresh();
      else {
        button('온라인 응원함 열기');
        feedback.textContent = '선택하면 응원 서버에 연결합니다.';
      }
    },
  };
}

export function attachSupport(root, { solo, hp }) {
  let panel, timer;
  function syncTime() {
    const clock = root.querySelector('.tea-clock');
    clock.hidden = hp.over;
    if (!clock.hidden) clock.querySelector('b').textContent = hp.time;
  }
  root.addEventListener('close', () => clearInterval(timer));
  return {
    get open() { return root.open; },
    close() { if (root.open) root.close(); },
    show() {
      if (root.open) return;
      panel ??= mountTea(root);
      panel.show(solo);
      syncTime();
      if (!hp.over) timer = setInterval(syncTime, 500);
    },
  };
}
