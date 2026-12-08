# 운영 및 배포 가이드

## 1. 상시 운영 방식 (로컬 컴퓨터 불필요)

이 프로젝트의 모든 실시간 기능은 외부 클라우드에서 독립적으로 동작합니다.

- **프론트엔드 (`gh-pages`):** GitHub Pages가 HTML, CSS, JS, 3D/음원 에셋을 정적 배포합니다.
- **백엔드 (Cloudflare):** Cloudflare Workers + Durable Objects(`sigoku00-sanctuary`)가 글로벌 엣지에서 24시간 365일 WebSocket 상태를 관리합니다.
- **로컬 서버 제거:** 기존 로컬 실행용 `server.mjs`는 제거되었으며, 운영을 위해 개인 PC를 켜 둘 필요가 없습니다.

---

## 2. 수용 인원 및 Cloudflare 무료 플랜 기준

| 항목 | 현재 설정값 | 비고 |
| --- | --- | --- |
| 방(도량)당 정원 | **24명** | 청연당 방석 24개(`HALL_CUSHIONS`)에 맞춘 값 (`MAX_ROOM_VISITORS`) |
| 기본 공개 도량 수 | **20개 (`sanctuary-1`..`20`)** | 24명 초과 시 자동 증설 → **기본 동시 480명 수용** (`MAX_SHARDS`) |
| 일일 무료 요청 한도 | **100,000 요청/일** | UTC 00:00 초기화. WebSocket 수신 메시지는 **20:1**로 계산(송신·`ping` 무료) → 하루 약 200만 회 상태 전송 무료 |
| 한도 초과 시 동작 | **자동 WebRTC P2P 전환** | 추가 과금 없이 브라우저가 P2P 계층으로 자동 페일오버 |

---

## 3. URL 접속 옵션

| URL 예시 | 동작 |
| --- | --- |
| `https://emptypizza.github.io/sigoku00/` | 기본 온라인 공유 수련 모드 (자동 도량 배정) |
| `https://emptypizza.github.io/sigoku00/?room=friend-01` | 지정된 도량 이름으로 합류 (지인 모임용, 소문자 영숫자/하이픈 24자 이내) |
| `https://emptypizza.github.io/sigoku00/?mode=solo` | 네트워크에 연결하지 않는 혼자 수련 모드 |
| `https://emptypizza.github.io/sigoku00/?ws=wss://...` | 사용자 지정 WebSocket 서버 주소 테스트용 |

---

## 4. 개발 · 테스트 · 배포 명령어

```sh
npm test               # 물리·수행·명상·법당·온라인 프로토콜 전체 단위 테스트 (22건)
npm run publish        # main의 브라우저 파일(.nojekyll, assets, index.html, src, style.css, vendor)을 gh-pages로 배포
npm run deploy:worker  # worker/의 Cloudflare Worker + TempleRoom Durable Object 배포
npm run publish:wiki   # docs/wiki/*.md 문서를 GitHub Wiki 저장소(sigoku00.wiki.git)에 동기화
```

### GitHub Wiki 최초 활성화 안내

GitHub는 저장소 설정에서 Wiki가 켜져 있어도(`has_wiki: true`), 웹에서 첫 위키 페이지가 한 번 생성되기 전까지는 `.wiki.git` 저장소를 열지 않습니다.

1. https://github.com/emptypizza/sigoku00/wiki 에서 **Create the first page** → **Save Page**를 1회 실행합니다.
2. 이후 `npm run publish:wiki`를 실행하면 `docs/wiki/`의 모든 위키 페이지가 GitHub Wiki에 자동 반영됩니다.
