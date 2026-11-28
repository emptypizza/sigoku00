# 청연당 앞마당에서 바람마루까지

마당에서 동자승이 바라보는 돌계단을 올라가면 청연당이다. 열린 문을 통과하면 수행 메뉴가 나타난다. 같은 문으로 걸어 나와 마당 반대쪽의 나무 부두를 건너면 기존 포구 산책로가 이어진다. [공개 플레이](https://emptypizza.github.io/sigoku00/)

![앞마당에서 바라본 청연당의 열린 문](public-keyboard-courtyard.jpg)

[16초 연속 플레이 영상 · 앞마당에서 들어가 절하고 나오기](public-courtyard-walk.webm)

공개판에 처음 접속했을 때는 뒤로 머리를 묶은 소녀가, 새로고침한 다음에는 짧은 머리의 소년이 나왔다. 각각 같은 방석에서 절 한 배를 마치고 마우스로 카메라를 돌려 촬영했다. 입장 때 두 외형이 선택될 확률은 각각 절반이다.

| 소년 동자승 | 소녀 동자승 |
| --- | --- |
| ![짧은 머리와 회색 법복의 소년](public-novice-boy.jpg) | ![묶은 머리와 회색 법복의 소녀](public-novice-girl.jpg) |

## 문턱을 걸어서 넘은 기록

2026년 11월 28일 macOS에서 별도의 Chrome 브라우저 컨텍스트로 키보드와 터치 입력을 보냈다. 모바일은 Chrome의 기기 에뮬레이션을 사용했다. 시작 위치나 수행 결과는 입력하지 않고, 화면 버튼과 방향 입력으로 플레이한 뒤 매 프레임 위치·카메라·화면 상태를 읽었다. [재현 코드](../../tests/temple.mjs) · [경계를 건널 때 관찰한 항목](../../tests/courtyard-walk.mjs)

| 확인 항목 | 플레이한 동선과 증거 |
| --- | --- |
| 시작 위치와 경계 | 마당에서 돌계단과 문턱을 지나 불당으로 걸었다. 수행을 마치고 마당과 포구를 거쳐 같은 문으로 불당에 돌아왔다. 각 구간에서 같은 장면·동자승·카메라·캔버스가 유지됐고, 문을 넘을 때 로딩 화면이나 새 장면 자산 요청이 없었다. [공개판 왕복 기록](public.json) · [모바일 마당](public-touch-courtyard.jpg) · [모바일 불당](public-touch-hall.jpg) |
| 방석에서의 수행 | 키보드와 터치로 각각 절 2배, 염주 108알, 염불 한 구절과 정좌 세 호흡을 마쳤다. 포구를 다녀온 뒤에도 같은 외형과 이번 방문의 수행 횟수가 유지됐다. [절하기](public-keyboard-bow.jpg) · [염주](public-touch-beads.jpg) · [정좌 명상](public-touch-meditate.jpg) |
| 느린 연결 | 새 공개 세션에서 불상 모델 두 개의 응답을 의도적으로 보류했다. 두 모델이 도착하기 전 마당에서 불당까지 걸어가 염주 한 알을 넘겼고, 응답을 풀자 수행 중인 장면에 불상이 표시됐다. [네트워크 지연 검증](slow-connection.json) |
| 충돌과 복귀 | 로컬 Chrome에서 닫힌 창호, 석등과 표지판에 부딪히고 열린 중앙 문을 양방향으로 뛰어넘었다. 마당에서 바다로 떨어지면 마당의 안전 지점으로 돌아왔다. [프레임별 경계 관찰 결과](edges.json) |
| 공유 수련 | 같은 로컬 Node 서버에 독립 Chrome과 WebKit으로 접속했다. 계단에 선 동자승이 문 안의 동행을 바라보고, 두 사람이 서로 다른 방석에서 수련했다. 한 사람이 포구까지 다녀오는 동안에도 같은 월드에 동행이 남았다. [계단에서 문 안을 본 장면](shared-doorway-from-courtyard.jpg) · [두 동자승의 수행](shared-two-visitors.jpg) · [공유 기록](shared.json) |

## 첫 산책 완주

공개판에서 마당을 가로질러 포구로 걸어간 뒤 개울을 뛰어넘고, 삼나무 벼랑을 올라 전망석에서 세 번 숨을 골랐다. 키보드는 1440×900에서, 양손 터치는 세로 390×844와 가로 844×390에서 각각 진행했다. [키보드 결과](island/desktop.json) · [세로 터치](island/mobile-portrait.json) · [가로 터치](island/mobile-landscape.json)

키보드로 짧은 도약의 실패와 안전 발판 복귀도 재현했다. 공유 서버에서는 상대가 벼랑을 잡아 올라가는 모습과 별개 전망석에서의 명상을 확인했다. [질주 도약](island/desktop-sprint.jpg) · [바위턱](island/desktop-hang.jpg) · [두 사람의 전망석](island-shared/shared-two-seats.jpg) · [공유 산책 검증값](island-shared/shared-results.json)

공개 게임 파일은 GitHub Pages에서 직접 받아 소스 커밋과 SHA-256을 대조했다. [배포 대조 결과](deployment.json) · [게임 커밋](https://github.com/emptypizza/sigoku00/commit/0c51d7fd18d6c93699ca047bf1e6b7b6f497c8fe) · [Pages 배포](https://github.com/emptypizza/sigoku00/actions/runs/46115486768)
