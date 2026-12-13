# 개발자에게 차 한 잔 · v1.7.1

[바람매듭 시작](https://emptypizza.github.io/sigoku00/?v=1.7.1) · [응원과 제작 일지 열기](https://emptypizza.github.io/sigoku00/support/)

## 이용 방법

산책 중 **M** 또는 오른쪽 위 수첩 버튼을 누르고 아래의 **개발자 응원하기**를 선택하세요. 운림당 수행 수첩과 게임오버 화면에서도 같은 찻잔을 만날 수 있어요. 게임오버 뒤에는 기존처럼 **다시 도전**이 기본 버튼입니다.

- **차 한 잔 보내기 · 무료**를 누르면 개발자가 볼 수 있는 누적 응원 수가 한 잔 늘어납니다. 한국 시간 자정 기준으로 같은 브라우저에서 하루 한 번씩 보낼 수 있어요. 잔 수에는 금액이나 환전 가치가 없습니다.
- **GGHF 작품 후원**을 누르면 [GGHF](https://gghf.itch.io/)의 후원 가능한 게임이 나옵니다. 원하는 작품을 고르면 해당 게임의 itch.io 후원창이 새 탭에서 열려요. 제목과 제작자 GGHF를 확인한 뒤 금액을 정하세요. 선택 화면에서 **응원함으로** 또는 **Esc**를 누르면 돌아갑니다.
- 이번 공개판에서 고를 수 있는 작품은 [길건너용사들](https://gghf.itch.io/nomadgirls), [도쫀쿠 배틀](https://gghf.itch.io/cakedebate), [ICN Airport Girl](https://gghf.itch.io/airport-girl-momo)(개발 중단)입니다. 후원은 선택한 게임에 귀속됩니다. 바람매듭 전용 후원창은 아직 없습니다.
- **개발자 개인 후원**은 운영자가 수령할 외부 후원처를 등록했을 때 표시됩니다. 사이트 이름을 확인하고 선택하면 새 탭에서 금액을 정할 수 있어요. 결제와 취소는 선택한 서비스에서 진행합니다.
- **제작 일지**를 펼쳐 새 기능이 생긴 이야기를 읽거나, **응원 페이지 주소 복사**로 플레이어 정보가 없는 공개 주소를 복사할 수 있어요.
- 플레이는 무료입니다. 응원과 후원은 모두 HP, 공덕, 오라, 부활과 연결되지 않습니다. 수첩을 보는 동안에도 접속 시간은 흐릅니다. 게임을 닫고 전용 페이지만 열면 도량에 접속하지 않습니다.

## 운영 설정

공개 후원처가 없으면 외부 버튼을 숨깁니다. 페이지나 URL의 쿼리, 게임 채팅, 별도 도량 서버에서 지정한 주소는 받지 않습니다. 지원하는 주소는 GGHF의 지정된 itch.io 작품별 후원창, 포스타입 무료 글, Buy Me a Coffee, GitHub Sponsors, Ko-fi, 투네이션의 개별 후원 페이지입니다. [주소 규칙](../support/links.js)에서 허용한 HTTPS 주소만 사용합니다.

### GGHF 작품별 후원창

[운영 명령](../scripts/configure-support.mjs)의 `--check`와 `--apply`는 itch.io에 한해 [실제 공개 후원창](../scripts/verify-itch.mjs)도 GET으로 확인합니다. 리디렉션, 다른 제작자나 작품, 결제 버튼이 없는 화면이면 변경을 중단합니다. 주소를 등록할 때만 확인하며 플레이어 접속마다 외부 사이트를 조회하지 않습니다. 결제나 정산을 시험하지 않습니다.

아래는 세 작품을 함께 지정하는 예시입니다. `--apply`는 **전체 목록을 교체**합니다. 기존 후원처를 유지하려면 함께 전달하세요.

```sh
A=https://gghf.itch.io/nomadgirls/donate
B=https://gghf.itch.io/cakedebate/donate
C=https://gghf.itch.io/airport-girl-momo/donate
npm run support -- --check "$A" "$B" "$C"
npm run support -- --apply "$A" "$B" "$C"
```

바람매듭 전용 후원창이 실제로 공개되면 해당 주소를 단독으로 설정할 수 있습니다. 예정 경로는 `/windknot-island/donate`입니다. 현재는 itch.io 홈으로 이동해 확인에 실패합니다. 공개 작품명에 ‘바람매듭’이 들어 있어야 합니다. 다른 경로라면 먼저 공용 목록과 검사를 갱신합니다. 전용 창과 타 작품을 함께 지정하면 운영 명령은 거절합니다. 서버와 게임도 전용 창이 설정되면 다른 GGHF 작품을 선택 목록에 섞지 않습니다.

### 그 외 후원처와 닫기

운영자가 수령인과 공개 주소를 확인한 뒤 아래 명령을 사용합니다. 로그인 정보나 계좌번호를 입력하지 마세요.

```sh
npm run support -- --check "$POSTYPE_URL" "$COFFEE_URL"
npm run support -- --apply "$POSTYPE_URL" "$COFFEE_URL"
```

후원처가 한 곳이면 주소를 한 개만 전달합니다. GGHF 외 서비스는 한 곳씩, 추적 매개변수와 해시를 뺀 원본 링크를 사용합니다. 이들 서비스의 `--check`는 형식만 확인합니다. `--apply`는 Cloudflare 관리자 권한으로 `SUPPORT_URLS` 전체를 교체하고 공개 API에 반영됐는지 대조합니다. 게임 파일과 기존 캐릭터 저장소는 변경하지 않습니다. 수령인 인증과 정산 가능 여부는 각 플랫폼에서 확인해야 합니다.

외부 후원을 모두 닫을 때는 Worker에서 `SUPPORT_URLS`를 삭제합니다. 게임 수첩을 닫았다가 다시 열거나 전용 페이지를 새로고침하면 변경된 설정을 읽습니다.

```sh
(cd worker && npx wrangler secret delete SUPPORT_URLS)
```

[공개 응원함](https://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/support)에서는 `day`가 한국 날짜, `total`이 누적 무료 응원, `links`가 공개 후원처입니다. [서버 상태](https://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/health)의 `support.providers`와 `support.itchProjects`에서 서비스와 활성화된 GGHF 작품을 확인할 수 있습니다. 외부 후원액이나 후원자 수를 측정하지 않습니다.

## 저장과 통신

- 게임과 Worker가 같은 주소 목록을 검사합니다. 작품을 직접 누를 때만 후원창으로 이동합니다. 외부 링크에 `noopener noreferrer`와 `no-referrer`를 적용합니다. GGHF 프로필 링크는 별도로 표시합니다. 결제 완료를 가장하는 메시지나 게임 보상 경로가 없습니다.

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
(cd worker && npx wrangler dev ../tests/time-attack-fixture.mjs --config wrangler.jsonc --local --ip 127.0.0.1 --port 8818 --persist-to /tmp/tea-expiry --var ALLOWED_ORIGINS:http://127.0.0.1:4417 --var SUPPORT_URLS:https://gghf.itch.io/nomadgirls/donate,https://gghf.itch.io/cakedebate/donate,https://gghf.itch.io/airport-girl-momo/donate,https://www.postype.com/@local-sample/post/1234567,https://buymeacoffee.com/local-sample)
(cd worker && npx wrangler dev --local --ip 127.0.0.1 --port 8819 --persist-to /tmp/tea-config --var ALLOWED_ORIGINS:http://127.0.0.1:4417 --var SUPPORT_URLS:https://gghf.itch.io/nomadgirls/donate,https://gghf.itch.io/cakedebate/donate,https://gghf.itch.io/airport-girl-momo/donate,https://www.postype.com/@local-sample/post/1234567,https://buymeacoffee.com/local-sample)
(cd worker && npx wrangler dev --local --ip 127.0.0.1 --port 8820 --persist-to /tmp/tea-itch --var ALLOWED_ORIGINS:http://127.0.0.1:4417 --var SUPPORT_URLS:https://gghf.itch.io/nomadgirls/donate,https://gghf.itch.io/cakedebate/donate,https://gghf.itch.io/airport-girl-momo/donate)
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

동시 전송과 실제 합계 변경은 로컬에서만 수행합니다. `itch-play.mjs`는 위 세 작품이 등록된 상태에서 동작합니다. 기본 검사는 후원 링크 이동을 가로챕니다. `--forms`를 추가하면 실제 후원창까지 열고 제작자·제목·결제수단과 이전 페이지 주소 미전송을 확인합니다. 이메일이나 결제 정보를 입력하거나 결제를 제출하지 않습니다.
