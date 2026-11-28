# 청연당에서 시작한 플레이 기록

[공개 플레이](https://emptypizza.github.io/sigoku00/)에서는 청연당에서 네 수행을 고르거나 상단의 ‘포구로 나가기’로 섬의 산책을 시작할 수 있다. 아래 기록은 2026년 11월 28일에 남겼다. 공개 페이지를 새로 열며 두 동자승의 머리 모양도 촬영했다. [소년](public-hall-boy-portrait.jpg) · [소녀](public-hall-girl-portrait.jpg) · [외형 추첨 관찰값](public-appearances.json)

2026년 11월 28일 공개 게임 빌드 `db69567`에서는 불화와 스캔 불상 두 종류가 준비됐다는 신호를 받은 뒤 첫 화면을 촬영했다. 가로 화면과 세로 화면 모두 불단, 좌우의 방석, 중앙에 선 동자승이 보인다. [가로 첫 장면](public-keyboard-entry.jpg) · [세로 첫 장면](public-touch-entry.jpg)

## 키보드와 모바일 터치

키보드에서는 숫자 1–4로 수행을 골랐고 F로 다음 행동, Esc로 일어나기를 눌렀다. 녹음 듣기와 장면 전환은 Tab과 Enter로 조작했다. 390×844 모바일 화면은 Chrome의 터치 에뮬레이션을 사용했다. 별도 브라우저 컨텍스트에서 화면 버튼을 손가락 탭으로 눌렀고 키보드 입력은 0회였다. [브라우저 입력 재현 코드](../../tests/temple.mjs) · [공개 단독 모드 결과](public.json) · [로컬 단독 모드 결과](solo.json)

| 수행 | 끝까지 해 본 행동 | 공개 화면 |
|---|---|---|
| 절하기 | 몸을 낮출 때 횟수가 0인지 확인한 뒤 일어나서 1배, 한 번 더 올려 2배까지 진행했다. | [키보드로 절하기](public-keyboard-bow.jpg) |
| 기도하기 | 한 알씩 직접 108번 넘겼다. 화면이 ‘염주 108 / 108알 · 1바퀴’로 바뀌었다. | [모바일 108알](public-touch-beads.jpg) |
| 염불 외기 | 원음 전체를 재생·정지하고 ‘한 구절 외기’를 눌렀다. 2.4초의 선창 뒤 여섯 음절과 목탁 여섯 박이 이어지고 한 구절로 집계됐다. | [모바일 염불](public-touch-chant.jpg) |
| 정좌 명상 | 방석에서 손을 놓고 들숨·날숨을 세 차례 기다렸다. 일어난 뒤 섬에 나갔다 돌아와도 수행 횟수와 동자승 외형이 유지됐다. | [키보드 명상](public-keyboard-meditate.jpg) |

음원은 브라우저가 디코딩한 버퍼의 길이, 실제 재생 시계, 네이티브 종료 이벤트를 확인했다. 별도 오디오 검사에서는 Chrome과 WebKit 양쪽 최종 출력에 선창과 응답 신호가 나타났고, 음소거와 퇴장 때 출력이 0이 되었다. [공개 오디오 측정](audio-public.json) · [로컬 오디오 측정](audio.json)

## 두 브라우저가 같은 방석을 고르면

공유 서버를 별도 포트에서 열고 Chrome 158과 WebKit 26.5를 각각 독립 프로세스로 실행했다. 두 방문객이 동시에 수행을 고르자 서로 다른 방석인 21번과 20번을 받았다. 한쪽에서 염주를 넘기자 다른 화면에 한 알이 반영됐다. 상대가 절할 때는 그 캐릭터의 손 높이가 약 0.31에서 기립 시 1.13으로 바뀌었다. 다음에는 한쪽이 염불을 외우고 다른 쪽이 명상하는 동안 상대의 염불 진행과 호흡 움직임을 관찰했다. [동시 절·기도 화면](shared-two-visitors.jpg) · [동시 염불·명상 화면](shared-chant-and-meditation.jpg) · [공유 결과](shared.json)

한 방문객이 포구로 나간 동안 양쪽에서 다른 공간의 동행이 사라졌다. 그 방문객이 돌아와 절을 고르자 방금 비운 방석을 다시 쓸 수 있었고 상대 화면에도 나타났다. 공개 GitHub Pages는 단독 플레이를 제공한다. 위 공유 기록은 Node 서버에서 얻었다.

## 재현하기

저장소 루트에서 Node, Playwright, Chrome, Playwright WebKit을 사용한다. 별도로 설치한 Playwright를 쓸 때는 `PLAYWRIGHT_MODULE`에 해당 패키지의 ESM 진입점 경로를 지정할 수 있다. 첫 명령으로 서버를 띄우고 다른 터미널에서 공유 검사를 실행한다.

```sh
PORT=4194 node server.mjs
```

```sh
node tests/temple.mjs shared http://127.0.0.1:4194/ docs/temple-playtest shared
```

다음 명령은 공개 주소를 두 개의 새 브라우저 컨텍스트에서 연다. `CHECK_WORKSPACE_HASHES=1`은 브라우저가 받은 다섯 핵심 JavaScript 모듈의 SHA-256이 현재 체크아웃과 같은지 비교한다.

```sh
CHECK_WORKSPACE_HASHES=1 node tests/temple.mjs solo https://emptypizza.github.io/sigoku00/ docs/temple-playtest public
```

## 첫 산책과 배포

[키보드·세로 터치·가로 터치의 전체 산책 기록](island-public/README.md)에는 일반 도약과 질주 도약, 추락 후 복귀, 바위턱과 정상 호흡의 캡처가 있다. [공유 산책의 두 브라우저 기록](island-shared/shared-results.json)에는 독립적인 진행과 퇴장 후 전망석 반환 결과가 있다.

GitHub Pages의 실제 공개 URL에서 받은 게임 파일 40개의 SHA-256을 소스 커밋과 대조했다. 불화와 스캔 불상이 다 준비됐을 때 첫 화면이 열렸으며, 스캔 한 개의 응답을 의도적으로 늦춘 조건에서는 ‘먼저 들어가기’로 시작하고 이후 원본 불상이 나타나는 것도 확인했다. [배포 검증값](deployment.json) · [첫 화면과 느린 연결 검사](opening.json) · [성공한 배포 작업](https://github.com/emptypizza/sigoku00/actions/runs/46113443161)
