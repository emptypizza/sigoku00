# 개발자에게 차 한 잔 · v1.7.0

[바람매듭 시작](https://emptypizza.github.io/sigoku00/?v=1.7.0) · [응원과 제작 일지 열기](https://emptypizza.github.io/sigoku00/support/)

## 이용 방법

산책 중 **M** 또는 오른쪽 위 수첩 버튼을 누르고 아래의 **개발자 응원하기**를 선택하세요. 운림당 수행 수첩과 게임오버 화면에서도 같은 찻잔을 만날 수 있어요. 게임오버 뒤에는 기존처럼 **다시 도전**이 기본 버튼입니다.

- **차 한 잔 보내기 · 무료**를 누르면 개발자가 볼 수 있는 누적 응원 수가 한 잔 늘어납니다. 한국 시간 자정 기준으로 같은 브라우저에서 하루 한 번씩 보낼 수 있어요. 잔 수에는 금액이나 환전 가치가 없습니다.
- **개발자 개인 후원**은 운영자가 수령할 외부 후원처를 등록했을 때 표시됩니다. 사이트 이름을 확인하고 선택하면 새 탭에서 금액을 정할 수 있어요. 결제와 취소는 선택한 서비스에서 진행합니다.
- **제작 일지**를 펼쳐 새 기능이 생긴 이야기를 읽거나, **응원 페이지 주소 복사**로 플레이어 정보가 없는 공개 주소를 복사할 수 있어요.
- 플레이는 무료입니다. 두 종류의 응원 모두 HP, 공덕, 오라, 부활과 연결되지 않습니다. 수첩을 보는 동안에도 접속 시간은 흐릅니다. 게임을 닫고 전용 페이지만 열면 도량에 접속하지 않습니다.

## 운영 설정

공개 후원처가 없으면 외부 버튼을 숨깁니다. 페이지나 URL의 쿼리, 게임 채팅, 별도 도량 서버에서 지정한 주소는 받지 않습니다. 지원하는 주소는 포스타입 무료 글, Buy Me a Coffee, GitHub Sponsors, Ko-fi, 투네이션의 개별 후원 페이지입니다. [주소 규칙](../support/links.js)에서 허용한 HTTPS 주소만 사용합니다.

운영자가 실제 수령인과 후원 가능한 페이지를 직접 확인한 뒤 아래 명령을 사용합니다. 공개 주소만 필요합니다. 로그인 정보와 계좌번호를 입력하지 마세요. 아래의 환경 변수에는 본인이 확인한 페이지 URL을 넣습니다.

```sh
npm run support -- --check "$POSTYPE_URL" "$COFFEE_URL"
npm run support -- --apply "$POSTYPE_URL" "$COFFEE_URL"
```

후원처가 한 곳이면 주소를 한 개만 전달합니다. 서비스별로 한 곳씩, 추적 매개변수와 해시를 뺀 원본 링크를 사용합니다. `--check`는 형식만 확인합니다. `--apply`는 Cloudflare 관리자 권한으로 `SUPPORT_URLS` 전체를 교체하고 공개 API에 반영됐는지 대조합니다. 게임 파일과 기존 캐릭터 저장소는 변경하지 않습니다. 수령인 인증과 정산 가능 여부는 각 플랫폼에서 확인해야 합니다.

외부 후원을 모두 닫을 때는 Worker에서 `SUPPORT_URLS`를 삭제합니다. 게임 수첩을 닫았다가 다시 열거나 전용 페이지를 새로고침하면 변경된 설정을 읽습니다.

```sh
(cd worker && npx wrangler secret delete SUPPORT_URLS)
```

[공개 응원함](https://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/support)에서는 `day`가 한국 날짜, `total`이 누적 무료 응원, `links`가 공개 후원처입니다. [서버 상태](https://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/health)의 `support.providers`에서 서비스 이름도 볼 수 있습니다. 외부 후원액이나 후원자 수를 측정하지 않습니다.

## 저장과 통신

- 응원창을 열기 전에는 게임에서 응원 API를 호출하지 않습니다. 혼자 수련 모드에서는 응원함에 연결할지 직접 선택합니다.
- `POST /support/tea`는 허용한 출처에서 전송된 한국 날짜와 하루용 무작위 UUID만 받습니다. 게임 이름표, 도량, 공덕 키, HP, 이메일, 금액을 요청에 싣지 않습니다. 외부 링크와 API 요청에서 이전 페이지 주소를 보내지 않습니다.
- 브라우저는 첫 전송 시 `sigoku00.tea.v1`에 해당 날짜의 임의 번호와 전송 상태를 저장합니다. 클라이언트가 재시도할 때 같은 번호를 사용하며 서버는 SHA-256 해시와 날짜를 비교해 중복을 거릅니다. 접속자별 인증은 없습니다. 브라우저별 수치는 사이트 데이터 삭제나 다른 프로필 사용에 따라 달라질 수 있습니다.
- SQLite Durable Object `SupportBook`의 고유 키와 합계를 같은 트랜잭션에서 기록합니다. 다음 한국 자정에 알람으로 이전 날짜의 해시를 지웁니다. 도량과 공덕 저장소는 그대로 둡니다. [Cloudflare 요청 제한](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)으로 각 처리 지역에서 응원 쓰기 요청을 60초에 약 240건으로 제한합니다.
- 응원 서버 오류가 발생해도 산책, 다시 도전, 제작 일지는 계속 사용할 수 있습니다. 무료 응원 수만 읽을 수 없을 때는 등록된 후원 링크를 계속 표시합니다.

## 재현 검사

`npm test`로 날짜 경계, 허용 주소, 요청 검증, 집계 오류, 기존 게임 규칙을 검사합니다. 아래 명령은 프로젝트 루트에서 각각 별도 터미널로 실행합니다. 후원 주소 두 개는 로컬 화면을 검증하기 위한 예시입니다.

```sh
python3 -m http.server 4417 --bind 127.0.0.1
(cd worker && npx wrangler dev --local --ip 127.0.0.1 --port 8817 --persist-to /tmp/tea-free --var ALLOWED_ORIGINS:http://127.0.0.1:4417)
(cd worker && npx wrangler dev ../tests/time-attack-fixture.mjs --config wrangler.jsonc --local --ip 127.0.0.1 --port 8818 --persist-to /tmp/tea-expiry --var ALLOWED_ORIGINS:http://127.0.0.1:4417 --var SUPPORT_URLS:https://www.postype.com/@local-sample/post/1234567,https://buymeacoffee.com/local-sample)
(cd worker && npx wrangler dev --local --ip 127.0.0.1 --port 8819 --persist-to /tmp/tea-config --var ALLOWED_ORIGINS:http://127.0.0.1:4417 --var SUPPORT_URLS:https://www.postype.com/@local-sample/post/1234567,https://buymeacoffee.com/local-sample)
```

Playwright와 Chrome, WebKit을 준비한 뒤 순서대로 진행합니다. 별도 경로를 쓸 때는 `PLAYWRIGHT_MODULE`과 `WEBKIT_BINARY`로 지정합니다.

```sh
node tests/support-load.mjs
node tests/support-play.mjs local desktop /tmp/tea-desktop
node tests/support-play.mjs local touch /tmp/tea-touch
node tests/support-play.mjs live desktop /tmp/tea-live
node tests/support-play.mjs live touch /tmp/tea-live-touch
```

동시 전송과 실제 합계 변경은 로컬에서만 수행합니다. 로컬 결제 버튼의 새 창은 테스트에서 가로채 외부 결제를 막습니다. 공개판 검사는 응원 데이터를 읽고 화면과 조작만 확인합니다.
