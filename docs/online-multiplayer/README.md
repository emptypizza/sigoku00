# 서버리스 온라인 공동 수련 구축 · 검증 기록

2026년 12월 8일–9일. 기존 GitHub Pages 공개판은 정적 호스팅 환경이라 단독 모드(`혼자 수련 중`)로만 동작했고, 로컬 Node 서버(`server.mjs`)를 따로 켜야만 동행을 만날 수 있었다. 이를 **로컬 PC·로컬 서버 없이 24시간 상시 동작하는 서버리스 멀티플레이 도량**으로 전환했다.

- **공개 플레이 주소 (GitHub Pages):** [https://emptypizza.github.io/sigoku00/](https://emptypizza.github.io/sigoku00/)
- **실시간 WebSocket 엔드포인트 (Cloudflare Workers + Durable Objects):** `wss://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/ws` ([상태 확인 `/health`](https://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/health))

![청연당 앞마당에서 함께 서 있는 온라인 동자승 두 명과 머리 위 감성 이름표](live-courtyard-multiplayer.jpg)

## 《산사》 레퍼런스를 반영한 설계 결정

| 항목 | 설계 방향 | 구현 위치 |
| --- | --- | --- |
| 무설치·무로그인 즉시 입장 | 별도 회원가입·채팅 없이 브라우저 링크 진입 즉시 온라인 도량(`sanctuary-1`)으로 연결 | [src/main.js](../../src/main.js), [index.html](../../index.html) |
| 고요한 연대 (무채팅 · 감성 이름) | 32개 형용어 × 32개 자연 명사(1,024조합)의 두 어절 감성 이름(`단정한 물결`, `포근한 이끼` 등)만 부여하고, 임의 텍스트 입력·주입 차단 | [src/names.js](../../src/names.js), [src/sanctuary-protocol.js](../../src/sanctuary-protocol.js) |
| 머리 위 화면 투영 이름표 | 실제 실시간 접속자에게만 이름표(`#nameplates`) 표시. 포구 선배 NPC 제외, 정좌 명상 클로즈업 시 숨김, 정상 완주 PNG 저장 시 캔버스 미포함 | [src/nameplates.js](../../src/nameplates.js), [style.css](../../style.css) |
| 서버리스 2중 연결 | 1차 Cloudflare Workers + SQLite Durable Objects WebSocket(Hibernation), 2차 무가입 WebRTC P2P(`trystero/nostr`) 자동 페일오버 | [worker/src/index.mjs](../../worker/src/index.mjs), [src/shared.js](../../src/shared.js), [vendor/trystero-nostr.min.js](../../vendor/trystero-nostr.min.js) |
| 방당 24명 · 기본 480명 수용 | 청연당 방석 24개에 맞춰 방당 정원 24명으로 제한하고, 초과 시 `sanctuary-1`..`sanctuary-20`으로 자동 분할 (`?room=` 지정 시 별도 도량) | [worker/src/room-core.mjs](../../worker/src/room-core.mjs) |

## 공개 주소 실측 검증 (`https://emptypizza.github.io/sigoku00/`)

로컬 서버 없이(`server.mjs` 삭제 완료) 독립된 두 Chrome 브라우저 세션을 공개 GitHub Pages URL에 직접 접속시켜 확인했다.

![청연당 안에서 각각 다른 방석에 앉아 절하기와 정좌 명상을 수행하는 두 온라인 방문객](live-hall-multiplayer.jpg)

| 검증 항목 | 관측 결과 |
| --- | --- |
| 단위·프로토콜 테스트 | `node --test tests/*.test.mjs` — **22/22 통과** (감성 이름 검증·중복 방지, 정좌 명상 손동작 `gesture 0..4` 동기화, 방석·전망석 배정, 24인 정원·Hibernation 복원 포함) |
| Worker 상태 및 WebSocket | `/health` 응답 `{"ok":true,"service":"sigoku00-sanctuary"}` 및 Cloudflare Edge `TempleRoom` 실시간 `welcome` / `peer_join` / `mat` 확인 |
| 공개 URL 2브라우저 동시 접속 | 두 세션 모두 `mode: "shared"`, `transport: "worker"`, `room: "sanctuary-1"` 연결. 각각 `단정한 물결`, `포근한 이끼` 이름표 및 하단 `함께 수련 · 2명 · 단정한 물결` 표시 확인 |
| 청연당 합석·방석 분리 | 두 방문객이 돌계단을 올라 입당한 뒤 각각 `절하기`(21번 방석)와 `정좌 명상`(20번 방석)을 시작해 서로 겹치지 않는 방석과 실시간 자세 동기화 확인 |
| 퇴장 정리 및 P2P 페일오버 | 한쪽 브라우저 종료 시 즉시 상대 화면·방석에서 제거됨을 확인. `?ws=wss://unreachable.invalid/ws&room=p2p-check` 조건에서 `transport: "p2p"` 자동 전환 확인 |
