# 바람매듭 · 바람마루 (`sigoku00`) Wiki

**바람매듭(`WINDKNOT`)** 은 브라우저에서 별도 설치나 회원가입 없이 바로 접속해 걸을 수 있는 3D 웹 수련섬과 절벽 목조 사찰 **청운사 · 구름무대 · 운림당**입니다.

- **공개 플레이 주소:** https://emptypizza.github.io/sigoku00/
- **실시간 멀티플레이 서버:** `wss://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/ws`
- **저장소:** https://github.com/emptypizza/sigoku00

---

## 공간 구성

1. **청운사 전망길 (`CHEONGUNSA OVERLOOK`)** — 첫 접속 지점. 가을 단풍 협곡 너머로 6단 카케즈쿠리 목조 기둥 격자와 구름무대, 히와다부키 대지붕을 바라보며 참배 목교로 오르거나 반대편 나무 부두로 향할 수 있습니다.
2. **청운사 구름무대 (`CLOUD STAGE`)** — 32개의 고목 케야키 기둥이 절벽 위 5.4m 높이에 떠받치는 돌출 목조 발코니와 좌우 익랑. 백목 고란 난간 너머 단풍 협곡과 바다를 조망하고 청동 대향로를 지나 본당으로 이어집니다.
3. **운림당 (`UNLIMDANG HALL`)** — 고목 케야키 기둥과 격자문, 전용 산수·금박 연화 벽화 아래 6열 × 4줄 총 24개의 좌복 방석이 놓인 본당. **절하기 · 기도하기(염주 108알) · 염불 외기 · 정좌 명상(리듬 명상 / 자유 호흡)** 네 가지 수행을 할 수 있습니다.
4. **검은돌 포구 → 바람개울 → 삼나무 벼랑 → 바람마루** — 일반 도약, 도움닫기 질주 도약, 바위턱 매달리기·올라서기를 거쳐 전망석 두 자리에서 호흡을 마치고 UI 없는 풍경 PNG를 저장할 수 있습니다.

---

## 온라인 공동 수련 특징

- **24시간 365일 서버리스 상시 운영**: GitHub Pages(정적 웹) + Cloudflare Workers & SQLite Durable Objects(실시간 WebSocket) + 무가입 WebRTC P2P 페일오버로 구성되어 **로컬 PC를 켜 둘 필요가 없습니다.**
- **이모션 채팅 · 마음 전하기**에서 C 키나 **표현** 버튼을 누르면 표정과 손짓 여덟 가지로 인사할 수 있습니다. 12m 안에서만 전해지고, 수행 중에는 작은 그림만 잠깐 보입니다. 산책 수첩에서 동자승 반응과 방문자별 숨김을 설정할 수 있습니다. [화면과 조작법](https://github.com/emptypizza/sigoku00/blob/main/docs/emotes.md)
- **서버 상주 AI 동자승 5명**: 모든 도량 서버 내부에서 실제 물리·수행 엔진을 돌리는 5명의 AI 동자승(절·염불·명상, 바람마루 암벽 등반 왕복, 구름무대 산책, 무술 수련)이 상시 활동합니다. 우측 하단 온라인 인원수와 정원(24명)은 실제 접속 유저만 집계하며, 사람 유저에게 좌석을 우선 양보합니다.
- **펀치 이스터에그 & 공덕 알림**: PC(`E`/`J`) 및 모바일 `펀치` 버튼으로 허공 펀치나 근접 타격·넉백(수양 중 2연타 시 수양 취소)이 가능하며, 무술 수련 동자승은 맞펀치로 반격하기도 합니다. 타격 시 `"폭력으로 공덕이 내려갔습니다."`, 피격 시 `"인내로 공덕이 올라갑니다"` 시스템 메시지가 표시됩니다.
- **수용 인원**: 방(도량)당 **24명** × 자동 증설 20개 도량 = **기본 동시 480명** 수용(`?room=` 지정 시 별도 도량 입장).

---

## 위키 목차

- [온라인 멀티플레이 아키텍처](Online-Multiplayer-Architecture) — 2중 서버리스 구조, WebSocket/P2P 프로토콜, 감성 이름 검증 및 이름표 투영 방식
- [운영 및 배포 가이드](Operations-and-Deployment) — Cloudflare 무료 플랜 계산, URL 파라미터, 테스트·배포·위키 동기화 명령어

## 저장소 내 검증 기록

- [서버리스 온라인 공동 수련 구축·검증 기록](https://github.com/emptypizza/sigoku00/blob/main/docs/online-multiplayer/README.md)
- [마당·불당·섬 연속 산책 검증](https://github.com/emptypizza/sigoku00/blob/main/docs/courtyard-playtest/README.md)
- [청연당 및 바람마루 명상 검증](https://github.com/emptypizza/sigoku00/blob/main/docs/meditation-playtest/README.md)
- [청연당 원작 조사 문서](https://github.com/emptypizza/sigoku00/blob/main/docs/temple-research.md)
