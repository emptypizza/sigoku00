import { publicLinks, CHECKOUT } from './links.js?v=1.7.2';
import { icon } from '../src/icons.js?v=1.7.2';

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

function externalLink(url, label, a = document.createElement('a')) {
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.referrerPolicy = 'no-referrer';
  a.setAttribute('aria-label', label + ' (새 탭)');
  return a;
}

// A real link keeps the game in place and preserves the user's tap in an
// embedded frame, even when the free tea counter is slow or unavailable.
export function bindCheckout(anchor, compact = false) {
  externalLink(CHECKOUT.url, '개발자에게 차 한 잔 · ' + CHECKOUT.name + ' itch.io 후원', anchor);
  anchor.dataset.project = CHECKOUT.project;
  anchor.innerHTML = icon(compact ? 'tea' : 'heart') +
    '<span><strong></strong><small></small></span>' + icon('external');
  anchor.querySelector('strong').textContent = compact ? '개발자에게 차 한 잔' : CHECKOUT.name + ' 후원';
  anchor.querySelector('small').textContent = compact
    ? CHECKOUT.name + ' · itch.io 후원'
    : 'GGHF · itch.io에서 후원 금액 선택';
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
        <h${dialog ? 2 : 1} id="tea-title" tabindex="-1">${dialog ? '무료 응원과 제작 일지' : '개발자에게 차 한 잔'}</h${dialog ? 2 : 1}>
        <p class="tea-note">청운사에 들러 주셔서 고맙습니다.<br>보내 주신 응원은 다음 산책길을 만드는 힘이 돼요.</p>
        <div class="tea-clock" hidden><span>접속 중에는 HP 시간이 흘러요</span><b></b></div>
        <div class="tea-home">
          <div class="tea-actions">
            <button type="button" id="tea-send" disabled>
              ${icon('tea')}<strong>찻잔을 준비하고 있어요</strong>
            </button>
            <p class="tea-feedback" role="status" aria-atomic="true"></p>
            <a class="tea-itch"></a>
            <div class="tea-funds" hidden>
              <h3>개발자 개인 후원</h3>
              <p>외부 후원 페이지가 새 창에서 열려요. 금액과 수령인을 확인하고 진행해 주세요.</p>
              <div class="tea-links"></div>
            </div>
            <p class="tea-policy">후원은 선택이며 HP와 공덕에 영향을 주지 않아요.</p>
          </div>
          <details class="tea-log">
            <summary>${icon('book')}<strong>제작 일지</strong><span>v1.7.2</span>${icon('forward')}</summary>
            <article>
              <h3>바람매듭만의 찻잔 <small>v1.7.2</small></h3>
              <p>수첩과 게임오버 화면의 ‘개발자에게 차 한 잔’을 누르면 Meditation Online 후원창이 새 탭에서 열려요. 무료 응원과 제작 일지도 그대로 만날 수 있어요.</p>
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
      </div>
    </div>`;
}

export function mountTea(root) {
  const dialog = root.tagName === 'DIALOG';
  root.innerHTML = template(dialog);
  const get = (s) => root.querySelector(s);
  const send = get('#tea-send'), feedback = get('.tea-feedback'), funds = get('.tea-funds');
  const links = get('.tea-links'), home = get('.tea-home');
  bindCheckout(get('.tea-itch'));
  // Only the Pages origin can send free receipts. The itch.io ZIP keeps
  // solo play local and opens the existing free page on explicit request.
  const onItch = location.hostname.endsWith('.itch.zone');
  if (onItch) {
    const free = externalLink(shareURL, '무료 응원함 열기');
    free.className = 'tea-open-free';
    free.innerHTML = icon('tea') + '<strong>무료 응원함 열기</strong>' + icon('external');
    send.replaceWith(free);
    feedback.textContent = '새 탭에서 하루 한 번 무료로 차를 보낼 수 있어요.';
  }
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
  function showProviders(urls) {
    const list = publicLinks(urls);
    links.replaceChildren();
    for (const { id, name, url } of list) {
      if (id === 'itch') continue;
      const a = externalLink(url, name + '에서 후원하기');
      a.textContent = name + '에서 후원하기 ↗';
      links.append(a);
    }
    funds.hidden = !links.childElementCount;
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
    if (busy || onItch) return;
    clearTimeout(midnight);
    busy = true;
    online = true;
    day = '';
    root.classList.remove('tea-sent');
    showProviders([]);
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
      get('.tea-log').open = false;
      get('.tea-copied').textContent = '';
      get('.tea-address').hidden = true;
      root.showModal();
      get('.tea-scroll').scrollTop = 0;
      home.scrollTop = 0;
      if (onItch) return;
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
  function show() {
    if (root.open) return;
    panel ??= mountTea(root);
    panel.show(solo);
    syncTime();
    if (!hp.over) timer = setInterval(syncTime, 500);
  }
  return {
    get open() { return root.open; },
    close() { if (root.open) root.close(); },
    bindEntry(checkout, free) {
      bindCheckout(checkout, true);
      free.onclick = show;
    },
  };
}
