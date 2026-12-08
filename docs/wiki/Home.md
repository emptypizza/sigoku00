# 바람매듭 · 바람마루 (`sigoku00`) Wiki

**바람매듭(`WINDKNOT`)** 은 브라우저에서 별도 설치나 회원가입 없이 바로 접속해 걸을 수 있는 3D 웹 수련섬과 가상 사찰 **청연당**입니다.

- **공개 플레이 주소:** https://emptypizza.github.io/sigoku00/
- **실시간 멀티플레이 서버:** `wss://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/ws`
- **저장소:** https://github.com/emptypizza/sigoku00

---

## 공간 구성

1. **청연당 앞마당 (`TEMPLE COURTYARD`)** — 첫 접속 지점. 돌계단을 올라 열린 문으로 들어가면 청연당이며, 반대편 나무 부두를 건너면 섬 산책로가 이어집니다.
2. **청연당 (`CHEONGYEONDANG`)** — 6열 × 4줄 총 24개의 방석이 놓인 법당. **절하기 · 기도하기(염주 108알) · 염불 외기 · 정좌 명상(리듬 명상 / 자유 호흡)** 네 가지 수행을 할 수 있습니다.
3. **검은돌 포구 → 바람개울 → 삼나무 벼랑 → 바람마루** — 일반 도약, 도움닫기 질주 도약, 바위턱 매달리기·올라서기를 거쳐 전망석 두 자리에서 호흡을 마치고 UI 없는 풍경 PNG를 저장할 수 있습니다.

---

## 온라인 공동 수련 특징

- **24시간 365일 서버리스 상시 운영**: GitHub Pages(정적 웹) + Cloudflare Workers & SQLite Durable Objects(실시간 WebSocket) + 무가입 WebRTC P2P 페일오버로 구성되어 **로컬 PC를 켜 둘 필요가 없습니다.**
- **산사(`SANSA`) 스타일 무채팅 연대**: 텍스트·음성 채팅 없이, 입장마다 `고요한 구름`, `다정한 이끼` 같은 두 어절 감성 이름이 부여되어 실제 접속자 머리 위에 표시됩니다.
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
