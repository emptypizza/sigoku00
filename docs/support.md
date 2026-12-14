# 개발자에게 차 한 잔 · v1.7.2

[GitHub Pages에서 플레이](https://emptypizza.github.io/sigoku00/) · [itch.io에서 플레이](https://gghf.itch.io/meditation-online) · [무료 응원과 제작 일지](https://emptypizza.github.io/sigoku00/support/)

## Meditation Online 후원하기

산책 중 **M** 또는 오른쪽 위 수첩 버튼을 누르고 아래쪽 **개발자에게 차 한 잔**을 선택하세요. 운림당의 수행 수첩과 게임오버 화면에서도 같은 버튼을 볼 수 있어요. [Meditation Online 전용 후원창](https://gghf.itch.io/meditation-online/donate)이 바로 새 탭에서 열립니다. 작품명과 제작자 **GGHF**를 확인하고 itch.io에서 금액을 정할 수 있어요. 게임오버 뒤에는 **다시 도전**이 기본 버튼입니다.

플레이는 무료입니다. 응원과 후원은 HP, 공덕, 오라, 부활에 영향을 주지 않습니다. 후원창을 보는 동안에도 게임이 연결되어 있으면 접속 시간이 흐릅니다.

## 무료 응원과 제작 일지

- **무료 응원 · 제작 일지**에서 **차 한 잔 보내기 · 무료**를 누르면 누적 응원 수가 한 잔 늘어납니다. 한국 시간 자정 기준으로 같은 브라우저에서 하루 한 번씩 보낼 수 있어요. 잔 수에는 금액이나 환전 가치가 없습니다.
- itch.io의 혼자 걷기에서 **무료 응원함 열기**를 누르면 GitHub Pages의 응원 페이지가 새 탭에서 열립니다. 무료 응원은 이 페이지에서 보낼 수 있어요. 응원 페이지만 열면 도량에는 접속하지 않습니다.
- **제작 일지**를 펼쳐 새 기능에 관한 이야기를 읽거나, **응원 페이지 주소 복사**로 플레이어 정보가 없는 공개 주소를 복사할 수 있어요.
- 무료 응원창과 공개 응원 페이지의 **Meditation Online 후원**도 같은 itch.io 후원창으로 연결됩니다.

## 운영 설정

게임과 Worker는 [공용 주소 규칙](../support/links.js)의 `CHECKOUT`을 사용합니다. itch.io에서 허용되는 주소는 `https://gghf.itch.io/meditation-online/donate` 한 개입니다. 도량 서버, URL 매개변수, 플레이어 입력으로 후원처를 바꿀 수 없습니다.

[운영 명령](../scripts/configure-support.mjs)의 `--check`와 `--apply`는 [공개 후원창 검사](../scripts/verify-itch.mjs)를 수행합니다. 리디렉션, 작품명·제작자 불일치, 다른 결제 경로, 결제 버튼 누락 시 중단합니다. 공개 화면을 GET으로 읽으며 결제나 정산을 시험하지 않습니다.

```sh
CHECKOUT=https://gghf.itch.io/meditation-online/donate
npm run support -- --check "$CHECKOUT"
npm run support -- --apply "$CHECKOUT"
```

`--apply`는 Cloudflare의 `SUPPORT_URLS` **전체 목록을 교체**하고 공개 API의 응답을 대조합니다. 추가 후원처를 유지하려면 확인된 주소를 같은 명령에 함께 전달하세요. 포스타입 무료 글, Buy Me a Coffee, GitHub Sponsors, Ko-fi, 투네이션은 서비스별 HTTPS 주소 한 개만 허용합니다. 이들 주소는 형식만 검사하며 연결된 수령인은 별도로 확인합니다. 계정 정보나 결제 정보는 입력하지 마세요.

직접 열리는 후원 링크는 무료 응원 서버에 의존하지 않습니다. Worker의 목록을 비워도 게임과 응원 페이지에 내장된 주소는 유지됩니다. 주소 변경이나 후원 중단 시 게임의 `CHECKOUT`과 관련 화면, 검사 코드를 함께 수정하고 Worker와 GitHub Pages, itch.io의 혼자 걷기 ZIP까지 배포하세요.

[공개 응원함](https://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/support)에서는 `day`가 한국 날짜, `total`이 누적 무료 응원, `links`가 공개 후원처입니다. [서버 상태](https://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/health)의 `support.providers`와 `support.itchProjects`에서 서비스와 활성화된 GGHF 작품을 확인할 수 있습니다. 외부 후원액이나 후원자 수를 측정하지 않습니다.

## 저장과 통신

- 후원 링크를 직접 누를 때만 새 탭을 엽니다. 외부 링크에 `noopener noreferrer`와 `no-referrer`를 적용합니다. 게임은 결제 여부를 수집하지 않습니다.
- 응원창을 열기 전에는 게임에서 응원 API를 호출하지 않습니다. 혼자 수련 모드에서는 응원함에 연결할지 직접 선택합니다.
- `POST /support/tea`는 허용한 출처에서 전송된 한국 날짜와 하루용 무작위 UUID만 받습니다. 게임 이름표, 도량, 공덕 키, HP, 이메일, 금액을 요청에 싣지 않습니다. 외부 링크와 API 요청에서 이전 페이지 주소를 보내지 않습니다.
- 브라우저는 첫 전송 시 `sigoku00.tea.v1`에 해당 날짜의 임의 번호와 전송 상태를 저장합니다. 클라이언트가 재시도할 때 같은 번호를 사용하며 서버는 SHA-256 해시와 날짜를 비교해 중복을 거릅니다. 접속자별 인증은 없습니다. 브라우저별 수치는 사이트 데이터 삭제나 다른 프로필 사용에 따라 달라질 수 있습니다.
- SQLite Durable Object `SupportBook`의 고유 키와 합계를 같은 트랜잭션에서 기록합니다. 다음 한국 자정에 알람으로 이전 날짜의 해시를 지웁니다. 도량과 공덕 저장소는 그대로 둡니다. [Cloudflare 요청 제한](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)으로 각 처리 지역에서 응원 쓰기 요청을 60초에 약 240건으로 제한합니다.
- 응원 서버 오류가 발생해도 산책, 다시 도전, 제작 일지는 계속 사용할 수 있습니다. 무료 응원 수만 읽을 수 없을 때는 등록된 후원 링크를 계속 표시합니다.

## 재현 검사

`npm test`로 날짜 경계, 허용 주소, 요청 검증, 집계 오류, 기존 게임 규칙을 검사합니다. 아래 명령은 프로젝트 루트에서 각각 별도 터미널로 실행합니다. 8817은 무료 응원, 8818은 빠른 게임오버, 8819는 여러 서비스, 8820은 GGHF 전용 검사에 사용합니다.

```sh
python3 -m http.server 4417 --bind 127.0.0.1
(cd worker && npx wrangler dev --local --ip 127.0.0.1 --port 8817 --persist-to /tmp/tea-free --var ALLOWED_ORIGINS:http://127.0.0.1:4417)
(cd worker && npx wrangler dev ../tests/time-attack-fixture.mjs --config wrangler.jsonc --local --ip 127.0.0.1 --port 8818 --persist-to /tmp/tea-expiry --var ALLOWED_ORIGINS:http://127.0.0.1:4417 --var SUPPORT_URLS:https://gghf.itch.io/meditation-online/donate,https://www.postype.com/@local-sample/post/1234567,https://buymeacoffee.com/local-sample)
(cd worker && npx wrangler dev --local --ip 127.0.0.1 --port 8819 --persist-to /tmp/tea-config --var ALLOWED_ORIGINS:http://127.0.0.1:4417 --var SUPPORT_URLS:https://gghf.itch.io/meditation-online/donate,https://www.postype.com/@local-sample/post/1234567,https://buymeacoffee.com/local-sample)
(cd worker && npx wrangler dev --local --ip 127.0.0.1 --port 8820 --persist-to /tmp/tea-itch --var ALLOWED_ORIGINS:http://127.0.0.1:4417 --var SUPPORT_URLS:https://gghf.itch.io/meditation-online/donate)
```

Playwright와 Chrome, WebKit을 준비한 뒤 순서대로 진행합니다. 별도 경로를 쓸 때는 `PLAYWRIGHT_MODULE`과 `WEBKIT_BINARY`로 지정합니다.

```sh
node tests/support-load.mjs
node tests/support-play.mjs local desktop /tmp/tea-desktop
node tests/support-play.mjs local touch /tmp/tea-touch
node tests/support-play.mjs live desktop /tmp/tea-live
node tests/support-play.mjs live touch /tmp/tea-live-touch
node tests/itch-play.mjs local desktop /tmp/itch-desktop
node tests/itch-play.mjs local touch /tmp/itch-touch
node tests/itch-play.mjs live desktop /tmp/itch-live --forms
node tests/itch-play.mjs live touch /tmp/itch-live-touch --forms
```

동시 전송과 실제 합계 변경은 로컬에서만 수행합니다. `itch-play.mjs`는 Meditation Online을 등록한 상태에서 동작합니다. 기본 검사는 후원 링크 이동을 가로챕니다. `--forms`를 추가하면 실제 후원창까지 열고 제작자·제목·결제수단과 이전 페이지 주소 미전송을 확인합니다. 이메일이나 결제 정보를 입력하거나 결제를 제출하지 않습니다.
