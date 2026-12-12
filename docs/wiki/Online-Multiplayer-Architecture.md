# 온라인 멀티플레이 아키텍처

## 1. 전체 구조 (서버리스 2중 계층)

```mermaid
flowchart LR
  subgraph Pages["GitHub Pages (정적 프론트엔드)"]
    A["방문객 브라우저 A<br/>emptypizza.github.io/sigoku00"]
    B["방문객 브라우저 B<br/>emptypizza.github.io/sigoku00"]
  end

  subgraph Tier1["1차: Cloudflare Workers + SQLite Durable Objects"]
    W["Worker 라우터 (/ws, /health)<br/>Origin 검증 · 24인 샤딩"]
    DO1["TempleRoom (sanctuary-1)<br/>WebSocket Hibernation · 방석 24 · 전망석 2"]
    DO2["TempleRoom (sanctuary-2..20)<br/>24명 초과 시 자동 배정"]
  end

  subgraph Tier2["2차 페일오버: 무가입 WebRTC P2P"]
    P2P["trystero/nostr + 공용 WSS 릴레이<br/>브라우저 간 직접 DataChannel"]
  end

  A <-->|"WebSocket (wss://...workers.dev/ws)"| W
  B <-->|"WebSocket (wss://...workers.dev/ws)"| W
  W <--> DO1
  W -.->|"sanctuary-1 만석 시"| DO2
  A <-.->|"Worker 불능/타임아웃(8.5s) 시 자동 전환"| P2P
  B <-.->|"Worker 불능/타임아웃(8.5s) 시 자동 전환"| P2P
```

---

## 2. 1차 계층: Cloudflare Workers + Durable Objects (`worker/`)

