# 바람마루 첫 산책 플레이 기록

2026년 11월 28일, macOS 27.2.1(Apple Silicon)에서 검은돌 포구부터 바람마루 전망석까지 검증했다. 공개판은 새 브라우저 세션에서 접속해 새로고침한 뒤 완주했다. [공개 플레이](https://emptypizza.github.io/sigoku00/) · [게임 소스 커밋](https://github.com/emptypizza/sigoku00/commit/5c09b8a21cd97869d323be01accbc0e699875d6c) · [Pages 배포 커밋](https://github.com/emptypizza/sigoku00/commit/1728907ddf6cafd9830216a8453ee68195e13c78) · [성공한 배포 작업](https://github.com/emptypizza/sigoku00/actions/runs/46111452600)

## 키보드로 걸은 공개 코스

| 구간 | 직접 입력과 결과 |
| --- | --- |
| 검은돌 포구 | 1440×900 Chrome에서 한글 키 값 `ㅈ`과 물리 코드 `KeyW`로 전진했다. 선배와 대화하고 Space로 대화창 버튼을 눌렀다. 대화 중 점프 횟수는 0이었다. [입장 화면](live-entry.jpg) |
| 바람개울 | 첫 틈은 일반 도약으로 건넜다. 공중에서 키를 놓은 뒤 바위에 착지해 멈췄다. 다음 틈에서 일부러 짧게 뛰어 물에 빠졌고, 방금 밟았던 가운데 바위로 복귀했다. Shift와 전진을 유지해 다시 뛰자 건너편 바위에 착지하고 안내가 다음 숲길로 바뀌었다. [질주 도약](live-sprint.jpg) |
| 삼나무 벼랑 | 턱을 정면으로 향해 뛰었다. 두 손을 걸고 다리를 늘어뜨린 뒤 팔을 짚고 윗면에 올라섰다. [턱 잡기](live-hang.jpg) |
| 바람마루 | 첫 호흡 후 Esc로 일어나면 미완료 상태였다. 다시 앉아 세 호흡을 마친 뒤 PNG를 내려받고 포구에서 재시작했다. 그림 파일을 열어 1440×900 풍경과 캐릭터를 확인했다. [완주 화면](live-summit.jpg) · [게임 안에서 저장한 PNG](live-photo.png) |

Chrome 158.0.8127.38, DPR 1의 키보드 검사는 실제 브라우저 입력으로 진행했다. 점프 네 번 가운데 두 번째가 의도한 추락이다. 공중에 있을 때 다시 누른 Space는 새 도약을 만들지 않았다. 세 호흡 완료까지 84.58초가 걸린 이 기록에는 양쪽 도약의 차이를 확인하는 재시도와 중도 기립이 포함되어 있다. 원격 API 요청과 브라우저 JavaScript 오류는 모두 0건이었다. [공개판 원본 로그](live.json) · [로컬 단독 모드 로그](desktop-local.json)

실제 창을 띄운 Chrome에서 전진 키를 누른 채 다른 탭으로 전환하는 검사도 진행했다. 원래 탭으로 돌아와 250ms 동안 정지가 유지됐고, 한글 키 값으로 전진을 누르고 영문 키 값으로 떼었을 때도 정지했다. Space를 계속 누른 것으로 처리한 키 반복은 착지 후 두 번째 점프를 만들지 않았다. [포커스와 키 반복 관찰값](input.json)

Codex 내장 브라우저에서도 공개판을 별도로 열어 화면을 직접 보며 걸었다. 1280×720 화면에서 캐릭터의 발과 바위 끝을 보고 첫 도약, 질주 도약, 턱 잡기를 차례로 조작했다. 포구 쪽으로 카메라가 열리고 수련 완료와 풍경 저장 버튼이 나타나는 것을 확인했다. 이 회차에서 개울을 건넌 직후의 안내 문구를 발견해 수정했다. 수정 후 위 Chrome 완주에서 새 문구가 뜨는 것을 다시 검사했다.

## 모바일과 동행

- **모바일 양손 조작.** 390×844 세로와 844×390 가로에서 왼손 스틱과 오른손 점프를 동시에 사용했다. 두 방향은 macOS Chrome에서 모바일 화면·터치 입력을 에뮬레이션했다. 세로는 선배와 대화하며 천천히 걸었고 가로는 질주해서 코스를 반복했다. [모바일 기록과 조건](mobile.md) · [세로 질주 도약](mobile-portrait-sprint-jump.png) · [가로 턱 잡기](mobile-landscape-hang.png)
- **두 브라우저 공유 수련.** 별도 프로세스인 Chrome과 WebKit을 같은 로컬 Node 서버에 연결했다. 다른 사람의 양손과 발이 벼랑의 같은 지점에 표시됐고, 두 자리에 앉아 각자 호흡을 마쳤다. 한쪽의 추락·재시작과 접속 종료 때에도 다른 쪽의 안전 지점과 진도가 유지됐다. [공유 기록과 측정값](shared.md) · [두 동자승의 정면](shared-two-faces.jpg) · [함께 숨 고르기](shared-two-seats.jpg)

## 코스와 배포 확인

풍경을 제작하기 전에 동일한 컨트롤러로 단순 지형에서 완주, 추락, 복귀를 먼저 재현했다. 컨트롤러 테스트의 네 항목은 일반·질주 도약의 비거리, 마지막 착지 지점 복귀와 완주 순서, 낮게 뛰거나 턱 옆면에 접근했을 때의 실패, 머리 위 공간이 막혔을 때의 실패를 확인한다. 브라우저 완주 스크립트는 실제 키·포인터를 보내고 상태 복사본으로 착지나 호흡을 관찰한다. 이동 경로와 캐릭터 좌표는 주입하지 않는다.

공개 URL에서 HTML, JS, CSS, 글꼴, 아이콘, 라이선스 등 게임 파일 22개의 HTTP 200 응답과 SHA-256을 소스와 대조했다. 페이지의 단독 모드와 공유 서버의 진입점은 각 브라우저의 실제 네트워크 요청으로 구분했다. [배포 파일 검사](public-files.json)

## 같은 조건으로 재현하기

게임 실행과 컨트롤러 테스트에는 Node.js만 필요하다. 브라우저 테스트에는 Playwright, Google Chrome과 Playwright WebKit이 필요하다. 이미 설치된 Playwright의 절대 모듈 경로는 환경 변수 `PLAYWRIGHT_MODULE`로 지정할 수 있다. 아래 명령의 캡처와 로그는 지정한 출력 폴더에 기록된다.

```sh
node --test tests/controller.test.mjs
node tests/desktop.mjs https://emptypizza.github.io/sigoku00/ /tmp/windknot-desktop live
node tests/touch.mjs https://emptypizza.github.io/sigoku00/ /tmp/windknot-touch
# 별도 터미널에서 node server.mjs를 실행한 뒤
node tests/shared.mjs http://127.0.0.1:4180/ /tmp/windknot-shared
```