- **라우팅 & 자동 샤딩** ([`worker/src/index.mjs`](https://github.com/emptypizza/sigoku00/blob/main/worker/src/index.mjs)):
  - `GET /health`: `{ "ok": true, "service": "sigoku00-sanctuary" }` 상태 응답 및 CORS 헤더 반환.
  - `GET /ws`: `Origin` 헤더를 `ALLOWED_ORIGINS` (`https://emptypizza.github.io`)로 검증한 뒤 WebSocket 업그레이드 수행.
  - `?room=<slug>` 쿼리가 없으면 `sanctuary-1`부터 `sanctuary-20`(`MAX_SHARDS = 20`)까지 순차 조회해 24명 미만인 첫 번째 도량에 배정합니다.
  - `?room=<slug>`가 있으면 소문자 영숫자/하이픈(`^[a-z0-9-]{1,24}$`)으로 정제한 전용 도량(`custom:<slug>`)으로 연결합니다.
- **SQLite Durable Object + WebSocket Hibernation** (`TempleRoom`, [`worker/src/room-core.mjs`](https://github.com/emptypizza/sigoku00/blob/main/worker/src/room-core.mjs)):
  - 무료 플랜과 호환되는 SQLite 백엔드(`migrations: [{ "tag": "v1", "new_sqlite_classes": ["TempleRoom"] }]`)를 사용합니다.
  - `this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'))`로 25초 주기 keepalive가 인스턴스를 깨우지 않도록 처리합니다.
  - 각 접속자 상태(`id`, `name`, `appearance`, `mat`, `seat`, `state`)는 `ws.serializeAttachment()`에 저장되어 절전(Hibernation) 복귀 시 `this.ctx.getWebSockets()`로 무손실 복원됩니다.

### WebSocket 메시지 프로토콜

| 방향 | 타입 (`t`) | 설명 |
| --- | --- | --- |
| S → C | `welcome` | 접속 확정(`id`, 서버 검증 완료 `name`, `room`, 현재 도량 내 `peers` 배열) |
| S → C | `peer_join` | 새 방문객 입장 브로드캐스트 |
| S → C | `peer` | 방문객 이동·수행·명상 손동작(`gesture: 0..4`) 브로드캐스트 |
| S → C | `peer_leave` | 방문객 퇴장 및 점유 방석·전망석 해제 알림 |
| C ↔ S | `emote` | 여덟 가지 표현 중 하나를 3초 간격으로 전송. 서버가 발신자를 정하고 같은 실내·실외 공간의 12m 이내에만 전달합니다. |
| C → S | `move` | 위치(`x, y, z`), 방향(`yaw`), 영역(`courtyard`/`hall`/`island`), 모드, 명상 손동작 전송 (65ms 스로틀 및 중복 제거) |
| C ↔ S | `mat` | 청연당 방석 24개(`0..23`) 중 가장 가까운 빈 방석 원자적 예약/반환 (`reqId` 응답) |
| C ↔ S | `seat` | 바람마루 전망석 2석(`0..1`) 원자적 예약/반환 (`reqId` 응답) |
| C ↔ S | `ping` / `pong` | Hibernation 무비용 자동 응답 keepalive |

---

## 3. 2차 계층: 무가입 WebRTC P2P 자동 페일오버 (`src/shared.js`)

- 첫 입장 때 Worker 주소가 비었거나 연결에 실패한 경우, 또는 8.5초 안에 입장 응답을 받지 못하면 **WebRTC P2P**로 전환합니다. Worker에서 시작한 도전의 연결이 끊기면 같은 서버에 다시 접속합니다.
- 자체 번들된 [`vendor/trystero-nostr.min.js`](https://github.com/emptypizza/sigoku00/blob/main/vendor/trystero-nostr.min.js)를 사용하며, 검증된 공용 WSS 릴레이(`wss://nos.lol`, `wss://relay.ditto.pub`, `wss://nostr.mom`, `wss://relay.snort.social`, `wss://relay.primal.net`)와 STUN(`stun:stun.cloudflare.com:3478`, `stun:stun.l.google.com:19302`)을 통해 시그널링 후 브라우저 간 DataChannel로 직접 동기화합니다.
- 직접 연결은 `hello`, `pose`, `claim`, `punch`, `emote`를 사용합니다. 방석과 전망석을 동시에 선택하면 `peerId` 사전순으로 조정합니다. 표현을 보낼 때 가까운 피어를 지정하고 수신 측도 거리와 송신자별 전송 간격을 검사합니다.

---

## 4. 이름표와 이모션 채팅

- **이름 사전 & 검증** ([`src/names.js`](https://github.com/emptypizza/sigoku00/blob/main/src/names.js), [`src/sanctuary-protocol.js`](https://github.com/emptypizza/sigoku00/blob/main/src/sanctuary-protocol.js)):
  - `ADJECTIVES` 32종(`고요한`, `다정한`, `단정한`, `포근한` 등) × `NOUNS` 32종(`구름`, `이끼`, `물결`, `솔잎` 등) = **1,024조합**.
  - 서버와 클라이언트 양쪽에서 `isValidNoviceName()`으로 사전 조합 외 문자열을 거부하므로 자유 텍스트나 채팅 스푸핑이 불가능합니다.
  - 한 방 안에서 같은 이름이 겹치면 `uniqueNoviceName()`이 다른 조합을 순차 탐색해 고유 이름을 부여합니다.
- **화면 투영 이름표** ([`src/nameplates.js`](https://github.com/emptypizza/sigoku00/blob/main/src/nameplates.js)):
  - 매 프레임 `renderer.render(scene, camera)` 직후 `camera.updateMatrixWorld()`와 `rig.head.getWorldPosition()`을 화면 좌표로 투영해 `#nameplates` HTML 오버레이를 갱신합니다.
  - 방문자와 상주 동자승 위에 표시하며 포구 선배는 제외합니다. 14~28m 구간에서 흐려지고, 다른 이름표나 말풍선과 겹치면 우선순위에 따라 숨깁니다. 풍경 PNG에는 찍히지 않습니다.
- **이모션 채팅**은 발신 시점에만 전달합니다. 기존 방문자의 표현을 새 입장자에게 재생하지 않습니다. 공덕과 HP에는 영향을 주지 않습니다. [거리·동자승 반응·검증 방법](https://github.com/emptypizza/sigoku00/blob/main/docs/emotes.md)
